/* AIDODO Pay — 에이전트 결제 가드레일 콘솔 (pay.aidodo.kr, 2026-12-20)
   정책 엔진은 engine/src/agentGuardrails.js(assets/agent-policy.js 로 재수출)를 그대로 실행한다.
   라이브 x402 카탈로그(api.aidodo.kr/v1/x402/catalog)의 상품·가격·수신 주소로
   통과/차단을 판정하고, 통과한 결제만 CDP TEE 위임 서명(EIP-3009) 요청 구조를 보여 준다.
   설정·누적 지출은 이 브라우저(localStorage)에만 저장하며 개인키는 어디에도 받지 않는다. */

import {
  evaluateAndRecord,
  buildDelegationAuthorization,
  normalizePolicy,
  validatePolicy,
  rollLedger,
  emptyLedger,
  AGENT_GUARD_CODES,
  AIDODO_PLATFORMS,
  AIDODO_PLATFORM_KEYS,
  PLATFORM_GUARD_CODES,
  emptyPlatformBudgets,
  normalizePlatformBudgets,
  evaluatePlatformSpend,
  evaluateAndRecordPlatform,
  freezePlatform,
  resetPlatformSpending,
  summarizePlatformBudgets,
  normalizeTreasury,
  evaluateTreasuryAction,
  TREASURY_MODEL,
} from "./agent-policy.js";

const CATALOG_URL = "https://api.aidodo.kr/v1/x402/catalog";
const STORE_KEY = "aidodo-pay-guardrails-v1";
const FALLBACK_PRODUCTS = [
  {
    id: "audit",
    name: "사후 오류 복기 & 팩트 감사",
    name_en: "Post-hoc fact & policy audit",
    method: "POST",
    path: "/v1/x402/audit",
    url: "https://api.aidodo.kr/v1/x402/audit",
    price: { usd: 0.1, usd_display: "$0.10", atomic: "100000" },
    payTo: "0x0000000000000000000000000000000000000000",
    asset: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    network: "eip155:84532",
    network_name: "base-sepolia",
    scheme: "exact",
    fallback: true,
  },
  {
    id: "verify-entity",
    name: "실존 매장·기업 검증",
    name_en: "Entity verification",
    method: "GET",
    path: "/v1/x402/verify-entity",
    url: "https://api.aidodo.kr/v1/x402/verify-entity",
    price: { usd: 0.05, usd_display: "$0.05", atomic: "50000" },
    payTo: "0x0000000000000000000000000000000000000000",
    asset: "0x036CbD53842c5426634e7929541eC2318f3dCF7e",
    network: "eip155:84532",
    network_name: "base-sepolia",
    scheme: "exact",
    fallback: true,
  },
];

