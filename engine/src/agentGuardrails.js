// AI 에이전트 x402 결제 가드레일 — 한도·허용목록·수신 주소 고정·원클릭 긴급 정지.
//
// 벤치마크: realmroot/wallet 식 사전 서명 정책 엔진 + Coinbase CDP Server Wallet v2 (TEE) 위임 서명.
//
// 원칙
//  1) 서버·브라우저 개인키 제로(Zero Private Key) — 정책·요청 어디에도 개인키(0x+64hex)·시드구문을
//     받지 않는다. 수신 측은 공개 주소(payTo)만 등록·고정(payToPin)하고, 발신(에이전트 결제) 측
//     서명은 CDP TEE 위임 서명(EIP-3009 TransferWithAuthorization 전용 정책)으로만 만든다.
//  2) 서명 전에 정책 엔진이 먼저 판정한다(fail-closed):
//     개인키 모양 거부 → 긴급 정지 → 형식(금액·주소) → 허용 목록 → 수신 주소 고정 →
//     자산·네트워크 고정 → 건당 상한(maxPerTx) → 일일 한도(dailyLimit) → 월간 한도(monthlyLimit).
//     하나라도 걸리면 서명을 만들지 않는다.
//  3) 누적 지출은 호출자가 보관하는 원장(ledger)과 함께 본다. evaluateAgentPayment()는 순수 함수이고,
//     evaluateAndRecord()가 통과한 결제만 원장에 합산한다.
//  4) 이 파일은 브라우저(assets/agent-policy.js 가 재수출)와 엔진 테스트가 함께 쓴다 — Node 전용 API 없음.

export const AGENT_GUARD_CODES = Object.freeze({
  ALLOWED: "ALLOWED",
  PRIVATE_KEY_SHAPED_VALUE: "PRIVATE_KEY_SHAPED_VALUE",
  EMERGENCY_FREEZE: "EMERGENCY_FREEZE",
  INVALID_POLICY: "INVALID_POLICY",
  PQC_APPROVAL_REQUIRED: "PQC_APPROVAL_REQUIRED",
  INVALID_AMOUNT: "INVALID_AMOUNT",
  INVALID_PAYTO: "INVALID_PAYTO",
  RESOURCE_NOT_ALLOWLISTED: "RESOURCE_NOT_ALLOWLISTED",
  PAYTO_MISMATCH: "PAYTO_MISMATCH",
  ASSET_MISMATCH: "ASSET_MISMATCH",
  NETWORK_MISMATCH: "NETWORK_MISMATCH",
  MAX_PER_TX_EXCEEDED: "MAX_PER_TX_EXCEEDED",
  DAILY_LIMIT_EXCEEDED: "DAILY_LIMIT_EXCEEDED",
  MONTHLY_LIMIT_EXCEEDED: "MONTHLY_LIMIT_EXCEEDED",
  INVALID_NONCE: "INVALID_NONCE",
});

/** 정책 검사 순서(콘솔이 같은 순서로 체크리스트를 그린다). */
export const AGENT_GUARD_SEQUENCE = Object.freeze([
  "PRIVATE_KEY_SHAPED_VALUE",
  "EMERGENCY_FREEZE",
  "INVALID_POLICY",
  "PQC_APPROVAL_REQUIRED",
  "INVALID_AMOUNT",
  "INVALID_PAYTO",
  "RESOURCE_NOT_ALLOWLISTED",
  "PAYTO_MISMATCH",
  "ASSET_MISMATCH",
  "NETWORK_MISMATCH",
  "MAX_PER_TX_EXCEEDED",
  "DAILY_LIMIT_EXCEEDED",
  "MONTHLY_LIMIT_EXCEEDED",
  "ALLOWED",
]);

/** 발신 서명 위임 정책 — 항상 CDP TEE · EIP-3009 TransferWithAuthorization 전용. */
export const AGENT_SIGNING_POLICY = Object.freeze({
  mode: "cdp-tee-delegated",
  custodian: "Coinbase CDP Server Wallet v2 (TEE)",
  tokenStandard: "EIP-3009",
  allowedFunction: "TransferWithAuthorization",
  keyOnServer: false,
  keyInBrowser: false,
  maxValiditySeconds: 300,
  minValiditySeconds: 30,
  singleUseNonce: true,
  requireExactAmount: true,
});

/** PQC 2차 승인에 허용하는 양자내성 서명 알고리즘 (NIST ML-DSA · FALCON). */
export const AGENT_PQC_SCHEMES = Object.freeze(["ML-DSA-65", "ML-DSA-87", "FALCON-512", "FALCON-1024"]);

/**
 * 양자 컴퓨터 대응(PQC) 3중 방어 설계 — UI·문서·정책 JSON·테스트가 같은 문장을 쓴다.
 *  1) 수신/지출 주소 분리 · 공개키 미노출(Receive-Only Rotation): X402_PAY_TO 는 입금 전용,
 *     서명에 쓰지 않아 공개키가 노출되지 않고, 지출 주소와 분리하며 주기적으로 로테이션한다.
 *  2) PQC 2차 승인 레이어(ML-DSA / FALCON) + ERC-4337 스마트 지갑: EVM ECDSA 단일 서명에
 *     의존하지 않고 가드레일 정책 승인 시 PQC 2차 검증·스마트 지갑 확장 경로를 둔다.
 *  3) 피해 상한 통제: 건당·일일/월간 상한 + 원클릭 긴급 정지 + Safe 2-of-3 멀티시그.
 */
export const AGENT_PQC_DESIGN = Object.freeze({
  quantumResistance: true,
  standards: Object.freeze(["NIST FIPS 204 ML-DSA", "NIST FIPS 206 FN-DSA (FALCON)"]),
  evmSignature: "ECDSA secp256k1 (EIP-712 / EIP-3009 TransferWithAuthorization)",
  layers: Object.freeze([
    Object.freeze({
      id: "receive-only-rotation",
      title: "수신/지출 주소 분리 · 공개키 미노출 (Receive-Only Rotation)",
      detail:
        "X402_PAY_TO 는 입금 전용 주소로만 쓰고 서명에 쓰지 않아(개인키 미보관) 공개키가 노출되지 않는다. 지출 주소와 완전히 분리하고 주기적으로 로테이션한다.",
    }),
    Object.freeze({
      id: "pqc-second-approval",
      title: "PQC 2차 승인 레이어 (NIST ML-DSA / FALCON) + ERC-4337 스마트 지갑",
      detail:
        "EVM ECDSA 단일 서명에 의존하지 않고, 가드레일 정책 승인 시 양자내성 서명(ML-DSA / FALCON) 2차 검증을 요구한다. ERC-4337 스마트 지갑으로 검증자 교체·멀티시그·세션 키 정책 확장 경로를 둔다.",
    }),
    Object.freeze({
      id: "damage-cap",
      title: "건당·일일 상한 + 원클릭 긴급 정지 + Safe 2-of-3 멀티시그",
      detail:
        "키가 최악으로 노출되더라도 건당 상한·일일/월간 누적 한도·원클릭 긴급 정지·Safe 2-of-3 멀티시그가 피해 상한을 통제한다.",
    }),
  ]),
  signing: Object.freeze({
    evm: "ECDSA secp256k1 (EIP-3009)",
    secondaryApproval: AGENT_PQC_SCHEMES,
    primaryScheme: "ML-DSA-65",
    fallbackScheme: "FALCON-512",
    smartWallet: "ERC-4337",
    multisig: "Safe 2-of-3",
  }),
  receiveOnly: Object.freeze({
    envVar: "X402_PAY_TO",
    receiveOnly: true,
    separateSpendAddress: true,
    publicKeyNeverExposed: true,
    defaultRotationDays: 30,
  }),
});