const T = {
  ko: {
    freezeOn: "긴급 정지 ON — 모든 에이전트 서명·x402 결제가 차단됩니다",
    freezeOff: "정상 가동 — 정책 한도를 모두 통과한 결제만 서명 요청을 만듭니다",
    savedOk: "자동 저장 · 이 브라우저에만",
    savedFail: "저장 실패 — 이번 세션에만 적용",
    loading: "라이브 카탈로그를 불러오는 중…",
    badgeLoading: "불러오는 중…",
    badgeLive: "LIVE · {mode}",
    badgeOffline: "오프라인 · 기본 상품",
    metaLive:
      "모드 {mode} · 네트워크 {network}{testnet} · 수신 주소 {payTo}{configured} · settle-before-serve {sbs} · 상품 {n}개 · {time} 기준",
    metaFallback:
      "라이브 카탈로그를 불러오지 못했습니다({err}). 기본 상품 목록으로 시뮬레이션하며, '카탈로그 다시 불러오기'로 재시도할 수 있습니다.",
    configuredYes: " (설정됨)",
    configuredNo: " (미설정 · 자리표시자)",
    testnet: " (테스트넷)",
    catItemMeta: "{method} {path} · payTo {payTo} · {network}",
    allowFallback: "기본 목록",
    selectEmpty: "—",
    allowBadge: "허용",
    resultAllowBadge: "통과",
    resultBlockBadge: "차단",
    resultPass: "통과 — 서명 요청을 만들 수 있습니다",
    resultFail: "차단 — 서명 요청을 만들지 않았습니다",
    resultAllowText:
      "<b>{name}</b> {price} 결제가 정책을 통과했습니다. 오늘 잔여 <b>{daily}</b> · 이번 달 잔여 <b>{monthly}</b>.",
    batch: " ({n}회 중 통과 {ok} · 차단 {blocked})",
    codeText: {
      EMERGENCY_FREEZE:
        "긴급 정지가 켜져 있어 모든 에이전트 서명·x402 결제를 차단했습니다. 정지를 해제하면 다시 시도할 수 있습니다.",
      MAX_PER_TX_EXCEEDED: "건당 상한 {maxPerTx}을 넘었습니다(요청 {amount}). 상한을 올리거나 이 상품을 제외하세요.",
      DAILY_LIMIT_EXCEEDED:
        "오늘 누적 지출 {spentToday} + 이번 결제 {amount} > 일일 한도 {dailyLimit}. UTC 날짜가 바뀌면 초기화됩니다.",
      MONTHLY_LIMIT_EXCEEDED:
        "이번 달 누적 지출 {spentMonth} + 이번 결제 {amount} > 월간 한도 {monthlyLimit}. UTC 월이 바뀌면 초기화됩니다.",
      RESOURCE_NOT_ALLOWLISTED: "허용 목록에 없는 상품입니다({path}). 정책의 허용 상품·가맹점에 추가해야 통과합니다.",
      PAYTO_MISMATCH: "고정한 수신 주소(payToPin)와 카탈로그의 payTo가 다릅니다.",
      ASSET_MISMATCH: "고정한 자산 주소와 결제 자산이 다릅니다.",
      NETWORK_MISMATCH: "고정한 네트워크와 결제 네트워크가 다릅니다.",
      INVALID_AMOUNT: "결제 금액 형식이 올바르지 않습니다.",
      INVALID_PAYTO: "수신 주소 형식이 올바르지 않습니다(0x + 40자리).",
      INVALID_POLICY: "정책 값이 올바르지 않습니다. 입력값을 확인하세요.",
      INVALID_NONCE: "위임 서명 nonce 형식이 올바르지 않습니다.",
      PRIVATE_KEY_SHAPED_VALUE: "개인키 모양(0x + 64자리) 값은 받지 않습니다.",
      PQC_APPROVAL_REQUIRED:
        "PQC 2차 승인(ML-DSA / FALCON)이 없어 차단했습니다. 양자내성 서명 검증을 붙여야 서명 요청을 만듭니다.",
      PLATFORM_FREEZE:
        "{platform} 지출 버킷이 긴급 정지 상태라 차단했습니다. 이 플랫폼만 잠겼고 나머지 11개 플랫폼과 수금 금고는 그대로 안전합니다.",
      PLATFORM_DAILY_LIMIT_EXCEEDED:
        "{platform} 지출 버킷 오늘 누적 {pSpentToday} + 이번 결제 {amount} > 플랫폼 일일 한도 {pDailyLimit}. 이 플랫폼 버킷만 차단됩니다.",
      PLATFORM_MONTHLY_LIMIT_EXCEEDED:
        "{platform} 지출 버킷 이번 달 누적 {pSpentMonth} + 이번 결제 {amount} > 플랫폼 월간 한도 {pMonthlyLimit}. 이 플랫폼 버킷만 차단됩니다.",
      PLATFORM_UNKNOWN: "알 수 없는 플랫폼 지출 버킷입니다({platform}).",
    },
    checkNames: {
      PRIVATE_KEY_SHAPED_VALUE: "개인키 모양 거부",
      EMERGENCY_FREEZE: "긴급 정지",
      INVALID_POLICY: "정책 형식",
      INVALID_AMOUNT: "금액 형식",
      INVALID_PAYTO: "수신 주소 형식",
      RESOURCE_NOT_ALLOWLISTED: "허용 상품",
      PAYTO_MISMATCH: "수신 주소 고정",
      ASSET_MISMATCH: "자산 고정",
      NETWORK_MISMATCH: "네트워크 고정",
      MAX_PER_TX_EXCEEDED: "건당 상한",
      DAILY_LIMIT_EXCEEDED: "일일 한도",
      MONTHLY_LIMIT_EXCEEDED: "월간 한도",
      PQC_APPROVAL_REQUIRED: "PQC 2차 승인",
      PLATFORM_UNKNOWN: "플랫폼 버킷",
      PLATFORM_FREEZE: "플랫폼 긴급정지",
      PLATFORM_DAILY_LIMIT_EXCEEDED: "플랫폼 일일 한도",
      PLATFORM_MONTHLY_LIMIT_EXCEEDED: "플랫폼 월간 한도",
      ALLOWED: "최종 통과",
    },
    ledgerMeta: "오늘 {n}건 · 이번 달 {m}건 · UTC {day} 기준 · 시뮬레이션 값",
    histAllow: "통과",
    histBlock: "차단",
    noHistory: "아직 시도 없음",
    err: {
      INVALID_POLICY: "정책 값이 올바르지 않습니다.",
      INVALID_PAYTO: "수신 주소 고정은 0x + 40자리 주소여야 합니다.",
      PRIVATE_KEY_SHAPED_VALUE: "개인키·시드구문으로 보이는 값은 넣을 수 없습니다.",
    },
    errMax: "건당 상한은 0보다 커야 합니다.",
    errNum: "한도는 0 이상의 숫자여야 합니다.",
    errRot: "로테이션 주기는 7~90일 사이의 정수여야 합니다.",
    payToPlaceholder: "0x… (비우면 미고정)",
    memberLoadingTitle: "AIDODO 통합회원 확인 중…",
    memberLoadingSub: "Google OAuth 세션을 확인하고 있습니다.",
    memberGuestTitle: "AIDODO 통합회원 — Google 로그인",
    memberGuestSub:
      "비로그인 상태에서도 아래 가드레일 시뮬레이터는 그대로 동작합니다. Google 로그인(AIDODO 통합회원)하면 회원 프로필·권한이 여기에 표시됩니다.",
    memberName: "{name} 님",
    memberGoogle: "Google OAuth 세션 확인됨 · AIDODO 통합회원",
    memberLogin: "Google로 로그인",
    memberPayMy: "내 인보이스 · 정산 계좌 (Pay MY)",
    memberRolesAria: "회원 권한",
    roles: {
      supplier: "B2B 공급(판매)",
      buyer: "B2B 바이어(구매)",
      owner: "사장님",
      customer: "손님",
      expert: "전문가",
      client: "의뢰인",
      admin: "관리자",
    },
    bkSummary: "정지 {frozen} · 정상 {active} · 12개 플랫폼",
    bkStateOn: "정상",
    bkStateFrozen: "정지",
    bkFreezeWord: "긴급정지",
    bkDailyL: "일일 한도",
    bkToday: "오늘 {spent} / {limit}",
    bkFreezeAria: "{name} 지출 버킷 긴급정지",
    trBlocked: "차단 — {code} · 에이전트는 수금 금고에서 0원도 출금할 수 없습니다 (출금 한도 $0).",
    trTry: "에이전트 출금 시도 시뮬레이션",
    trTryAgain: "다시 시도 (에이전트 출금 시도)",
    trIdle: "출금 시도 0건 — 에이전트는 이 금고에서 아무것도 출금할 수 없습니다",
  },
  en: {
    freezeOn: "Emergency freeze ON — all agent signing and x402 payments are blocked",
    freezeOff: "Normal — only payments that pass every policy check get a signing request",
    savedOk: "Auto-saved · this browser only",
    savedFail: "Save failed — applies to this session only",
    loading: "Loading the live catalog…",
    badgeLoading: "Loading…",
    badgeLive: "LIVE · {mode}",
    badgeOffline: "Offline · built-in products",
    metaLive:
      "Mode {mode} · network {network}{testnet} · payTo {payTo}{configured} · settle-before-serve {sbs} · {n} products · as of {time}",
    metaFallback:
      "Could not load the live catalog ({err}). Simulating with the built-in product list; press 'Reload catalog' to retry.",
    configuredYes: " (configured)",
    configuredNo: " (not set · placeholder)",
    testnet: " (testnet)",
    catItemMeta: "{method} {path} · payTo {payTo} · {network}",
    allowFallback: "built-in",
    selectEmpty: "—",
    allowBadge: "allowed",
    resultAllowBadge: "ALLOWED",
    resultBlockBadge: "BLOCKED",
    resultPass: "Allowed — a signing request can be created",
    resultFail: "Blocked — no signing request was created",
    resultAllowText:
      "<b>{name}</b> {price} passed the policy. Remaining today <b>{daily}</b> · this month <b>{monthly}</b>.",
    batch: " ({ok} allowed · {blocked} blocked out of {n})",
    codeText: {
      EMERGENCY_FREEZE:
        "Emergency freeze is on, so every agent signing and x402 payment is blocked. Turn the freeze off to try again.",
      MAX_PER_TX_EXCEEDED: "This exceeds the per-transaction cap {maxPerTx} (requested {amount}). Raise the cap or remove the product.",
      DAILY_LIMIT_EXCEEDED:
        "Today's spend {spentToday} + this payment {amount} > daily limit {dailyLimit}. It resets when the UTC date changes.",
      MONTHLY_LIMIT_EXCEEDED:
        "This month's spend {spentMonth} + this payment {amount} > monthly limit {monthlyLimit}. It resets when the UTC month changes.",
      RESOURCE_NOT_ALLOWLISTED: "This product is not on the allowlist ({path}). Add it under allowlisted resources to pass.",
      PAYTO_MISMATCH: "The pinned payTo address does not match the catalog's payTo.",
      ASSET_MISMATCH: "The pinned asset address does not match the payment asset.",
      NETWORK_MISMATCH: "The pinned network does not match the payment network.",
      INVALID_AMOUNT: "The payment amount is not valid.",
      INVALID_PAYTO: "The payee address is not valid (0x + 40 hex characters).",
      INVALID_POLICY: "A policy value is not valid. Check the inputs.",
      INVALID_NONCE: "The delegated signing nonce is not valid.",
      PRIVATE_KEY_SHAPED_VALUE: "Values shaped like a private key (0x + 64 hex) are rejected.",
      PQC_APPROVAL_REQUIRED:
        "Blocked: the PQC secondary approval (ML-DSA / FALCON) is missing. A post-quantum signature verification is required before a signing request is made.",
      PLATFORM_FREEZE:
        "Blocked: the {platform} spend bucket is emergency-frozen. Only this platform is locked — the other 11 platforms and the Treasury stay safe.",
      PLATFORM_DAILY_LIMIT_EXCEEDED:
        "{platform} bucket today {pSpentToday} + this payment {amount} > platform daily limit {pDailyLimit}. Only this platform bucket is blocked.",
      PLATFORM_MONTHLY_LIMIT_EXCEEDED:
        "{platform} bucket this month {pSpentMonth} + this payment {amount} > platform monthly limit {pMonthlyLimit}. Only this platform bucket is blocked.",
      PLATFORM_UNKNOWN: "Unknown platform spend bucket ({platform}).",
    },
    checkNames: {
      PRIVATE_KEY_SHAPED_VALUE: "Private-key shape",
      EMERGENCY_FREEZE: "Emergency freeze",
      INVALID_POLICY: "Policy format",
      INVALID_AMOUNT: "Amount format",
      INVALID_PAYTO: "Payee address format",
      RESOURCE_NOT_ALLOWLISTED: "Allowlisted product",
      PAYTO_MISMATCH: "Payee address pin",
      ASSET_MISMATCH: "Asset pin",
      NETWORK_MISMATCH: "Network pin",
      MAX_PER_TX_EXCEEDED: "Per-transaction cap",
      DAILY_LIMIT_EXCEEDED: "Daily limit",
      MONTHLY_LIMIT_EXCEEDED: "Monthly limit",
      PQC_APPROVAL_REQUIRED: "PQC second approval",
      PLATFORM_UNKNOWN: "Platform bucket",
      PLATFORM_FREEZE: "Platform emergency freeze",
      PLATFORM_DAILY_LIMIT_EXCEEDED: "Platform daily limit",
      PLATFORM_MONTHLY_LIMIT_EXCEEDED: "Platform monthly limit",
      ALLOWED: "Final pass",
    },
    ledgerMeta: "{n} today · {m} this month · UTC {day} · simulated values",
    histAllow: "allowed",
    histBlock: "blocked",
    noHistory: "No attempts yet",
    err: {
      INVALID_POLICY: "A policy value is not valid.",
      INVALID_PAYTO: "The payee pin must be a 0x + 40-hex address.",
      PRIVATE_KEY_SHAPED_VALUE: "Private-key or seed-shaped values cannot be entered.",
    },
    errMax: "The per-transaction cap must be greater than 0.",
    errNum: "Limits must be numbers of 0 or more.",
    errRot: "The rotation period must be a whole number of 7 to 90 days.",
    payToPlaceholder: "0x… (blank = not pinned)",
    memberLoadingTitle: "Checking your AIDODO account…",
    memberLoadingSub: "Checking the Google OAuth session.",
    memberGuestTitle: "AIDODO account — sign in with Google",
    memberGuestSub:
      "The guardrail simulator below works without signing in. Sign in with Google (AIDODO account) to see your profile and roles here.",
    memberName: "{name}",
    memberGoogle: "Google OAuth session verified · AIDODO account",
    memberLogin: "Sign in with Google",
    memberPayMy: "My invoices · settlement account (Pay MY)",
    memberRolesAria: "Member roles",
    roles: {
      supplier: "B2B supplier",
      buyer: "B2B buyer",
      owner: "Owner",
      customer: "Guest",
      expert: "Expert",
      client: "Client",
      admin: "Admin",
    },
    bkSummary: "Frozen {frozen} · active {active} · 12 platforms",
    bkStateOn: "Active",
    bkStateFrozen: "Frozen",
    bkFreezeWord: "Freeze",
    bkDailyL: "Daily limit",
    bkToday: "Today {spent} / {limit}",
    bkFreezeAria: "{name} spend bucket emergency freeze",
    trBlocked: "Blocked — {code} · an agent cannot withdraw even 1 cent from the Treasury (withdrawal limit $0).",
    trTry: "Simulate an agent withdrawal attempt",
    trTryAgain: "Try again (agent withdrawal attempt)",
    trIdle: "0 withdrawal attempts — an agent can withdraw nothing from this vault",
  },
};