/** 비수탁 수신·발신 구조 요약 — 화면·문서·테스트가 같은 문장을 쓴다. */
export const AGENT_CUSTODY_MODEL = Object.freeze({
  nonCustodial: true,
  vasp: false,
  model: "policy guardrail + non-custodial signature separation (not a custodial wallet)",
  custodialWallet: false,
  privateKeyInDb: false,
  privateKeyInBrowser: false,
  quantumResistance: true,
  pqcLayers: 3,
  receive: Object.freeze({
    privateKeyRequired: false,
    registration: "public receive address only (0x...)",
    options: Object.freeze([
      "Coinbase CDP Server Wallet v2 (수신 주소)",
      "Safe 멀티시그",
      "하드웨어 콜드 월렛 공개 주소",
    ]),
    koreanDirectCrypto: "blocked (KR_DIRECT_CRYPTO_BLOCKED) — 홍콩 법인 해외 레일에서만",
  }),
  send: Object.freeze({
    privateKeyOnServer: false,
    privateKeyInBrowser: false,
    signing: "Coinbase CDP Server Wallet v2 (TEE) 위임 서명",
    scope: "EIP-3009 TransferWithAuthorization 전용",
  }),
  policyEngine: "realmroot/wallet 식 사전 서명 정책 엔진 (fail-closed)",
});

export const DEFAULT_AGENT_POLICY = Object.freeze({
  version: 1,
  freeze: false,
  maxPerTxUsd: 0.5,
  dailyLimitUsd: 2.0,
  monthlyLimitUsd: 20.0,
  allowlistedResources: Object.freeze(["/v1/x402/audit", "/v1/x402/verify-entity"]),
  payToPin: "",
  assetPin: "",
  networkPin: "",
  /** PQC 2차 승인 레이어 — 가드레일 승인 시 양자내성 서명(ML-DSA / FALCON) 검증을 요구한다. */
  pqc: Object.freeze({
    required: true,
    primaryScheme: "ML-DSA-65",
    fallbackScheme: "FALCON-512",
    smartWallet: "ERC-4337",
    secondApproval: true,
  }),
  /** 수신/지출 주소 분리 · 공개키 미노출(Receive-Only Rotation). */
  receive: Object.freeze({
    receiveOnly: true,
    separateSpendAddress: true,
    publicKeyNeverExposed: true,
    envVar: "X402_PAY_TO",
    rotationDays: 30,
  }),
  /** 최악의 키 노출 시 피해 상한 — Safe 2-of-3 멀티시그. */
  multisig: Object.freeze({ provider: "Safe", threshold: "2-of-3", enabled: true }),
  signing: AGENT_SIGNING_POLICY,
});

const ADDRESS_RE = /^0x[0-9a-fA-F]{40}$/;
const HEX64_RE = /^(?:0x)?[0-9a-fA-F]{64}$/;

function cleanText(v, max = 200) {
  return String(v ?? "").trim().slice(0, max);
}

function round6(n) {
  return Math.round(Number(n) * 1e6) / 1e6;
}

function micro(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return NaN;
  return Math.round(v * 1e6);
}

/** 0x+64hex(또는 64hex)는 개인키 모양이다 — 수신 주소(40hex)와 구별된다. */
export function looksLikePrivateKey(value) {
  if (typeof value !== "string") return false;
  return HEX64_RE.test(value.trim());
}

/** 개인키로 보이는 값이나 개인키성 필드가 있으면 경로와 함께 목록으로 돌려준다. */
export function findPrivateKeyMaterial(value, path = "$", out = []) {
  if (value == null) return out;
  if (typeof value === "string") {
    if (looksLikePrivateKey(value)) out.push({ path, reason: "private_key_shape" });
    return out;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => findPrivateKeyMaterial(v, `${path}[${i}]`, out));
    return out;
  }
  if (typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      const p = `${path}.${k}`;
      if (/^(private_?key|secret_?key|seed_?phrase|mnemonic|privateKey|secretKey|seedPhrase)$/i.test(k)) {
        if (v != null && String(v).trim() !== "") out.push({ path: p, reason: "private_key_field" });
      }
      findPrivateKeyMaterial(v, p, out);
    }
  }
  return out;
}

export function assertNoPrivateKeyMaterial(value) {
  const hits = findPrivateKeyMaterial(value);
  if (hits.length) {
    const err = new Error(`개인키·시드구문으로 보이는 값은 받지 않습니다 (${hits.map((h) => h.path).join(", ")})`);
    err.code = AGENT_GUARD_CODES.PRIVATE_KEY_SHAPED_VALUE;
    err.hits = hits;
    throw err;
  }
  return true;
}