const $ = (id) => document.getElementById(id);
const root = $("guardrails");

function currentLang() {
  return (document.documentElement.getAttribute("lang") || "ko").toLowerCase().startsWith("en") ? "en" : "ko";
}

function t(key, vars) {
  const pack = T[currentLang()] || T.ko;
  const fallback = T.ko;
  let s = typeof pack[key] === "string" ? pack[key] : fallback[key];
  if (typeof s !== "string") return "";
  if (vars) {
    for (const [k, v] of Object.entries(vars)) s = s.split("{" + k + "}").join(String(v));
  }
  return s;
}

function escapeHtml(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtUsd(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "$0.00";
  return "$" + v.toFixed(v < 0.01 && v > 0 ? 4 : 2);
}

function shortAddr(a) {
  const s = String(a || "");
  if (s.length <= 14) return s || "—";
  return s.slice(0, 6) + "…" + s.slice(-4);
}

function fmtNumInput(n) {
  const v = Number(n);
  return Number.isFinite(v) ? v.toFixed(2) : "";
}

function fmtTime(d) {
  try {
    return d.toLocaleTimeString("en-GB", { hour12: false, timeZone: "UTC" }) + " UTC";
  } catch (e) {
    return d.toISOString().slice(11, 19) + " UTC";
  }
}

const SESSION_URL = "https://api.aidodo.kr/v1/account/session?probe=1";
const ACCOUNT_URL = "https://cloud.aidodo.kr/account/";

const state = {
  policy: normalizePolicy({}),
  ledger: emptyLedger(new Date()),
  history: [],
  products: [],
  catalog: null,
  catalogState: "loading", // loading | live | fallback
  catalogError: "",
  selectedId: "",
  lastResult: null,
  lastProduct: null,
  lastDelegation: null,
  lastBatch: null,
  /* 수금 금고 × 12개 플랫폼 지출 버킷 */
  budgets: emptyPlatformBudgets(new Date()),
  selectedPlatform: "pay",
  treasuryLast: null,
  /* AIDODO 통합회원(Google OAuth) 세션 */
  member: { status: "loading", session: null },
};

function loadState() {
  let raw = null;
  try {
    raw = JSON.parse(localStorage.getItem(STORE_KEY) || "null");
  } catch (e) {
    raw = null;
  }
  if (raw && typeof raw === "object") {
    state.policy = normalizePolicy(raw.policy || {});
    state.ledger = rollLedger(raw.ledger || {}, new Date());
    state.history = Array.isArray(raw.history) ? raw.history.slice(0, 8) : [];
    state.budgets = normalizePlatformBudgets(raw.budgets || {}, new Date());
    state.selectedPlatform = AIDODO_PLATFORM_KEYS.includes(raw.selectedPlatform) ? raw.selectedPlatform : "pay";
  } else {
    state.policy = normalizePolicy({});
    state.ledger = emptyLedger(new Date());
    state.history = [];
    state.budgets = emptyPlatformBudgets(new Date());
    state.selectedPlatform = "pay";
  }
}

function saveState() {
  try {
    localStorage.setItem(
      STORE_KEY,
      JSON.stringify({
        policy: state.policy,
        ledger: state.ledger,
        history: state.history.slice(0, 8),
        budgets: state.budgets,
        selectedPlatform: state.selectedPlatform,
      })
    );
    return true;
  } catch (e) {
    return false;
  }
}

function markSaved() {
  const el = $("grSaved");
  if (!el) return;
  const ok = saveState();
  el.textContent = t(ok ? "savedOk" : "savedFail");
  el.setAttribute("data-i18n", ok ? "grSavedNote" : "grSavedFail");
  el.style.color = ok ? "" : "#B42318";
}

function normalizeProduct(p) {
  const price = p.price && typeof p.price === "object" ? p.price : {};
  const usdRaw = price.usd != null ? Number(price.usd) : Number(p.maxAmountRequired || 0) / 1e6;
  const usd = Number.isFinite(usdRaw) ? usdRaw : 0;
  return {
    id: String(p.id || p.path || ""),
    name: String(p.name || p.id || ""),
    name_en: String(p.name_en || p.name || p.id || ""),
    method: String(p.method || "POST"),
    path: String(p.path || ""),
    url: String(p.url || ""),
    usd,
    display: String(price.usd_display || "$" + usd.toFixed(2)),
    atomic: String(price.atomic || p.maxAmountRequired || Math.round(usd * 1e6)),
    payTo: String(p.payTo || ""),
    asset: String(p.asset || ""),
    network: String(p.network || ""),
    network_name: String(p.network_name || ""),
    scheme: String(p.scheme || "exact"),
    fallback: Boolean(p.fallback),
  };
}

function productLabel(p) {
  if (!p) return "";
  return currentLang() === "en" && p.name_en ? p.name_en : p.name;
}

/* ---------- policy form ---------- */
function fillForm() {
  const p = state.policy;
  $("grMaxPerTx").value = fmtNumInput(p.maxPerTxUsd);
  $("grDaily").value = fmtNumInput(p.dailyLimitUsd);
  $("grMonthly").value = fmtNumInput(p.monthlyLimitUsd);
  $("grPayToPin").value = p.payToPin || "";
  $("grPayToPin").placeholder = t("payToPlaceholder");
  $("grPqcReq").checked = p.pqc.required !== false;
  $("grRotationDays").value = String(p.receive.rotationDays || 30);
  $("grPqcApproval").checked = true;
}

function showPolicyErr(msg) {
  const el = $("grPolicyErr");
  if (!el) return;
  el.textContent = msg;
  el.hidden = false;
}

function hidePolicyErr() {
  const el = $("grPolicyErr");
  if (el) el.hidden = true;
}

function readPolicyForm() {
  const checked = Array.from(document.querySelectorAll('#grAllow input[type="checkbox"]:checked')).map((i) => i.value);
  return {
    freeze: state.policy.freeze,
    maxPerTxUsd: Number($("grMaxPerTx").value),
    dailyLimitUsd: Number($("grDaily").value),
    monthlyLimitUsd: Number($("grMonthly").value),
    allowlistedResources: checked,
    payToPin: $("grPayToPin").value.trim(),
    assetPin: state.policy.assetPin,
    networkPin: state.policy.networkPin,
    pqc: {
      required: Boolean($("grPqcReq").checked),
      primaryScheme: state.policy.pqc.primaryScheme,
      fallbackScheme: state.policy.pqc.fallbackScheme,
    },
    receive: { rotationDays: Number($("grRotationDays").value) },
  };
}

function onPolicyInput() {
  const ids = ["grMaxPerTx", "grDaily", "grMonthly"];
  for (const id of ids) {
    const raw = $(id).value.trim();
    const n = Number(raw);
    if (raw === "" || !Number.isFinite(n) || n < 0) {
      showPolicyErr(t("errNum"));
      return;
    }
  }
  if (Number($("grMaxPerTx").value) <= 0) {
    showPolicyErr(t("errMax"));
    return;
  }
  const rotRaw = $("grRotationDays").value.trim();
  const rot = Number(rotRaw);
  if (rotRaw === "" || !Number.isFinite(rot) || !Number.isInteger(rot) || rot < 7 || rot > 90) {
    showPolicyErr(t("errRot"));
    return;
  }
  const raw = readPolicyForm();
  const v = validatePolicy(raw);
  if (!v.ok) {
    const e = v.errors[0];
    let msg = e.message;
    if (currentLang() === "en") msg = (T.en.err && T.en.err[e.code]) || e.message;
    if (e.code === "INVALID_POLICY" && e.field === "maxPerTxUsd" && currentLang() === "en") msg = t("errMax");
    showPolicyErr(msg);
    return;
  }
  hidePolicyErr();
  state.policy = v.policy;
  state.lastResult = null;
  state.lastDelegation = null;
  state.lastBatch = null;
  markSaved();
  renderPolicyJson();
  renderResult();
  renderFreezeStateOnly();
}

function renderFreeze() {
  const btn = $("grFreeze");
  if (!btn) return;
  const on = Boolean(state.policy.freeze);
  btn.setAttribute("aria-checked", on ? "true" : "false");
  btn.classList.toggle("is-on", on);
  renderFreezeStateOnly();
}

function renderFreezeStateOnly() {
  const el = $("grFreezeState");
  if (!el) return;
  const on = Boolean(state.policy.freeze);
  el.textContent = on ? t("freezeOn") : t("freezeOff");
  el.classList.toggle("is-on", on);
}

function renderPolicyJson() {
  const el = $("grPolicyJson");
  if (!el) return;
  const view = {
    version: state.policy.version,
    freeze: state.policy.freeze,
    maxPerTxUsd: state.policy.maxPerTxUsd,
    dailyLimitUsd: state.policy.dailyLimitUsd,
    monthlyLimitUsd: state.policy.monthlyLimitUsd,
    allowlistedResources: state.policy.allowlistedResources,
    payToPin: state.policy.payToPin || null,
    assetPin: state.policy.assetPin || null,
    networkPin: state.policy.networkPin || null,
    pqc: state.policy.pqc,
    receive: state.policy.receive,
    multisig: state.policy.multisig,
    signing: state.policy.signing,
  };
  el.textContent = JSON.stringify(view, null, 2);
}

/* ---------- 수금 금고(Treasury) · 12개 플랫폼 지출 버킷 ---------- */
function platformByKey(key) {
  return AIDODO_PLATFORMS.find((p) => p.key === key) || null;
}

function platformLabel(key) {
  const p = platformByKey(key);
  return p ? p.name : String(key || "");
}

function currPlatform() {
  return AIDODO_PLATFORM_KEYS.includes(state.selectedPlatform) ? state.selectedPlatform : "pay";
}

function buildPlatformSelect() {
  const sel = $("grSimPlatform");
  if (!sel) return;
  sel.innerHTML = AIDODO_PLATFORMS.map(
    (p) => `<option value="${escapeHtml(p.key)}">${escapeHtml(p.name)} — ${escapeHtml(p.host)}</option>`
  ).join("");
  sel.value = currPlatform();
}

function renderBudgetJson() {
  const el = $("grBudgetJson");
  if (!el) return;
  const view = {
    treasury: state.budgets.treasury,
    platformBudgets: state.budgets.platformBudgets,
  };
  el.textContent = JSON.stringify(view, null, 2);
}

function renderBucketsSummary() {
  const el = $("grBucketsSummary");
  if (!el) return;
  const sum = summarizePlatformBudgets(state.budgets, new Date());
  el.textContent = t("bkSummary", { frozen: sum.frozenCount, active: sum.activeCount });
  el.classList.toggle("is-frozen", sum.frozenCount > 0);
}

function refreshBucket(key) {
  const b = state.budgets.platformBudgets[key];
  if (!b) return;
  const p = platformByKey(key);
  const card = document.querySelector(`[data-bk-card="${key}"]`);
  if (!card) return;
  const frozen = Boolean(b.freeze);
  card.dataset.state = frozen ? "frozen" : "on";
  const sw = card.querySelector("[data-bk-freeze]");
  if (sw) {
    sw.setAttribute("aria-checked", frozen ? "true" : "false");
    const aria = t("bkFreezeAria", { name: p ? p.name : key });
    sw.setAttribute("aria-label", aria);
    sw.title = aria;
  }
  const pill = card.querySelector("[data-bk-state]");
  if (pill) pill.textContent = frozen ? t("bkStateFrozen") : t("bkStateOn");
  const spent = card.querySelector("[data-bk-spent]");
  if (spent) spent.textContent = t("bkToday", { spent: fmtUsd(b.spentTodayUsd), limit: fmtUsd(b.dailyLimitUsd) });
  const bar = card.querySelector("[data-bk-bar]");
  if (bar) {
    const pct = b.dailyLimitUsd > 0 ? Math.max(0, Math.min(100, (b.spentTodayUsd / b.dailyLimitUsd) * 100)) : 100;
    bar.style.width = pct.toFixed(1) + "%";
    const wrap = bar.parentElement;
    if (wrap) {
      wrap.classList.toggle("is-near", pct >= 80 && pct < 100);
      wrap.classList.toggle("is-full", pct >= 100);
    }
  }
}

function refreshBucketsUi() {
  for (const key of AIDODO_PLATFORM_KEYS) refreshBucket(key);
  renderBucketsSummary();
  renderBudgetJson();
}

function buildPlatformBuckets() {
  const host = $("grBuckets");
  if (!host) return;
  host.innerHTML = AIDODO_PLATFORMS.map((p) => {
    const b = state.budgets.platformBudgets[p.key];
    const aria = escapeHtml(t("bkFreezeAria", { name: p.name }));
    return (
      `<div class="gr-bucket" role="listitem" data-bk-card="${p.key}" data-state="${b.freeze ? "frozen" : "on"}">` +
        `<div class="gr-bk-top">` +
          `<span class="gr-bk-name"><b>${escapeHtml(p.name)}</b><code>${escapeHtml(p.host)}</code></span>` +
          `<span class="gr-bk-state" data-bk-state>${escapeHtml(b.freeze ? t("bkStateFrozen") : t("bkStateOn"))}</span>` +
          `<button class="gr-bk-freeze" type="button" role="switch" aria-checked="${b.freeze ? "true" : "false"}" data-bk-freeze="${p.key}" aria-label="${aria}" title="${aria}">` +
            `<span class="gr-bk-switch-lbl">${escapeHtml(t("bkFreezeWord"))}</span>` +
            `<span class="gr-bk-track" aria-hidden="true"><span></span></span>` +
          `</button>` +
        `</div>` +
        `<div class="gr-bk-mid">` +
          `<label class="gr-bk-limit"><span>${escapeHtml(t("bkDailyL"))}</span>` +
            `<span class="gr-usd"><span aria-hidden="true">$</span><input type="number" inputmode="decimal" min="0" step="0.01" value="${fmtNumInput(b.dailyLimitUsd)}" data-bk-daily="${p.key}" aria-label="${escapeHtml(p.name)} ${escapeHtml(t("bkDailyL"))}"></span>` +
          `</label>` +
          `<span class="gr-bk-spent" data-bk-spent>${escapeHtml(t("bkToday", { spent: fmtUsd(b.spentTodayUsd), limit: fmtUsd(b.dailyLimitUsd) }))}</span>` +
        `</div>` +
        `<div class="gr-bar gr-bk-bar" aria-hidden="true"><span data-bk-bar="${p.key}"></span></div>` +
      `</div>`
    );
  }).join("");
  refreshBucketsUi();
}

function onBucketDailyInput(key, input) {
  const b = state.budgets.platformBudgets[key];
  if (!b) return;
  const n = Number(input.value);
  if (input.value.trim() === "" || !Number.isFinite(n) || n < 0) return;
  state.budgets = normalizePlatformBudgets(state.budgets, new Date());
  state.budgets.platformBudgets[key] = { ...state.budgets.platformBudgets[key], dailyLimitUsd: Math.round(n * 1e6) / 1e6 };
  state.lastResult = null;
  state.lastDelegation = null;
  state.lastBatch = null;
  markSaved();
  refreshBucket(key);
  renderBucketsSummary();
  renderBudgetJson();
  renderResult();
}

function toggleBucketFreeze(key) {
  const b = state.budgets.platformBudgets[key];
  if (!b) return;
  state.budgets = freezePlatform(state.budgets, key, !b.freeze, new Date());
  state.lastResult = null;
  state.lastDelegation = null;
  state.lastBatch = null;
  markSaved();
  refreshBucketsUi();
  renderResult();
}

/* ---------- 수금 금고(Treasury) — 입금 전용 · 에이전트 출금 0원 ---------- */
function renderTreasury() {
  const res = $("grTreasuryResult");
  const btn = $("grTreasuryTry");
  if (btn) {
    btn.removeAttribute("data-i18n");
    btn.textContent = t(state.treasuryLast ? "trTryAgain" : "trTry");
  }
  if (!res) return;
  res.removeAttribute("data-i18n");
  if (!state.treasuryLast) {
    res.dataset.state = "idle";
    res.textContent = t("trIdle");
    return;
  }
  res.dataset.state = "block";
  res.textContent = t("trBlocked", { code: state.treasuryLast.code });
}

function tryTreasuryWithdraw() {
  const out = evaluateTreasuryAction(state.budgets.treasury, { type: "withdraw", actor: "agent", amountUsd: 0.01 });
  state.treasuryLast = out;
  renderTreasury();
}

/* ---------- AIDODO 통합회원(Google OAuth) 세션 ---------- */
function normalizeMemberSession(s) {
  if (!s || s.authenticated !== true) return null;
  const u = s.user && typeof s.user === "object" ? s.user : {};
  return {
    name: String(u.name || "").trim(),
    email: String(u.email || "").trim(),
    isAdmin: Boolean(u.isAdmin),
    roles: Array.isArray(s.roles) ? s.roles.map((r) => String(r || "").toLowerCase()).filter(Boolean) : [],
    activeRole: String(s.activeRole || "").toLowerCase(),
  };
}

function applyMember(session) {
  const m = normalizeMemberSession(session);
  state.member = m ? { status: "member", session: m } : { status: "guest", session: null };
  renderMember();
}

function roleLabel(role) {
  const labels = (T[currentLang()] || T.ko).roles || T.ko.roles;
  return labels[role] || role;
}

function renderMember() {
  const box = $("grMember");
  const nameEl = $("grMemberName");
  const subEl = $("grMemberSub");
  const avEl = $("grMemberAv");
  const rolesEl = $("grMemberRoles");
  const login = $("grMemberLogin");
  if (!box || !nameEl || !subEl || !login) return;
  /* 동적 텍스트는 pay.js 사전 적용 대상에서 뺀다 — 언어 전환은 이 모듈이 다시 그린다 */
  nameEl.removeAttribute("data-i18n");
  subEl.removeAttribute("data-i18n");
  login.removeAttribute("data-i18n");
  const st = state.member.status;
  box.dataset.state = st;
  if (st === "loading") {
    if (avEl) avEl.textContent = "G";
    nameEl.textContent = t("memberLoadingTitle");
    subEl.textContent = t("memberLoadingSub");
    login.textContent = t("memberLogin");
    login.href = ACCOUNT_URL;
    if (rolesEl) { rolesEl.hidden = true; rolesEl.innerHTML = ""; }
    return;
  }
  if (st !== "member" || !state.member.session) {
    if (avEl) avEl.textContent = "G";
    nameEl.textContent = t("memberGuestTitle");
    subEl.textContent = t("memberGuestSub");
    login.textContent = t("memberLogin");
    login.href = ACCOUNT_URL + "?next=" + encodeURIComponent(location.origin + location.pathname + location.search);
    if (rolesEl) { rolesEl.hidden = true; rolesEl.innerHTML = ""; }
    return;
  }
  const m = state.member.session;
  const display = m.name || m.email || "AIDODO";
  if (avEl) avEl.textContent = (m.name || m.email || "A").slice(0, 1).toUpperCase();
  nameEl.textContent = m.name ? t("memberName", { name: m.name }) : display;
  subEl.textContent = (m.email ? m.email + " · " : "") + t("memberGoogle");
  login.textContent = t("memberPayMy");
  login.href = ACCOUNT_URL + "?tab=invoices";
  if (rolesEl) {
    const list = m.roles.slice();
    if (m.isAdmin && !list.includes("admin")) list.unshift("admin");
    const active = m.activeRole || list[0] || "";
    rolesEl.hidden = false;
    rolesEl.setAttribute("aria-label", t("memberRolesAria"));
    rolesEl.innerHTML = list.length
      ? list
          .map((r) => `<span class="gr-role${r === active ? " is-active" : ""}${r === "admin" ? " is-admin" : ""}">${escapeHtml(roleLabel(r))}</span>`)
          .join("")
      : `<span class="gr-role is-active">${escapeHtml(roleLabel(active || "customer"))}</span>`;
  }
}

function startMemberWatch() {
  const acc = window.aidodoAccount;
  if (acc && typeof acc.getSession === "function") {
    const cur = acc.getSession();
    if (cur && cur.authenticated) applyMember(cur);
    if (typeof acc.refresh === "function") {
      Promise.resolve(acc.refresh()).then(applyMember).catch(() => {});
    } else {
      applyMember(cur);
    }
    return;
  }
  let tries = 0;
  const timer = setInterval(() => {
    tries += 1;
    if (window.aidodoAccount) {
      clearInterval(timer);
      startMemberWatch();
      return;
    }
    if (tries >= 40) {
      clearInterval(timer);
      fetch(SESSION_URL, { credentials: "include", cache: "no-store", headers: { Accept: "application/json" } })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => applyMember(d))
        .catch(() => applyMember(null));
    }
  }, 200);
}