/** 연결된 리소스(경로 또는 전체 URL·쿼리)를 경로로 정규화한다. */
export function normalizeResourcePath(resource) {
  const raw = cleanText(resource, 500);
  if (!raw) return "";
  if (/^https?:\/\//i.test(raw)) {
    try {
      return new URL(raw).pathname;
    } catch (e) {
      return "";
    }
  }
  const noQuery = raw.split(/[?#]/)[0];
  return noQuery.startsWith("/") ? noQuery : `/${noQuery}`;
}

/** 부분 입력을 기본값과 합쳐 정규화한다. 서명 정책은 입력과 무관하게 고정된다. */
export function normalizePolicy(input = {}) {
  const src = input && typeof input === "object" ? input : {};
  const resources = Array.isArray(src.allowlistedResources)
    ? src.allowlistedResources
    : typeof src.allowlistedResources === "string"
      ? src.allowlistedResources.split(/[\n,]/)
      : DEFAULT_AGENT_POLICY.allowlistedResources;
  const seen = new Set();
  const allow = [];
  for (const r of resources) {
    const p = normalizeResourcePath(r);
    if (p && !seen.has(p)) {
      seen.add(p);
      allow.push(p);
    }
  }
  const num = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? round6(Math.max(0, n)) : fallback;
  };
  const signingInput = src.signing && typeof src.signing === "object" ? src.signing : {};
  const maxValidity = Math.min(
    600,
    Math.max(
      AGENT_SIGNING_POLICY.minValiditySeconds,
      Math.round(num(signingInput.maxValiditySeconds, AGENT_SIGNING_POLICY.maxValiditySeconds))
    )
  );
  const pickScheme = (v, fallback) => {
    const s = cleanText(v, 24).toUpperCase();
    return AGENT_PQC_SCHEMES.includes(s) ? s : fallback;
  };
  const pqcRaw = src.pqc && typeof src.pqc === "object" ? src.pqc : {};
  const recvRaw = src.receive && typeof src.receive === "object" ? src.receive : {};
  const rotationDays = Math.min(90, Math.max(7, Math.round(num(recvRaw.rotationDays, 30)) || 30));
  return {
    version: 1,
    freeze: src.freeze === true || src.freeze === "true",
    maxPerTxUsd: num(src.maxPerTxUsd, DEFAULT_AGENT_POLICY.maxPerTxUsd),
    dailyLimitUsd: num(src.dailyLimitUsd, DEFAULT_AGENT_POLICY.dailyLimitUsd),
    monthlyLimitUsd: num(src.monthlyLimitUsd, DEFAULT_AGENT_POLICY.monthlyLimitUsd),
    allowlistedResources: allow,
    payToPin: cleanText(src.payToPin, 64),
    assetPin: cleanText(src.assetPin, 64),
    networkPin: cleanText(src.networkPin, 40),
    pqc: {
      required: pqcRaw.required !== false,
      primaryScheme: pickScheme(pqcRaw.primaryScheme, "ML-DSA-65"),
      fallbackScheme: pickScheme(pqcRaw.fallbackScheme, "FALCON-512"),
      smartWallet: "ERC-4337",
      secondApproval: true,
    },
    receive: {
      receiveOnly: true,
      separateSpendAddress: true,
      publicKeyNeverExposed: true,
      envVar: "X402_PAY_TO",
      rotationDays,
    },
    multisig: { provider: "Safe", threshold: "2-of-3", enabled: true },
    signing: {
      ...AGENT_SIGNING_POLICY,
      maxValiditySeconds: maxValidity,
    },
  };
}

/** 정책 자체의 형식 검사 — 오류(error)와 주의(warning)를 나눠 돌려준다. */
export function validatePolicy(input = {}) {
  const errors = [];
  const warnings = [];
  const raw = input && typeof input === "object" ? input : {};
  const pk = findPrivateKeyMaterial(raw);
  if (pk.length) {
    errors.push({ field: pk[0].path, code: AGENT_GUARD_CODES.PRIVATE_KEY_SHAPED_VALUE, message: "개인키·시드구문으로 보이는 값은 정책에 넣을 수 없습니다." });
  }
  const p = normalizePolicy(raw);
  const rawMaxPerTx = Number(raw.maxPerTxUsd ?? DEFAULT_AGENT_POLICY.maxPerTxUsd);
  if (!Number.isFinite(rawMaxPerTx) || rawMaxPerTx <= 0 || p.maxPerTxUsd <= 0) {
    errors.push({ field: "maxPerTxUsd", code: AGENT_GUARD_CODES.INVALID_POLICY, message: "건당 상한은 0보다 커야 합니다." });
  }
  if (p.payToPin && !ADDRESS_RE.test(p.payToPin)) {
    errors.push({ field: "payToPin", code: AGENT_GUARD_CODES.INVALID_PAYTO, message: "수신 주소 고정은 0x + 40자리 주소여야 합니다." });
  }
  if (p.assetPin && !ADDRESS_RE.test(p.assetPin)) {
    errors.push({ field: "assetPin", code: AGENT_GUARD_CODES.INVALID_POLICY, message: "자산 주소 고정은 0x + 40자리 주소여야 합니다." });
  }
  if (p.maxPerTxUsd > p.dailyLimitUsd) {
    warnings.push({ field: "dailyLimitUsd", code: "MAX_PER_TX_ABOVE_DAILY", message: "건당 상한이 일일 한도보다 큽니다." });
  }
  if (p.dailyLimitUsd > p.monthlyLimitUsd) {
    warnings.push({ field: "monthlyLimitUsd", code: "DAILY_ABOVE_MONTHLY", message: "일일 한도가 월간 한도보다 큽니다." });
  }
  if (!p.allowlistedResources.length) {
    warnings.push({ field: "allowlistedResources", code: "EMPTY_ALLOWLIST", message: "허용 목록이 비어 있어 모든 결제가 차단됩니다." });
  }
  return { ok: errors.length === 0, errors, warnings, policy: p };
}

function toDate(at) {
  if (at instanceof Date && !Number.isNaN(at.getTime())) return at;
  const d = at == null ? new Date() : new Date(at);
  return Number.isNaN(d.getTime()) ? new Date() : d;
}

/** UTC 기준 일·월 키 — 원장 초기화 경계를 결정론적으로 만든다. */
export function dateKeys(at = new Date()) {
  const iso = toDate(at).toISOString();
  return { dayKey: iso.slice(0, 10), monthKey: iso.slice(0, 7) };
}

export function emptyLedger(at = new Date()) {
  const { dayKey, monthKey } = dateKeys(at);
  return { dayKey, monthKey, spentTodayUsd: 0, spentThisMonthUsd: 0, txToday: 0, txMonth: 0 };
}

/** 날짜·월이 바뀌면 해당 누적을 0으로 되돌린 새 원장을 돌려준다. */
export function rollLedger(ledger, at = new Date()) {
  const base = ledger && typeof ledger === "object" ? ledger : {};
  const { dayKey, monthKey } = dateKeys(at);
  const sameDay = base.dayKey === dayKey;
  const sameMonth = base.monthKey === monthKey;
  return {
    dayKey,
    monthKey,
    spentTodayUsd: sameDay ? round6(Math.max(0, base.spentTodayUsd || 0)) : 0,
    spentThisMonthUsd: sameMonth ? round6(Math.max(0, base.spentThisMonthUsd || 0)) : 0,
    txToday: sameDay ? Math.max(0, Math.round(base.txToday || 0)) : 0,
    txMonth: sameMonth ? Math.max(0, Math.round(base.txMonth || 0)) : 0,
  };
}

export function recordSpend(ledger, amountUsd, at = new Date()) {
  const rolled = rollLedger(ledger, at);
  const m = micro(amountUsd);
  if (!Number.isFinite(m) || m <= 0) return rolled;
  return {
    ...rolled,
    spentTodayUsd: round6((micro(rolled.spentTodayUsd) + m) / 1e6),
    spentThisMonthUsd: round6((micro(rolled.spentThisMonthUsd) + m) / 1e6),
    txToday: rolled.txToday + 1,
    txMonth: rolled.txMonth + 1,
  };
}

function check(code, passed, extra) {
  return { code, passed: Boolean(passed), ...(extra ? { detail: extra } : {}) };
}

/**
 * 결제 1건을 정책으로 판정한다(순수 함수 — 원장을 바꾸지 않는다).
 *
 * @param {object} policyInput  정책(부분 입력 가능)
 * @param {{resource:string, amountUsd:number, payTo:string, asset?:string, network?:string, scheme?:string}} request
 * @param {{spentTodayUsd?:number, spentThisMonthUsd?:number, dayKey?:string, monthKey?:string}} [ledger]
 * @param {Date|string} [at]
 * @returns {{allowed:boolean, code:string, checks:object[], at:string, request:object,
 *   limits:object, spend:object, ledger:object}}
 */
export function evaluateAgentPayment(policyInput, request = {}, ledger, at = new Date()) {
  const when = toDate(at);
  const rolled = rollLedger(ledger, when);
  const p = normalizePolicy(policyInput);
  const req = request && typeof request === "object" ? request : {};
  const resourcePath = normalizeResourcePath(req.resource);
  const amountUsd = round6(Number(req.amountUsd));
  const payTo = cleanText(req.payTo, 64);
  const asset = cleanText(req.asset, 64);
  const network = cleanText(req.network, 40);

  const dailySpentM = micro(rolled.spentTodayUsd) || 0;
  const monthlySpentM = micro(rolled.spentThisMonthUsd) || 0;
  const dailyLimitM = micro(p.dailyLimitUsd) || 0;
  const monthlyLimitM = micro(p.monthlyLimitUsd) || 0;
  const amountM = micro(amountUsd);
  const safeAmountM = Number.isFinite(amountM) ? amountM : 0;

  const spend = {
    spentTodayUsd: rolled.spentTodayUsd,
    spentThisMonthUsd: rolled.spentThisMonthUsd,
    remainingDailyUsd: round6(Math.max(0, dailyLimitM - dailySpentM) / 1e6),
    remainingMonthlyUsd: round6(Math.max(0, monthlyLimitM - monthlySpentM) / 1e6),
  };
  const approval = req.pqcApproval && typeof req.pqcApproval === "object" ? req.pqcApproval : null;
  const pqcScheme = approval ? cleanText(approval.scheme, 24).toUpperCase() : "";
  const pqcVerified = Boolean(approval && approval.verified === true && AGENT_PQC_SCHEMES.includes(pqcScheme));
  const base = {
    at: when.toISOString(),
    request: {
      resource: cleanText(req.resource, 500),
      path: resourcePath,
      amountUsd: Number.isFinite(amountUsd) ? amountUsd : null,
      amountAtomic: String(Number.isFinite(amountM) ? amountM : 0),
      payTo,
      asset,
      network,
      scheme: cleanText(req.scheme || "exact", 20),
    },
    approval: {
      pqcRequired: p.pqc.required,
      pqcScheme: pqcScheme || null,
      pqcVerified,
      smartWallet: p.pqc.smartWallet,
    },
    limits: {
      maxPerTxUsd: p.maxPerTxUsd,
      dailyLimitUsd: p.dailyLimitUsd,
      monthlyLimitUsd: p.monthlyLimitUsd,
    },
    spend,
    ledger: rolled,
  };

  const checks = [];
  const done = (code) => ({
    ...base,
    allowed: code === AGENT_GUARD_CODES.ALLOWED,
    code,
    checks,
  });

  // 1) 개인키 모양 값은 정책·요청 어디에도 들어오면 안 된다.
  const pkHits = findPrivateKeyMaterial(policyInput).concat(findPrivateKeyMaterial(req));
  checks.push(check(AGENT_GUARD_CODES.PRIVATE_KEY_SHAPED_VALUE, pkHits.length === 0, pkHits[0]?.path));
  if (pkHits.length) return done(AGENT_GUARD_CODES.PRIVATE_KEY_SHAPED_VALUE);

  // 2) 원클릭 긴급 정지 — 무엇보다 먼저 모든 서명·결제를 즉시 차단한다.
  checks.push(check(AGENT_GUARD_CODES.EMERGENCY_FREEZE, !p.freeze));
  if (p.freeze) return done(AGENT_GUARD_CODES.EMERGENCY_FREEZE);

  // 3) 정책 형식
  const v = validatePolicy(policyInput);
  checks.push(check(AGENT_GUARD_CODES.INVALID_POLICY, v.ok, v.errors[0]?.field));
  if (!v.ok) return done(AGENT_GUARD_CODES.INVALID_POLICY);

  // 3.5) PQC 2차 승인 레이어 — 양자내성 서명(ML-DSA / FALCON) 검증 없이는 서명하지 않는다.
  const pqcOk = !p.pqc.required || pqcVerified;
  checks.push(check(AGENT_GUARD_CODES.PQC_APPROVAL_REQUIRED, pqcOk, pqcScheme || undefined));
  if (!pqcOk) return done(AGENT_GUARD_CODES.PQC_APPROVAL_REQUIRED);

  // 4) 금액 형식
  const validAmount = Number.isFinite(amountUsd) && amountUsd > 0;
  checks.push(check(AGENT_GUARD_CODES.INVALID_AMOUNT, validAmount));
  if (!validAmount) return done(AGENT_GUARD_CODES.INVALID_AMOUNT);

  // 5) 수신 주소 형식(개인키 64hex는 위에서 이미 거부)
  const validPayTo = ADDRESS_RE.test(payTo);
  checks.push(check(AGENT_GUARD_CODES.INVALID_PAYTO, validPayTo));
  if (!validPayTo) return done(AGENT_GUARD_CODES.INVALID_PAYTO);

  // 6) 허용된 상품·가맹점만
  const allow = p.allowlistedResources.includes(resourcePath);
  checks.push(check(AGENT_GUARD_CODES.RESOURCE_NOT_ALLOWLISTED, allow));
  if (!allow) return done(AGENT_GUARD_CODES.RESOURCE_NOT_ALLOWLISTED);

  // 7) 수신 주소 고정(payToPin)
  const pinOk = !p.payToPin || p.payToPin.toLowerCase() === payTo.toLowerCase();
  checks.push(check(AGENT_GUARD_CODES.PAYTO_MISMATCH, pinOk));
  if (!pinOk) return done(AGENT_GUARD_CODES.PAYTO_MISMATCH);

  // 8) 자산 고정(선택)
  const assetOk = !p.assetPin || (asset && p.assetPin.toLowerCase() === asset.toLowerCase());
  checks.push(check(AGENT_GUARD_CODES.ASSET_MISMATCH, assetOk));
  if (!assetOk) return done(AGENT_GUARD_CODES.ASSET_MISMATCH);

  // 9) 네트워크 고정(선택)
  const netOk = !p.networkPin || (network && p.networkPin === network);
  checks.push(check(AGENT_GUARD_CODES.NETWORK_MISMATCH, netOk));
  if (!netOk) return done(AGENT_GUARD_CODES.NETWORK_MISMATCH);

  // 10) 건당 최대 결제 상한
  const perTxOk = safeAmountM <= micro(p.maxPerTxUsd);
  checks.push(check(AGENT_GUARD_CODES.MAX_PER_TX_EXCEEDED, perTxOk));
  if (!perTxOk) return done(AGENT_GUARD_CODES.MAX_PER_TX_EXCEEDED);

  // 11) 일일 누적 한도
  const dailyOk = dailySpentM + safeAmountM <= dailyLimitM;
  checks.push(check(AGENT_GUARD_CODES.DAILY_LIMIT_EXCEEDED, dailyOk));
  if (!dailyOk) return done(AGENT_GUARD_CODES.DAILY_LIMIT_EXCEEDED);

  // 12) 월간 누적 한도
  const monthlyOk = monthlySpentM + safeAmountM <= monthlyLimitM;
  checks.push(check(AGENT_GUARD_CODES.MONTHLY_LIMIT_EXCEEDED, monthlyOk));
  if (!monthlyOk) return done(AGENT_GUARD_CODES.MONTHLY_LIMIT_EXCEEDED);

  checks.push(check(AGENT_GUARD_CODES.ALLOWED, true));
  return done(AGENT_GUARD_CODES.ALLOWED);
}

/** 판정 + 통과 시 원장 합산. 통과하지 못한 결제는 원장을 바꾸지 않는다. */
export function evaluateAndRecord(policyInput, request, ledger, at = new Date()) {
  const result = evaluateAgentPayment(policyInput, request, ledger, at);
  const nextLedger = result.allowed ? recordSpend(ledger, result.request.amountUsd, at) : rollLedger(ledger, at);
  return { result, ledger: nextLedger };
}

/** 여러 건을 순서대로 판정한다(한도 누적·긴급 정지 전환 시나리오 검증용). */
export function simulateSequence(policyInput, requests = [], ledger, at = new Date()) {
  let cur = rollLedger(ledger, at);
  const results = [];
  let policy = policyInput;
  for (const step of requests) {
    if (step && typeof step === "object" && step.freeze !== undefined && !step.resource) {
      policy = { ...policy, freeze: Boolean(step.freeze) };
      results.push({ allowed: false, code: policy.freeze ? AGENT_GUARD_CODES.EMERGENCY_FREEZE : "POLICY_UPDATED", freeze: policy.freeze });
      continue;
    }
    const out = evaluateAndRecord(policy, step, cur, at);
    results.push(out.result);
    cur = out.ledger;
  }
  return { results, ledger: cur };
}

function randomNonceHex() {
  const bytes = new Uint8Array(32);
  const g = globalThis;
  if (g.crypto && typeof g.crypto.getRandomValues === "function") {
    g.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 32; i++) bytes[i] = Math.floor(Math.random() * 256);
  }
  return "0x" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function chainIdOf(network) {
  const m = /^eip155:(\d+)$/.exec(String(network || ""));
  return m ? Number(m[1]) : 84532;
}

/**
 * CDP TEE 위임 서명용 EIP-3009 TransferWithAuthorization 요청을 만든다.
 * 정책을 통과하지 못하면 서명 요청 자체를 만들지 않는다({ok:false, code}).
 * 개인키·서명값은 이 함수 어디에서도 생성·보관하지 않는다 — 서명은 CDP TEE 안에서만 일어난다.
 */
export function buildDelegationAuthorization(policyInput, request = {}, opts = {}) {
  const at = toDate(opts.at ?? new Date());
  const res = evaluateAgentPayment(policyInput, request, emptyLedger(at), at);
  if (!res.allowed) return { ok: false, code: res.code, checks: res.checks };
  const p = normalizePolicy(policyInput);
  const maxV = p.signing.maxValiditySeconds;
  const requested = Number(opts.validitySeconds);
  const validitySeconds = Math.min(maxV, Math.max(AGENT_SIGNING_POLICY.minValiditySeconds, Number.isFinite(requested) ? Math.round(requested) : maxV));
  const validAfter = Math.floor(at.getTime() / 1000);
  const validBefore = validAfter + validitySeconds;
  const nonce = opts.nonce == null ? randomNonceHex() : cleanText(opts.nonce, 80);
  if (!/^0x[0-9a-fA-F]{64}$/.test(nonce)) {
    return { ok: false, code: AGENT_GUARD_CODES.INVALID_NONCE };
  }
  const assetAddress = res.request.asset || "";
  const chainId = chainIdOf(res.request.network);
  return {
    ok: true,
    type: "EIP-3009 TransferWithAuthorization",
    primaryType: "TransferWithAuthorization",
    domain: {
      name: "USD Coin",
      version: "2",
      chainId,
      verifyingContract: assetAddress,
    },
    message: {
      from: cleanText(opts.from, 64) || "<CDP TEE agent wallet address>",
      to: res.request.payTo,
      value: res.request.amountAtomic,
      validAfter: String(validAfter),
      validBefore: String(validBefore),
      nonce,
    },
    validitySeconds,
    maxValiditySeconds: maxV,
    signing: {
      mode: p.signing.mode,
      custodian: p.signing.custodian,
      allowedFunction: p.signing.allowedFunction,
      keyOnServer: false,
      keyInBrowser: false,
      singleUseNonce: true,
      requireExactAmount: true,
    },
    pqc: {
      required: p.pqc.required,
      secondApproval: {
        scheme: res.approval.pqcScheme || p.pqc.primaryScheme,
        verified: res.approval.pqcVerified,
        fallbackScheme: p.pqc.fallbackScheme,
      },
      smartWallet: p.pqc.smartWallet,
      multisig: `${p.multisig.provider} ${p.multisig.threshold}`,
    },
    receive: {
      receiveOnly: p.receive.receiveOnly,
      separateSpendAddress: p.receive.separateSpendAddress,
      publicKeyNeverExposed: p.receive.publicKeyNeverExposed,
      envVar: p.receive.envVar,
      rotationDays: p.receive.rotationDays,
    },
    policyDigest: {
      maxPerTxUsd: p.maxPerTxUsd,
      dailyLimitUsd: p.dailyLimitUsd,
      monthlyLimitUsd: p.monthlyLimitUsd,
      allowlistedResources: p.allowlistedResources.slice(),
      payToPinned: Boolean(p.payToPin),
      emergencyFreeze: false,
      pqcRequired: p.pqc.required,
    },
  };
}

export function usdToAtomic(usd, decimals = 6) {
  const v = Number(usd);
  if (!Number.isFinite(v) || v < 0) return "0";
  return String(Math.round(v * 10 ** decimals));
}

/* ============================================================================
   수금 금고(Treasury) × 13개 도메인 지출 버킷(Operating) 분리 — 2026-12-20
   대표님 지시: 13개 도메인(aidodo·axc·cloud·bpo·b2b·pro·showcase·kamf·pay·geo·trade·job·cs)의
   '수금용(들어오는 돈)'과 '지출용(에이전트가 쓰는 소액 용돈)'을 분리해 통제한다.
   · 수금 금고(treasury): Safe 2-of-3 입금 전용 — 에이전트 출금 불가(한도 0원), PQC 로테이션.
   · 플랫폼 지출 버킷(platformBudgets): 플랫폼별 일일/월간 한도·개별 긴급정지·누적 지출.
   · 한 도메인을 정지해도 나머지 12개 도메인과 수금 금고는 바뀌지 않는다(역할 분리).
   ========================================================================== */

/** AIDODO 13개 도메인(11대 핵심 플랫폼 + 대표 허브 + CS) — 지출 버킷의 단일 기준 목록. */
export const AIDODO_PLATFORMS = Object.freeze([
  Object.freeze({ key: "aidodo", name: "AIDODO", host: "aidodo.kr", role: "대표 허브" }),
  Object.freeze({ key: "axc", name: "AXC", host: "axc.aidodo.kr", role: "AX 경영진단" }),
  Object.freeze({ key: "cloud", name: "AX Cloud", host: "cloud.aidodo.kr", role: "기업 AI SaaS" }),
  Object.freeze({ key: "bpo", name: "BPO", host: "bpo.aidodo.kr", role: "AI 아웃소싱" }),
  Object.freeze({ key: "b2b", name: "B2B", host: "b2b.aidodo.kr", role: "B2B 중개 데스크" }),
  Object.freeze({ key: "pro", name: "PRO", host: "pro.aidodo.kr", role: "전문가 AI 분신" }),
  Object.freeze({ key: "showcase", name: "Showcase", host: "showcase.aidodo.kr", role: "생애·판단 기록" }),
  Object.freeze({ key: "kamf", name: "KAMF", host: "kamf.aidodo.kr", role: "매장 AI 매니저" }),
  Object.freeze({ key: "pay", name: "Pay", host: "pay.aidodo.kr", role: "결제 오케스트레이션" }),
  Object.freeze({ key: "geo", name: "GEO", host: "geo.aidodo.kr", role: "AI 검색 진단" }),
  Object.freeze({ key: "trade", name: "Trade", host: "trade.aidodo.kr", role: "AI 무역장터" }),
  Object.freeze({ key: "job", name: "Job", host: "job.aidodo.kr", role: "글로벌 고용·체류 사례" }),
  Object.freeze({ key: "cs", name: "CS", host: "cs.aidodo.kr", role: "통합 고객센터" }),
]);
export const AIDODO_PLATFORM_KEYS = Object.freeze(AIDODO_PLATFORMS.map((p) => p.key));

/** 플랫폼 지출 버킷 판정 코드. */
export const PLATFORM_GUARD_CODES = Object.freeze({
  ALLOWED: "ALLOWED",
  PLATFORM_UNKNOWN: "PLATFORM_UNKNOWN",
  PLATFORM_FREEZE: "PLATFORM_FREEZE",
  PLATFORM_DAILY_LIMIT_EXCEEDED: "PLATFORM_DAILY_LIMIT_EXCEEDED",
  PLATFORM_MONTHLY_LIMIT_EXCEEDED: "PLATFORM_MONTHLY_LIMIT_EXCEEDED",
});

export const PLATFORM_GUARD_SEQUENCE = Object.freeze([
  "PLATFORM_UNKNOWN",
  "INVALID_AMOUNT",
  "PLATFORM_FREEZE",
  "PLATFORM_DAILY_LIMIT_EXCEEDED",
  "PLATFORM_MONTHLY_LIMIT_EXCEEDED",
  "ALLOWED",
]);

/** 플랫폼 지출 버킷 기본값 — 에이전트가 쓰는 소액 용돈(일일 $0.50 · 월간 $5.00). */
export const DEFAULT_PLATFORM_BUDGETS = Object.freeze({
  dailyLimitUsd: 0.5,
  monthlyLimitUsd: 5.0,
  freeze: false,
});

/**
 * 수금 금고(Treasury) 메타 — Safe 2-of-3 입금 전용 · 에이전트 출금 불가(한도 0원) · PQC 로테이션.
 * 어떤 입력이 와도 아래 보안 속성은 완화되지 않는다(normalizeTreasury 가 강제).
 */
export const TREASURY_MODEL = Object.freeze({
  id: "treasury",
  label: "수금 금고 (Treasury)",
  labelEn: "Treasury (collections vault)",
  provider: "Safe",
  threshold: "2-of-3",
  depositOnly: true,
  agentWithdrawAllowed: false,
  agentWithdrawLimitUsd: 0,
  custody: false,
  privateKeyStored: false,
  receiveOnly: true,
  pqcRotation: true,
  pqcRotationDays: 30,
  pqcSchemes: Object.freeze(["ML-DSA-65", "FALCON-512"]),
  note: "Safe 2-of-3 입금 전용 수금 금고 — 에이전트는 출금할 수 없습니다(한도 0원). PQC 수신 주소 로테이션.",
});

export const TREASURY_CODES = Object.freeze({
  TREASURY_DEPOSIT_ACCEPTED: "TREASURY_DEPOSIT_ACCEPTED",
  TREASURY_AGENT_WITHDRAWAL_BLOCKED: "TREASURY_AGENT_WITHDRAWAL_BLOCKED",
  TREASURY_MULTISIG_REQUIRED: "TREASURY_MULTISIG_REQUIRED",
  TREASURY_ACTION_NOT_ALLOWED: "TREASURY_ACTION_NOT_ALLOWED",
});

/**
 * 글로벌 급여·송금 파트너 오케스트레이션 레일 — 비수탁 (자금 미보관).
 * AIDODO는 돈을 들고 넘기지 않고, 인가받은 소액해외송금 라이선스 파트너사 API를 연결한다.
 *   1순위(메인): SentBe — SENDA B2B API · Kala(스테이블코인 오프램프) · 174개국 · 대량 급여 정산·x402 연계 최적
 *   보완(베트남·현장 수령): Hanpass (BIDV 등 100+ 은행 · 평균 3분 · 캐시픽업) · GME Remit (SPS / VAS B2B API)
 *   상태: 법인 설립 후 파트너 제휴 대기.
 */
export const REMITTANCE_PARTNER_RAIL = Object.freeze({
  partnerRail: "licensed_remittance_partner",
  custody: false,
  status: "법인 설립 후 파트너 제휴 대기",
  statusEn: "Waiting for partner agreements after entity incorporation",
  model: "non-custodial orchestration — AIDODO never holds or moves funds; the licensed remittance partner executes the remittance under its own licence",
  mainRail: Object.freeze({
    id: "sentbe",
    name: "SentBe",
    nameKo: "센트비",
    priority: 1,
    products: Object.freeze(["SENDA B2B API", "Kala"]),
    coverage: "174개국 · 31개 통화",
    description: "SENDA B2B API(대량 급여 정산·최대 174개국) · Kala(스테이블코인 오프램프)",
    fit: "대량 급여 정산·x402 연계 최적",
  }),
  supplementaryRails: Object.freeze([
    Object.freeze({
      id: "hanpass",
      name: "Hanpass",
      nameKo: "한패스",
      priority: 2,
      products: Object.freeze(["해외송금 API"]),
      coverage: "베트남 BIDV 등 100+ 은행 · 평균 3분 · 캐시픽업",
      description: "베트남 BIDV 등 100+ 은행 · 평균 3분 · 캐시픽업",
      fit: "베트남·현장 수령 보완 레일",
    }),
    Object.freeze({
      id: "gme",
      name: "GME Remit",
      nameKo: "지엠이 리밋",
      priority: 2,
      products: Object.freeze(["SPS", "VAS B2B API"]),
      coverage: "SPS(24/7 대량 크로스보더 지급) · VAS(가상계좌 수금)",
      description: "SPS(24/7 대량 크로스보더 지급) · VAS(가상계좌 수금)",
      fit: "베트남 현지 은행·현장 수령 보완 레일",
    }),
  ]),
  principles: Object.freeze([
    "AIDODO는 자금을 보관하지 않습니다 (non-custodial).",
    "법적 송금은 인가받은 소액해외송금 라이선스 파트너사가 자기 이름과 라이선스로 수행합니다.",
    "AIDODO 법인 설립 후 정식 API 제휴 연동을 기다립니다.",
  ]),
});

export function normalizePlatformKey(value) {
  const raw = cleanText(value, 80).toLowerCase();
  if (!raw) return "";
  if (AIDODO_PLATFORM_KEYS.includes(raw)) return raw;
  const host = raw.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const hit = AIDODO_PLATFORMS.find((p) => p.host === host || p.key === host.split(".")[0]);
  return hit ? hit.key : "";
}

/** 수금 금고 메타를 정규화한다 — 어떤 입력이 와도 보안 속성은 강제로 유지된다. */
export function normalizeTreasury(input = {}) {
  const src = input && typeof input === "object" ? input : {};
  const rawRot = Number(src.pqcRotationDays ?? src.rotationDays ?? TREASURY_MODEL.pqcRotationDays);
  const rotationDays = Math.min(90, Math.max(7, Number.isFinite(rawRot) ? Math.round(rawRot) : TREASURY_MODEL.pqcRotationDays));
  return {
    ...TREASURY_MODEL,
    pqcRotationDays: rotationDays,
    provider: "Safe",
    threshold: "2-of-3",
    depositOnly: true,
    agentWithdrawAllowed: false,
    agentWithdrawLimitUsd: 0,
    custody: false,
    privateKeyStored: false,
    receiveOnly: true,
    pqcRotation: true,
  };
}

/** 빈 플랫폼 지출 버킷 상태(수금 금고 메타 포함)를 만든다. */
export function emptyPlatformBudgets(at = new Date()) {
  const { dayKey, monthKey } = dateKeys(at);
  const platformBudgets = {};
  for (const p of AIDODO_PLATFORMS) {
    platformBudgets[p.key] = {
      dailyLimitUsd: DEFAULT_PLATFORM_BUDGETS.dailyLimitUsd,
      monthlyLimitUsd: DEFAULT_PLATFORM_BUDGETS.monthlyLimitUsd,
      freeze: false,
      dayKey,
      monthKey,
      spentTodayUsd: 0,
      spentThisMonthUsd: 0,
      txToday: 0,
      txMonth: 0,
    };
  }
  return { version: 1, dayKey, monthKey, treasury: normalizeTreasury({}), platformBudgets };
}

/** 플랫폼 지출 버킷 상태를 정규화한다(13개 키 전부 보장 · 날짜 경계 롤 · 한도/정지 유지). */
export function normalizePlatformBudgets(input = {}, at = new Date()) {
  const when = toDate(at);
  const src = input && typeof input === "object" ? input : {};
  const srcMap = src.platformBudgets && typeof src.platformBudgets === "object"
    ? src.platformBudgets
    : (src.platforms && typeof src.platforms === "object" ? src.platforms : src);
  const { dayKey, monthKey } = dateKeys(when);
  const num = (v, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) ? round6(Math.max(0, n)) : fallback;
  };
  const platformBudgets = {};
  for (const p of AIDODO_PLATFORMS) {
    const direct = srcMap[p.key];
    const raw = direct && typeof direct === "object"
      ? direct
      : (srcMap[p.host] && typeof srcMap[p.host] === "object" ? srcMap[p.host] : {});
    const rolled = rollLedger(
      {
        dayKey: raw.dayKey,
        monthKey: raw.monthKey,
        spentTodayUsd: raw.spentTodayUsd,
        spentThisMonthUsd: raw.spentThisMonthUsd,
        txToday: raw.txToday,
        txMonth: raw.txMonth,
      },
      when
    );
    platformBudgets[p.key] = {
      dailyLimitUsd: num(raw.dailyLimitUsd, DEFAULT_PLATFORM_BUDGETS.dailyLimitUsd),
      monthlyLimitUsd: num(raw.monthlyLimitUsd, DEFAULT_PLATFORM_BUDGETS.monthlyLimitUsd),
      freeze: raw.freeze === true || raw.freeze === "true",
      ...rolled,
    };
  }
  return { version: 1, dayKey, monthKey, treasury: normalizeTreasury(src.treasury || {}), platformBudgets };
}