/* ---------- allowlist ---------- */
function allowPaths() {
  const seen = new Set();
  const list = [];
  for (const p of state.products) {
    if (p.path && !seen.has(p.path)) {
      seen.add(p.path);
      list.push({ path: p.path, product: p });
    }
  }
  for (const path of state.policy.allowlistedResources) {
    if (!seen.has(path)) {
      seen.add(path);
      list.push({ path, product: null });
    }
  }
  return list;
}

function buildAllowlist() {
  const host = $("grAllow");
  if (!host) return;
  const items = allowPaths();
  if (!items.length) {
    host.innerHTML = '<span class="hint">—</span>';
    return;
  }
  host.innerHTML = items
    .map(({ path, product }) => {
      const checked = state.policy.allowlistedResources.includes(path) ? " checked" : "";
      const name = product ? escapeHtml(productLabel(product)) : escapeHtml(path);
      const extra = product
        ? `<code>${escapeHtml(path)} · ${escapeHtml(product.method)} · ${escapeHtml(product.display)}</code>`
        : `<code>${escapeHtml(path)}</code>`;
      return `<label><input type="checkbox" value="${escapeHtml(path)}"${checked}><span><b>${name}</b><br>${extra}</span></label>`;
    })
    .join("");
}

/* ---------- catalog ---------- */
async function loadCatalog() {
  state.catalogState = "loading";
  state.catalogError = "";
  renderCatalog();
  renderProductSelect();
  enableSim(false);
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 9000);
    const res = await fetch(CATALOG_URL, {
      signal: ctrl.signal,
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    if (!data || !Array.isArray(data.products)) throw new Error("invalid catalog");
    state.catalog = data;
    state.products = data.products.map(normalizeProduct);
    state.catalogState = "live";
  } catch (err) {
    state.catalogState = "fallback";
    state.catalogError = String((err && err.message) || err || "network");
    state.products = FALLBACK_PRODUCTS.map(normalizeProduct);
  }
  if (!state.selectedId || !state.products.some((p) => p.id === state.selectedId)) {
    state.selectedId = state.products[0] ? state.products[0].id : "";
  }
  buildAllowlist();
  renderCatalog();
  renderProductSelect();
  enableSim(state.products.length > 0);
}

function enableSim(on) {
  const sel = $("grSimProduct");
  const b1 = $("grSimBtn");
  const b5 = $("grSim5Btn");
  if (sel) sel.disabled = !on;
  if (b1) b1.disabled = !on;
  if (b5) b5.disabled = !on;
}

function renderCatalog() {
  const badge = $("grCatBadge");
  const meta = $("grCatMeta");
  const list = $("grCatList");
  if (!badge || !meta || !list) return;

  if (state.catalogState === "loading") {
    badge.dataset.state = "loading";
    badge.textContent = t("badgeLoading");
    meta.textContent = t("loading");
    list.innerHTML = "";
    return;
  }
  if (state.catalogState === "fallback") {
    badge.dataset.state = "err";
    badge.textContent = t("badgeOffline");
    meta.textContent = t("metaFallback", { err: state.catalogError || "network" });
  } else {
    const pay = (state.catalog && state.catalog.payment) || {};
    const mode = String(pay.mode || "mock");
    const n = state.products.length;
    badge.dataset.state = mode === "mock" ? "mock" : "live";
    badge.textContent = t("badgeLive", { mode: mode.toUpperCase() });
    const when = state.catalog && state.catalog.generated_at ? new Date(state.catalog.generated_at) : new Date();
    meta.textContent = t("metaLive", {
      mode,
      network: pay.network_name || pay.network || "—",
      testnet: pay.testnet ? t("testnet") : "",
      payTo: shortAddr(pay.pay_to),
      configured: pay.pay_to_configured ? t("configuredYes") : t("configuredNo"),
      sbs: pay.settle_before_serve === false ? "false" : "true",
      n,
      time: Number.isNaN(when.getTime()) ? "—" : fmtTime(when),
    });
  }

  list.innerHTML = state.products
    .map((p) => {
      const sel = p.id === state.selectedId ? " is-selected" : "";
      const fallbackTag = p.fallback ? ` · ${escapeHtml(t("allowFallback"))}` : "";
      return (
        `<button type="button" class="gr-cat-item${sel}" data-gr-product="${escapeHtml(p.id)}" aria-pressed="${p.id === state.selectedId}">` +
        `<span><span class="n">${escapeHtml(productLabel(p))}</span>` +
        `<span class="m">${escapeHtml(t("catItemMeta", { method: p.method, path: p.path, payTo: shortAddr(p.payTo), network: p.network_name || p.network }))}${fallbackTag}</span></span>` +
        `<span class="p">${escapeHtml(p.display)}<small>${escapeHtml(p.atomic)} atomic</small></span>` +
        `</button>`
      );
    })
    .join("");
}