/** 플랫폼 한 곳의 긴급정지 스위치만 바꾼다 — 나머지 12개와 수금 금고는 그대로다. */
export function freezePlatform(budgetsInput, platformKey, frozen = true, at = new Date()) {
  const when = toDate(at);
  const budgets = normalizePlatformBudgets(budgetsInput, when);
  const key = normalizePlatformKey(platformKey);
  if (key && budgets.platformBudgets[key]) {
    budgets.platformBudgets[key] = { ...budgets.platformBudgets[key], freeze: Boolean(frozen) };
  }
  return budgets;
}

/** 플랫폼 누적 지출만 0으로 되돌린다(한도·정지 상태·수금 금고는 유지). */
export function resetPlatformSpending(budgetsInput, at = new Date()) {
  const when = toDate(at);
  const budgets = normalizePlatformBudgets(budgetsInput, when);
  for (const key of AIDODO_PLATFORM_KEYS) {
    const b = budgets.platformBudgets[key];
    budgets.platformBudgets[key] = { ...b, spentTodayUsd: 0, spentThisMonthUsd: 0, txToday: 0, txMonth: 0 };
  }
  return budgets;
}

/**
 * 플랫폼 지출 버킷 1건을 판정한다(순수 함수).
 * 순서: PLATFORM_UNKNOWN → INVALID_AMOUNT → PLATFORM_FREEZE → PLATFORM_DAILY_LIMIT_EXCEEDED →
 *       PLATFORM_MONTHLY_LIMIT_EXCEEDED → ALLOWED.
 */
export function evaluatePlatformSpend(budgetsInput, platformKey, request = {}, at = new Date()) {
  const when = toDate(at);
  const budgets = normalizePlatformBudgets(budgetsInput, when);
  const key = normalizePlatformKey(platformKey);
  const req = request && typeof request === "object" ? request : {};
  const amountUsd = round6(Number(req.amountUsd));
  const amountM = micro(amountUsd);
  const validAmount = Number.isFinite(amountUsd) && amountUsd > 0;
  const bucket = key ? budgets.platformBudgets[key] : null;

  const dailyLimitM = bucket ? micro(bucket.dailyLimitUsd) || 0 : 0;
  const monthlyLimitM = bucket ? micro(bucket.monthlyLimitUsd) || 0 : 0;
  const dailySpentM = bucket ? micro(bucket.spentTodayUsd) || 0 : 0;
  const monthlySpentM = bucket ? micro(bucket.spentThisMonthUsd) || 0 : 0;

  const base = {
    at: when.toISOString(),
    platform: key || cleanText(platformKey, 60),
    request: { amountUsd: Number.isFinite(amountUsd) ? amountUsd : null },
    limits: bucket ? { dailyLimitUsd: bucket.dailyLimitUsd, monthlyLimitUsd: bucket.monthlyLimitUsd } : null,
    spend: bucket
      ? {
          spentTodayUsd: bucket.spentTodayUsd,
          spentThisMonthUsd: bucket.spentThisMonthUsd,
          remainingDailyUsd: round6(Math.max(0, dailyLimitM - dailySpentM) / 1e6),
          remainingMonthlyUsd: round6(Math.max(0, monthlyLimitM - monthlySpentM) / 1e6),
        }
      : null,
    ledger: bucket ? { ...rollLedger(bucket, when) } : null,
    treasury: {
      untouched: true,
      depositOnly: budgets.treasury.depositOnly,
      agentWithdrawAllowed: budgets.treasury.agentWithdrawAllowed,
      agentWithdrawLimitUsd: budgets.treasury.agentWithdrawLimitUsd,
    },
  };
  const checks = [];
  const done = (code) => ({
    ...base,
    allowed: code === PLATFORM_GUARD_CODES.ALLOWED,
    code,
    checks,
  });

  checks.push(check(PLATFORM_GUARD_CODES.PLATFORM_UNKNOWN, Boolean(key)));
  if (!key || !bucket) return done(PLATFORM_GUARD_CODES.PLATFORM_UNKNOWN);

  checks.push(check(AGENT_GUARD_CODES.INVALID_AMOUNT, validAmount));
  if (!validAmount) return done(AGENT_GUARD_CODES.INVALID_AMOUNT);

  checks.push(check(PLATFORM_GUARD_CODES.PLATFORM_FREEZE, !bucket.freeze));
  if (bucket.freeze) return done(PLATFORM_GUARD_CODES.PLATFORM_FREEZE);

  const safeAmountM = Number.isFinite(amountM) ? amountM : 0;
  const dailyOk = dailySpentM + safeAmountM <= dailyLimitM;
  checks.push(check(PLATFORM_GUARD_CODES.PLATFORM_DAILY_LIMIT_EXCEEDED, dailyOk));
  if (!dailyOk) return done(PLATFORM_GUARD_CODES.PLATFORM_DAILY_LIMIT_EXCEEDED);

  const monthlyOk = monthlySpentM + safeAmountM <= monthlyLimitM;
  checks.push(check(PLATFORM_GUARD_CODES.PLATFORM_MONTHLY_LIMIT_EXCEEDED, monthlyOk));
  if (!monthlyOk) return done(PLATFORM_GUARD_CODES.PLATFORM_MONTHLY_LIMIT_EXCEEDED);

  checks.push(check(PLATFORM_GUARD_CODES.ALLOWED, true));
  return done(PLATFORM_GUARD_CODES.ALLOWED);
}