function renderProductSelect() {
  const sel = $("grSimProduct");
  if (!sel) return;
  if (!state.products.length) {
    sel.innerHTML = `<option value="">${escapeHtml(t("selectEmpty"))}</option>`;
    return;
  }
  sel.innerHTML = state.products
    .map((p) => `<option value="${escapeHtml(p.id)}">${escapeHtml(productLabel(p))} — ${escapeHtml(p.display)} (${escapeHtml(p.method)} ${escapeHtml(p.path)})</option>`)
    .join("");
  sel.value = state.selectedId;
}

/* ---------- simulator ---------- */
function runAttempts(n) {
  const product = state.products.find((p) => p.id === state.selectedId);
  if (!product) return;
  const now = new Date();
  const platform = currPlatform();
  let last = null;
  let okCount = 0;
  let delegation = null;
  for (let i = 0; i < n; i++) {
    const request = {
      resource: product.path,
      amountUsd: product.usd,
      payTo: product.payTo,
      asset: product.asset,
      network: product.network,
      scheme: product.scheme,
    };
    const pqcBox = $("grPqcApproval");
    if (pqcBox && pqcBox.checked) {
      request.pqcApproval = { scheme: state.policy.pqc.primaryScheme, verified: true };
    }
    // ① 플랫폼 지출 버킷 먼저 판정 — 그 플랫폼만의 일일/월간 한도와 개별 긴급정지
    const platCheck = evaluatePlatformSpend(state.budgets, platform, { amountUsd: product.usd }, now);
    let result;
    let allowed = false;
    if (!platCheck.allowed) {
      result = platCheck;
    } else {
      // ② 전역 에이전트 정책 판정
      const out = evaluateAndRecord(state.policy, request, state.ledger, now);
      state.ledger = out.ledger;
      result = out.result;
      if (out.result.allowed) {
        allowed = true;
        // ③ 통과한 결제만 그 플랫폼 버킷에 합산(다른 11개·수금 금고는 그대로)
        const rec = evaluateAndRecordPlatform(state.budgets, platform, { amountUsd: product.usd }, now);
        state.budgets = rec.budgets;
        delegation = buildDelegationAuthorization(state.policy, request, { at: now });
      }
    }
    last = result;
    if (allowed) okCount += 1;
    state.history.unshift({
      t: fmtTime(now),
      id: product.id,
      name: product.name,
      name_en: product.name_en || product.name,
      price: product.display,
      allowed,
      code: result.code,
      platform,
    });
  }
  state.history = state.history.slice(0, 8);
  state.lastResult = last;
  state.lastProduct = product;
  state.lastDelegation = last && last.allowed ? delegation : null;
  state.lastBatch = n > 1 ? { n, ok: okCount, blocked: n - okCount } : null;
  markSaved();
  renderResult();
  renderLedger();
  refreshBucketsUi();
  renderHistory();
}