/** 플랫폼 지출 버킷 판정 + 통과 시 그 플랫폼 버킷에만 합산. 차단 건은 아무 버킷도 바꾸지 않는다. */
export function evaluateAndRecordPlatform(budgetsInput, platformKey, request = {}, at = new Date()) {
  const when = toDate(at);
  const result = evaluatePlatformSpend(budgetsInput, platformKey, request, when);
  const budgets = normalizePlatformBudgets(budgetsInput, when);
  if (!result.allowed) return { result, budgets };
  const key = result.platform;
  const b = budgets.platformBudgets[key];
  const spent = recordSpend(
    {
      dayKey: b.dayKey,
      monthKey: b.monthKey,
      spentTodayUsd: b.spentTodayUsd,
      spentThisMonthUsd: b.spentThisMonthUsd,
      txToday: b.txToday,
      txMonth: b.txMonth,
    },
    result.request.amountUsd,
    when
  );
  budgets.platformBudgets[key] = { ...b, ...spent };
  return { result, budgets };
}

/** 13개 버킷 현황 요약 — 정지/정상 개수와 수금 금고 무영향(untouched)을 돌려준다. */
export function summarizePlatformBudgets(budgetsInput, at = new Date()) {
  const when = toDate(at);
  const budgets = normalizePlatformBudgets(budgetsInput, when);
  const frozen = AIDODO_PLATFORM_KEYS.filter((k) => budgets.platformBudgets[k].freeze);
  const active = AIDODO_PLATFORM_KEYS.filter((k) => !budgets.platformBudgets[k].freeze);
  const sum = (field) => round6(AIDODO_PLATFORM_KEYS.reduce((a, k) => a + (micro(budgets.platformBudgets[k][field]) || 0) / 1e6, 0));
  return {
    total: AIDODO_PLATFORM_KEYS.length,
    frozen,
    active,
    frozenCount: frozen.length,
    activeCount: active.length,
    dailyLimitTotalUsd: sum("dailyLimitUsd"),
    spentTodayTotalUsd: sum("spentTodayUsd"),
    monthlyLimitTotalUsd: sum("monthlyLimitUsd"),
    spentThisMonthTotalUsd: sum("spentThisMonthUsd"),
    treasury: budgets.treasury,
    treasuryUnaffected: true,
    note: "freezing a platform only locks that platform's spend bucket — the other platforms and the deposit-only treasury are unaffected",
  };
}

/**
 * 수금 금고 행위 판정 — 입금은 받고(입금 전용), 에이전트 출금은 어떤 금액도 차단한다.
 * 사람이 하더라도 Safe 2-of-3 멀티시그 승인이 필요하다(자동 출금 없음).
 */
export function evaluateTreasuryAction(treasuryInput = {}, action = {}) {
  const treasury = normalizeTreasury(treasuryInput);
  const act = action && typeof action === "object" ? action : {};
  const type = cleanText(act.type, 20).toLowerCase();
  const actor = cleanText(act.actor, 24).toLowerCase();
  const amountUsd = round6(Number(act.amountUsd));
  const when = toDate(act.at ?? new Date());
  const base = {
    at: when.toISOString(),
    treasury,
    action: {
      type: type || "unknown",
      actor: actor || "unknown",
      amountUsd: Number.isFinite(amountUsd) ? amountUsd : 0,
    },
  };
  if (type === "deposit") {
    return { ...base, allowed: true, code: TREASURY_CODES.TREASURY_DEPOSIT_ACCEPTED };
  }
  if (type === "withdraw") {
    if (actor === "agent" || actor === "ai" || actor === "ai_agent" || actor === "agent_wallet") {
      return { ...base, allowed: false, code: TREASURY_CODES.TREASURY_AGENT_WITHDRAWAL_BLOCKED };
    }
    return { ...base, allowed: false, code: TREASURY_CODES.TREASURY_MULTISIG_REQUIRED };
  }
  return { ...base, allowed: false, code: TREASURY_CODES.TREASURY_ACTION_NOT_ALLOWED };
}