function localizedResultText(result, product) {
  const lang = currentLang();
  if (result.allowed) {
    // 잔여액은 방금 결제까지 합산한 원장 기준으로 보여 준다.
    const dailyLeft = Math.max(0, state.policy.dailyLimitUsd - state.ledger.spentTodayUsd);
    const monthLeft = Math.max(0, state.policy.monthlyLimitUsd - state.ledger.spentThisMonthUsd);
    let s = t("resultAllowText", {
      name: product ? productLabel(product) : "",
      price: product ? product.display : fmtUsd(result.request.amountUsd),
      daily: fmtUsd(dailyLeft),
      monthly: fmtUsd(monthLeft),
    });
    if (state.lastBatch) s += escapeHtml(t("batch", state.lastBatch));
    return s;
  }
  const map = (T[lang] || T.ko).codeText || T.ko.codeText;
  const tpl = map[result.code] || result.code;
  const pKey = result.platform && AIDODO_PLATFORM_KEYS.includes(result.platform) ? result.platform : currPlatform();
  const pb = state.budgets.platformBudgets[pKey] || {};
  let out = tpl
    .split("{maxPerTx}").join(fmtUsd(state.policy.maxPerTxUsd))
    .split("{dailyLimit}").join(fmtUsd(state.policy.dailyLimitUsd))
    .split("{monthlyLimit}").join(fmtUsd(state.policy.monthlyLimitUsd))
    .split("{spentToday}").join(fmtUsd(result.ledger.spentTodayUsd))
    .split("{spentMonth}").join(fmtUsd(result.ledger.spentThisMonthUsd))
    .split("{amount}").join(product ? product.display : fmtUsd(result.request.amountUsd))
    .split("{path}").join(result.request.path || "—")
    .split("{platform}").join(escapeHtml(platformLabel(pKey)))
    .split("{pDailyLimit}").join(fmtUsd(pb.dailyLimitUsd))
    .split("{pMonthlyLimit}").join(fmtUsd(pb.monthlyLimitUsd))
    .split("{pSpentToday}").join(fmtUsd(pb.spentTodayUsd))
    .split("{pSpentMonth}").join(fmtUsd(pb.spentThisMonthUsd));
  if (state.lastBatch) out += escapeHtml(t("batch", state.lastBatch));
  return out;
}

function renderResult() {
  const box = $("grResult");
  if (!box) return;
  const r = state.lastResult;
  if (!r) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  box.dataset.state = r.allowed ? "allow" : "block";
  const badge = $("grResultBadge");
  const code = $("grResultCode");
  const text = $("grResultText");
  const checks = $("grChecks");
  const delWrap = $("grDelWrap");
  const del = $("grDel");
  if (badge) badge.textContent = r.allowed ? t("resultAllowBadge") : t("resultBlockBadge");
  if (code) code.textContent = r.code;
  if (text) text.innerHTML = localizedResultText(r, state.lastProduct);
  const names = (T[currentLang()] || T.ko).checkNames || T.ko.checkNames;
  if (checks) {
    checks.innerHTML = (r.checks || [])
      .map((c) => {
        const nm = names[c.code] || c.code;
        return `<li class="${c.passed ? "is-pass" : "is-fail"}">${c.passed ? "✓" : "✕"} ${escapeHtml(nm)}</li>`;
      })
      .join("");
  }
  if (delWrap && del) {
    if (r.allowed && state.lastDelegation && state.lastDelegation.ok) {
      delWrap.hidden = false;
      del.textContent = JSON.stringify(state.lastDelegation, null, 2);
    } else {
      delWrap.hidden = true;
      del.textContent = "—";
    }
  }
}

function renderLedger() {
  const today = $("grTodayTxt");
  const month = $("grMonthTxt");
  const todayBar = $("grTodayBar");
  const monthBar = $("grMonthBar");
  const meta = $("grLedgerMeta");
  if (!today || !month || !todayBar || !monthBar) return;
  const l = state.ledger;
  const p = state.policy;
  today.textContent = `${fmtUsd(l.spentTodayUsd)} / ${fmtUsd(p.dailyLimitUsd)}`;
  month.textContent = `${fmtUsd(l.spentThisMonthUsd)} / ${fmtUsd(p.monthlyLimitUsd)}`;
  const pct = (spent, limit) => {
    if (!(limit > 0)) return 100;
    return Math.max(0, Math.min(100, (spent / limit) * 100));
  };
  const paint = (bar, pctVal) => {
    bar.style.width = pctVal.toFixed(1) + "%";
    const wrap = bar.parentElement;
    if (wrap) {
      wrap.classList.toggle("is-near", pctVal >= 80 && pctVal < 100);
      wrap.classList.toggle("is-full", pctVal >= 100);
    }
  };
  paint(todayBar, pct(l.spentTodayUsd, p.dailyLimitUsd));
  paint(monthBar, pct(l.spentThisMonthUsd, p.monthlyLimitUsd));
  if (meta) meta.textContent = t("ledgerMeta", { n: l.txToday, m: l.txMonth, day: l.dayKey });
}

function renderHistory() {
  const ul = $("grHistory");
  if (!ul) return;
  if (!state.history.length) {
    ul.innerHTML = `<li class="gr-empty">${escapeHtml(t("noHistory"))}</li>`;
    return;
  }
  const lang = currentLang();
  ul.innerHTML = state.history
    .map((h) => {
      const nm = lang === "en" && h.name_en ? h.name_en : h.name;
      const verb = h.allowed ? t("histAllow") : t("histBlock");
      const plat = h.platform ? escapeHtml(platformLabel(h.platform)) + " · " : "";
      return `<li class="${h.allowed ? "is-allow" : "is-block"}"><span class="dot"></span><span>${escapeHtml(h.t)} · ${plat}${escapeHtml(nm || h.id)} ${escapeHtml(h.price || "")} · ${escapeHtml(verb)}</span><span class="h-code">${escapeHtml(h.code)}</span></li>`;
    })
    .join("");
}

function renderAllowlistAndAll() {
  buildAllowlist();
  renderFreeze();
  renderPolicyJson();
  renderCatalog();
  renderProductSelect();
  renderResult();
  renderLedger();
  renderHistory();
  renderMember();
  renderTreasury();
  buildPlatformBuckets();
  const pin = $("grPayToPin");
  if (pin) pin.placeholder = t("payToPlaceholder");
  const saved = $("grSaved");
  if (saved) {
    const fail = saved.getAttribute("data-i18n") === "grSavedFail";
    saved.textContent = t(fail ? "savedFail" : "savedOk");
  }
}

function bind() {
  const freeze = $("grFreeze");
  if (freeze) {
    freeze.addEventListener("click", () => {
      state.policy = normalizePolicy({ ...state.policy, freeze: !state.policy.freeze });
      state.lastResult = null;
      state.lastDelegation = null;
      state.lastBatch = null;
      markSaved();
      renderFreeze();
      renderPolicyJson();
      renderResult();
    });
  }
  for (const id of ["grMaxPerTx", "grDaily", "grMonthly", "grRotationDays", "grPayToPin"]) {
    const el = $(id);
    if (el) el.addEventListener("input", onPolicyInput);
  }
  const pqcReq = $("grPqcReq");
  if (pqcReq) pqcReq.addEventListener("change", onPolicyInput);
  document.querySelectorAll("[data-gr-max]").forEach((b) => {
    b.addEventListener("click", () => {
      const inp = $("grMaxPerTx");
      if (!inp) return;
      inp.value = fmtNumInput(Number(b.getAttribute("data-gr-max")) || 0.5);
      onPolicyInput();
    });
  });
  const allow = $("grAllow");
  if (allow) allow.addEventListener("change", onPolicyInput);

  const retry = $("grCatRetry");
  if (retry) retry.addEventListener("click", () => loadCatalog());

  const cat = $("grCatList");
  if (cat) {
    cat.addEventListener("click", (ev) => {
      const btn = ev.target && ev.target.closest ? ev.target.closest("[data-gr-product]") : null;
      if (!btn) return;
      state.selectedId = btn.getAttribute("data-gr-product") || "";
      renderCatalog();
      renderProductSelect();
    });
  }
  const sel = $("grSimProduct");
  if (sel) {
    sel.addEventListener("change", () => {
      state.selectedId = sel.value;
      renderCatalog();
    });
  }
  const b1 = $("grSimBtn");
  if (b1) b1.addEventListener("click", () => runAttempts(1));
  const b5 = $("grSim5Btn");
  if (b5) b5.addEventListener("click", () => runAttempts(5));
  const rst = $("grResetLedger");
  if (rst) {
    rst.addEventListener("click", () => {
      state.ledger = emptyLedger(new Date());
      state.budgets = resetPlatformSpending(state.budgets, new Date());
      state.lastResult = null;
      state.lastDelegation = null;
      state.lastBatch = null;
      markSaved();
      renderResult();
      renderLedger();
      refreshBucketsUi();
    });
  }

  /* 플랫폼 지출 버킷 선택 · 개별 일일 한도 · 개별 긴급정지 스위치 */
  const platSel = $("grSimPlatform");
  if (platSel) {
    platSel.addEventListener("change", () => {
      state.selectedPlatform = AIDODO_PLATFORM_KEYS.includes(platSel.value) ? platSel.value : "pay";
      state.lastResult = null;
      state.lastDelegation = null;
      state.lastBatch = null;
      markSaved();
      renderResult();
    });
  }
  const buckets = $("grBuckets");
  if (buckets) {
    buckets.addEventListener("input", (ev) => {
      const inp = ev.target && ev.target.closest ? ev.target.closest("[data-bk-daily]") : null;
      if (inp) onBucketDailyInput(inp.getAttribute("data-bk-daily"), inp);
    });
    buckets.addEventListener("click", (ev) => {
      const sw = ev.target && ev.target.closest ? ev.target.closest("[data-bk-freeze]") : null;
      if (sw) toggleBucketFreeze(sw.getAttribute("data-bk-freeze"));
    });
  }
  const trTry = $("grTreasuryTry");
  if (trTry) trTry.addEventListener("click", tryTreasuryWithdraw);

  /* AIDODO 통합회원 위젯(account-widget.js) 세션 이벤트 */
  document.addEventListener("aidodo:account", (ev) => {
    const d = ev && ev.detail;
    if (!d) return;
    if (d.session && d.session.authenticated) applyMember(d.session);
    else if (d.status === "guest") applyMember(null);
  });
  const pqcBox = $("grPqcApproval");
  if (pqcBox) {
    pqcBox.addEventListener("change", () => {
      state.lastResult = null;
      state.lastDelegation = null;
      state.lastBatch = null;
      renderResult();
    });
  }

  // 언어 전환(pay.js 가 html lang 을 바꾼다) → 동적 텍스트 다시 그리기
  try {
    new MutationObserver(() => renderAllowlistAndAll()).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["lang"],
    });
  } catch (e) {}
}

function init() {
  loadState();
  fillForm();
  buildAllowlist();
  buildPlatformSelect();
  buildPlatformBuckets();
  renderTreasury();
  renderMember();
  renderFreeze();
  renderPolicyJson();
  renderLedger();
  renderHistory();
  renderResult();
  bind();
  loadCatalog();
  startMemberWatch();
}

if (root) init();
