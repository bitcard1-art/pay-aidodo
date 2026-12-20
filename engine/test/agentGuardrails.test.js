// AI 에이전트 x402 결제 가드레일 테스트 — 정책 엔진(한도·허용목록·수신주소 고정·긴급 정지)과
// CDP TEE 위임 서명(EIP-3009 TransferWithAuthorization 전용) 정책.
import test from "node:test";
import assert from "node:assert/strict";
import {
  AGENT_GUARD_CODES,
  AGENT_SIGNING_POLICY,
  AGENT_PQC_SCHEMES,
  AGENT_PQC_DESIGN,
  AGENT_CUSTODY_MODEL,
  DEFAULT_AGENT_POLICY,
  looksLikePrivateKey,
  findPrivateKeyMaterial,
  assertNoPrivateKeyMaterial,
  normalizeResourcePath,
  normalizePolicy,
  validatePolicy,
  dateKeys,
  emptyLedger,
  rollLedger,
  recordSpend,
  evaluateAgentPayment,
  evaluateAndRecord,
  simulateSequence,
  buildDelegationAuthorization,
  usdToAtomic,
} from "../src/agentGuardrails.js";

const USDC_BASE_SEPOLIA = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";
const PAY_TO = "0x1111111111111111111111111111111111111111";
const OTHER_PAY_TO = "0x2222222222222222222222222222222222222222";
const AT = "2026-12-20T07:00:00.000Z";
const NONCE = "0x" + "ab".repeat(32);

const audit = (over = {}) => ({
  resource: "/v1/x402/audit",
  amountUsd: 0.1,
  payTo: PAY_TO,
  asset: USDC_BASE_SEPOLIA,
  network: "eip155:84532",
  scheme: "exact",
  pqcApproval: { scheme: "ML-DSA-65", verified: true },
  ...over,
});

const verifyEntity = (over = {}) =>
  audit({ resource: "/v1/x402/verify-entity", amountUsd: 0.05, ...over });

test("agent-guard: 기본 정책은 라이브 카탈로그 두 상품(audit $0.10 · verify-entity $0.05)을 통과시킨다", () => {
  const a = evaluateAgentPayment(DEFAULT_AGENT_POLICY, audit(), emptyLedger(AT), AT);
  const b = evaluateAgentPayment(DEFAULT_AGENT_POLICY, verifyEntity(), emptyLedger(AT), AT);
  assert.equal(a.allowed, true);
  assert.equal(a.code, AGENT_GUARD_CODES.ALLOWED);
  assert.equal(b.allowed, true);
  assert.equal(a.request.amountAtomic, "100000");
  assert.equal(b.request.amountAtomic, "50000");
  assert.equal(a.ledger.spentTodayUsd, 0, "판정은 순수 함수 — 원장을 바꾸지 않는다");
});

test("agent-guard: 원클릭 긴급 정지는 유효한 결제도 즉시 차단하고 서명 요청도 만들지 않는다", () => {
  const policy = { ...DEFAULT_AGENT_POLICY, freeze: true };
  const r = evaluateAgentPayment(policy, audit(), emptyLedger(AT), AT);
  assert.equal(r.allowed, false);
  assert.equal(r.code, AGENT_GUARD_CODES.EMERGENCY_FREEZE);
  assert.equal(r.checks.at(-1).code, AGENT_GUARD_CODES.EMERGENCY_FREEZE);
  assert.equal(r.checks.at(-1).passed, false);
  const del = buildDelegationAuthorization(policy, audit(), { at: AT, nonce: NONCE });
  assert.equal(del.ok, false);
  assert.equal(del.code, AGENT_GUARD_CODES.EMERGENCY_FREEZE);
});

test("agent-guard: 긴급 정지가 형식 오류보다 먼저다 — 잘못된 요청도 정지 중에는 EMERGENCY_FREEZE 로 막는다", () => {
  const r = evaluateAgentPayment({ ...DEFAULT_AGENT_POLICY, freeze: true }, {}, emptyLedger(AT), AT);
  assert.equal(r.code, AGENT_GUARD_CODES.EMERGENCY_FREEZE);
});

test("agent-guard: 건당 최대 결제 상한 — 경계값은 통과, 1마이크로 초과는 차단", () => {
  const p = { ...DEFAULT_AGENT_POLICY, maxPerTxUsd: 2.0, dailyLimitUsd: 10, monthlyLimitUsd: 100 };
  assert.equal(evaluateAgentPayment(p, audit({ amountUsd: 2.0 }), emptyLedger(AT), AT).allowed, true);
  const over = evaluateAgentPayment(p, audit({ amountUsd: 2.000001 }), emptyLedger(AT), AT);
  assert.equal(over.allowed, false);
  assert.equal(over.code, AGENT_GUARD_CODES.MAX_PER_TX_EXCEEDED);
  const def = evaluateAgentPayment(DEFAULT_AGENT_POLICY, audit({ amountUsd: 0.6 }), emptyLedger(AT), AT);
  assert.equal(def.code, AGENT_GUARD_CODES.MAX_PER_TX_EXCEEDED, "기본 $0.50 상한");
});

test("agent-guard: 일일 누적 한도 — 통과한 결제만 원장에 합산하고 초과분은 차단한다", () => {
  const p = { ...DEFAULT_AGENT_POLICY, maxPerTxUsd: 0.5, dailyLimitUsd: 0.25, monthlyLimitUsd: 10 };
  const let1 = { ledger: emptyLedger(AT) };
  let res = evaluateAndRecord(p, audit(), let1.ledger, AT);
  assert.equal(res.result.allowed, true);
  res = evaluateAndRecord(p, audit(), res.ledger, AT);
  assert.equal(res.result.allowed, true);
  assert.equal(res.ledger.spentTodayUsd, 0.2);
  assert.equal(res.ledger.txToday, 2);
  const before = res.ledger;
  res = evaluateAndRecord(p, audit(), res.ledger, AT);
  assert.equal(res.result.allowed, false);
  assert.equal(res.result.code, AGENT_GUARD_CODES.DAILY_LIMIT_EXCEEDED);
  assert.deepEqual(res.ledger, before, "차단된 결제는 원장을 바꾸지 않는다");
  assert.equal(res.result.spend.remainingDailyUsd, 0.05);
});

test("agent-guard: 일일 한도는 날짜(UTC)가 바뀌면 0으로 돌아가고 월간 누적은 유지된다", () => {
  const ledger = { ...emptyLedger(AT), spentTodayUsd: 1.5, spentThisMonthUsd: 4.5, txToday: 3, txMonth: 9 };
  const nextDay = rollLedger(ledger, "2026-12-21T00:00:01.000Z");
  assert.equal(nextDay.spentTodayUsd, 0);
  assert.equal(nextDay.txToday, 0);
  assert.equal(nextDay.spentThisMonthUsd, 4.5);
  assert.equal(nextDay.txMonth, 9);
  const nextMonth = rollLedger(ledger, "2027-01-01T00:00:00.000Z");
  assert.equal(nextMonth.spentTodayUsd, 0);
  assert.equal(nextMonth.spentThisMonthUsd, 0);
  assert.equal(nextMonth.txMonth, 0);
});

test("agent-guard: 월간 누적 한도 — 일일 한도가 남아 있어도 월간을 넘으면 차단한다", () => {
  const p = { ...DEFAULT_AGENT_POLICY, maxPerTxUsd: 0.5, dailyLimitUsd: 5, monthlyLimitUsd: 0.15 };
  let res = evaluateAndRecord(p, audit(), emptyLedger(AT), AT);
  assert.equal(res.result.allowed, true);
  res = evaluateAndRecord(p, audit(), res.ledger, AT);
  assert.equal(res.result.allowed, false);
  assert.equal(res.result.code, AGENT_GUARD_CODES.MONTHLY_LIMIT_EXCEEDED);
  assert.equal(res.ledger.spentThisMonthUsd, 0.1);
});

test("agent-guard: 허용된 상품·가맹점만 — 목록 밖 리소스는 차단하고 전체 URL·쿼리도 경로로 정규화한다", () => {
  const p = { ...DEFAULT_AGENT_POLICY, allowlistedResources: ["/v1/x402/audit"] };
  assert.equal(evaluateAgentPayment(p, verifyEntity(), emptyLedger(AT), AT).code, AGENT_GUARD_CODES.RESOURCE_NOT_ALLOWLISTED);
  const viaUrl = evaluateAgentPayment(p, audit({ resource: "https://api.aidodo.kr/v1/x402/audit?debug=1" }), emptyLedger(AT), AT);
  assert.equal(viaUrl.allowed, true);
  assert.equal(viaUrl.request.path, "/v1/x402/audit");
  assert.equal(normalizeResourcePath("v1/x402/audit"), "/v1/x402/audit");
  assert.equal(evaluateAgentPayment({ ...p, allowlistedResources: [] }, audit(), emptyLedger(AT), AT).code, AGENT_GUARD_CODES.RESOURCE_NOT_ALLOWLISTED);
});

test("agent-guard: 수신 주소 고정(payToPin) — 다르면 차단, 대소문자만 다른 같은 주소는 통과", () => {
  const p = { ...DEFAULT_AGENT_POLICY, payToPin: PAY_TO };
  assert.equal(evaluateAgentPayment(p, audit(), emptyLedger(AT), AT).allowed, true);
  assert.equal(evaluateAgentPayment(p, audit({ payTo: PAY_TO.toUpperCase().replace("0X", "0x") }), emptyLedger(AT), AT).allowed, true);
  const bad = evaluateAgentPayment(p, audit({ payTo: OTHER_PAY_TO }), emptyLedger(AT), AT);
  assert.equal(bad.allowed, false);
  assert.equal(bad.code, AGENT_GUARD_CODES.PAYTO_MISMATCH);
});

test("agent-guard: 자산·네트워크 고정(선택)도 같은 규칙으로 차단한다", () => {
  const p = { ...DEFAULT_AGENT_POLICY, assetPin: USDC_BASE_SEPOLIA, networkPin: "eip155:84532" };
  assert.equal(evaluateAgentPayment(p, audit(), emptyLedger(AT), AT).allowed, true);
  assert.equal(evaluateAgentPayment(p, audit({ asset: OTHER_PAY_TO }), emptyLedger(AT), AT).code, AGENT_GUARD_CODES.ASSET_MISMATCH);
  assert.equal(evaluateAgentPayment(p, audit({ network: "eip155:8453" }), emptyLedger(AT), AT).code, AGENT_GUARD_CODES.NETWORK_MISMATCH);
});

test("agent-guard: 금액·수신 주소 형식 오류는 INVALID_AMOUNT · INVALID_PAYTO 로 차단한다", () => {
  for (const amountUsd of [0, -1, NaN, "abc", null]) {
    const r = evaluateAgentPayment(DEFAULT_AGENT_POLICY, audit({ amountUsd }), emptyLedger(AT), AT);
    assert.equal(r.code, AGENT_GUARD_CODES.INVALID_AMOUNT, `amountUsd=${String(amountUsd)}`);
  }
  const badPayTo = evaluateAgentPayment(DEFAULT_AGENT_POLICY, audit({ payTo: "0x1234" }), emptyLedger(AT), AT);
  assert.equal(badPayTo.code, AGENT_GUARD_CODES.INVALID_PAYTO);
});

test("agent-guard: 개인키 모양(0x+64hex)·시드구문 필드는 정책과 요청에서 거부한다", () => {
  const fakeKey = "0x" + "f".repeat(64);
  assert.equal(looksLikePrivateKey(fakeKey), true);
  assert.equal(looksLikePrivateKey("f".repeat(64)), true);
  assert.equal(looksLikePrivateKey(PAY_TO), false, "40hex 주소는 개인키가 아니다");
  assert.equal(looksLikePrivateKey(USDC_BASE_SEPOLIA), false);
  const r = evaluateAgentPayment({ ...DEFAULT_AGENT_POLICY, payToPin: fakeKey }, audit(), emptyLedger(AT), AT);
  assert.equal(r.allowed, false);
  assert.equal(r.code, AGENT_GUARD_CODES.PRIVATE_KEY_SHAPED_VALUE);
  const hit = findPrivateKeyMaterial({ a: { privateKey: "abc" }, b: { note: fakeKey } });
  assert.equal(hit.length, 2);
  assert.throws(() => assertNoPrivateKeyMaterial({ seedPhrase: "one two three" }), /개인키/);
  const v = validatePolicy({ ...DEFAULT_AGENT_POLICY, payToPin: fakeKey });
  assert.equal(v.ok, false);
  assert.equal(v.errors[0].code, AGENT_GUARD_CODES.PRIVATE_KEY_SHAPED_VALUE);
});

test("agent-guard: 정책 어디에 무엇을 넣어도 서명 정책은 CDP TEE · EIP-3009 전용으로 고정된다", () => {
  const p = normalizePolicy({
    signing: { mode: "local-hot-wallet", keyOnServer: true, keyInBrowser: true, allowedFunction: "approve", maxValiditySeconds: 99999 },
  });
  assert.equal(p.signing.mode, "cdp-tee-delegated");
  assert.equal(p.signing.custodian, AGENT_SIGNING_POLICY.custodian);
  assert.equal(p.signing.allowedFunction, "TransferWithAuthorization");
  assert.equal(p.signing.tokenStandard, "EIP-3009");
  assert.equal(p.signing.keyOnServer, false);
  assert.equal(p.signing.keyInBrowser, false);
  assert.equal(p.signing.maxValiditySeconds, 600, "상한 유효기간은 600초로 클램프");
  const p2 = normalizePolicy({ signing: { maxValiditySeconds: 5 } });
  assert.equal(p2.signing.maxValiditySeconds, 30, "하한 30초");
  assert.equal(AGENT_CUSTODY_MODEL.nonCustodial, true);
  assert.equal(AGENT_CUSTODY_MODEL.vasp, false);
  assert.equal(AGENT_CUSTODY_MODEL.receive.privateKeyRequired, false);
  assert.equal(AGENT_CUSTODY_MODEL.send.privateKeyOnServer, false);
  assert.equal(AGENT_CUSTODY_MODEL.send.privateKeyInBrowser, false);
});

test("agent-guard: 정책 형식 오류(건당 상한 0 · 문자열 · 잘못된 payToPin)는 INVALID_POLICY · INVALID_PAYTO", () => {
  assert.equal(validatePolicy({ maxPerTxUsd: 0 }).ok, false);
  const r = evaluateAgentPayment({ ...DEFAULT_AGENT_POLICY, maxPerTxUsd: "abc" }, audit(), emptyLedger(AT), AT);
  assert.equal(r.code, AGENT_GUARD_CODES.INVALID_POLICY);
  const badPin = evaluateAgentPayment({ ...DEFAULT_AGENT_POLICY, payToPin: "not-an-address" }, audit(), emptyLedger(AT), AT);
  assert.equal(badPin.code, AGENT_GUARD_CODES.INVALID_POLICY);
  const warn = validatePolicy({ maxPerTxUsd: 3, dailyLimitUsd: 1, monthlyLimitUsd: 0.5, allowlistedResources: [] });
  assert.equal(warn.ok, true);
  assert.ok(warn.warnings.some((w) => w.code === "MAX_PER_TX_ABOVE_DAILY"));
  assert.ok(warn.warnings.some((w) => w.code === "DAILY_ABOVE_MONTHLY"));
  assert.ok(warn.warnings.some((w) => w.code === "EMPTY_ALLOWLIST"));
});

test("agent-guard: CDP TEE 위임 서명 — EIP-3009 TransferWithAuthorization 요청을 정확한 금액·주소·유효기간으로 만든다", () => {
  const p = { ...DEFAULT_AGENT_POLICY, payToPin: PAY_TO };
  const del = buildDelegationAuthorization(p, audit(), { at: AT, nonce: NONCE, validitySeconds: 3600 });
  assert.equal(del.ok, true);
  assert.equal(del.type, "EIP-3009 TransferWithAuthorization");
  assert.equal(del.primaryType, "TransferWithAuthorization");
  assert.equal(del.message.to, PAY_TO);
  assert.equal(del.message.value, "100000");
  assert.equal(del.validitySeconds, 300, "정책 상한 300초로 제한");
  assert.equal(Number(del.message.validBefore) - Number(del.message.validAfter), 300);
  assert.equal(del.message.nonce, NONCE);
  assert.equal(del.domain.chainId, 84532);
  assert.equal(del.domain.verifyingContract, USDC_BASE_SEPOLIA);
  assert.equal(del.signing.mode, "cdp-tee-delegated");
  assert.equal(del.signing.allowedFunction, "TransferWithAuthorization");
  assert.equal(del.signing.keyOnServer, false);
  assert.equal(del.signing.keyInBrowser, false);
  assert.equal(del.signing.singleUseNonce, true);
  assert.equal(del.policyDigest.payToPinned, true);
  const auto = buildDelegationAuthorization(p, audit(), { at: AT });
  assert.match(auto.message.nonce, /^0x[0-9a-f]{64}$/, "nonce 자동 생성(1회용 32바이트)");
  assert.equal(Number(auto.message.validBefore) - Number(auto.message.validAfter), 300);
});

test("agent-guard: 위임 서명은 정책 차단·형식 오류일 때 만들어지지 않는다", () => {
  const over = buildDelegationAuthorization({ ...DEFAULT_AGENT_POLICY, maxPerTxUsd: 0.05 }, audit(), { at: AT, nonce: NONCE });
  assert.equal(over.ok, false);
  assert.equal(over.code, AGENT_GUARD_CODES.MAX_PER_TX_EXCEEDED);
  const badNonce = buildDelegationAuthorization(DEFAULT_AGENT_POLICY, audit(), { at: AT, nonce: "0x123" });
  assert.equal(badNonce.ok, false);
  assert.equal(badNonce.code, AGENT_GUARD_CODES.INVALID_NONCE);
  const pin = buildDelegationAuthorization({ ...DEFAULT_AGENT_POLICY, payToPin: OTHER_PAY_TO }, audit(), { at: AT, nonce: NONCE });
  assert.equal(pin.ok, false);
  assert.equal(pin.code, AGENT_GUARD_CODES.PAYTO_MISMATCH);
});

test("agent-guard: 연속 결제 시뮬레이션 — 한도까지 통과하고 그다음부터 막히며, 긴급 정지 이후는 전부 막힌다", () => {
  const p = { ...DEFAULT_AGENT_POLICY, maxPerTxUsd: 0.5, dailyLimitUsd: 0.3, monthlyLimitUsd: 5 };
  const seq = simulateSequence(p, [audit(), audit(), audit(), audit(), { freeze: true }, audit()], emptyLedger(AT), AT);
  assert.deepEqual(
    seq.results.map((r) => r.code),
    [
      AGENT_GUARD_CODES.ALLOWED,
      AGENT_GUARD_CODES.ALLOWED,
      AGENT_GUARD_CODES.ALLOWED,
      AGENT_GUARD_CODES.DAILY_LIMIT_EXCEEDED,
      AGENT_GUARD_CODES.EMERGENCY_FREEZE,
      AGENT_GUARD_CODES.EMERGENCY_FREEZE,
    ]
  );
  assert.equal(seq.ledger.spentTodayUsd, 0.3);
  assert.equal(seq.ledger.txToday, 3);
});

test("agent-guard: 원장 합산·날짜 키·금액 원자 단위 변환", () => {
  const l0 = emptyLedger(AT);
  assert.deepEqual(dateKeys(AT), { dayKey: "2026-12-20", monthKey: "2026-12" });
  const l1 = recordSpend(l0, 0.1, AT);
  const l2 = recordSpend(l1, 0.2, AT);
  assert.equal(l2.spentTodayUsd, 0.3, "부동소수 오차 없이 6자리로 합산");
  assert.equal(l2.spentThisMonthUsd, 0.3);
  assert.equal(l2.txToday, 2);
  assert.equal(recordSpend(l2, 0, AT).txToday, 2, "0원은 합산하지 않는다");
  assert.equal(usdToAtomic(0.1), "100000");
  assert.equal(usdToAtomic(0.05), "50000");
  assert.equal(usdToAtomic(0.000001), "1");
  assert.equal(usdToAtomic(-1), "0");
});

test("agent-guard(PQC): 2차 승인 레이어 — 양자내성 서명(ML-DSA / FALCON) 검증이 없으면 서명하지 않는다", () => {
  const missing = evaluateAgentPayment(DEFAULT_AGENT_POLICY, audit({ pqcApproval: undefined }), emptyLedger(AT), AT);
  assert.equal(missing.allowed, false);
  assert.equal(missing.code, AGENT_GUARD_CODES.PQC_APPROVAL_REQUIRED);
  assert.equal(missing.approval.pqcRequired, true);
  const unverified = evaluateAgentPayment(DEFAULT_AGENT_POLICY, audit({ pqcApproval: { scheme: "ML-DSA-65", verified: false } }), emptyLedger(AT), AT);
  assert.equal(unverified.code, AGENT_GUARD_CODES.PQC_APPROVAL_REQUIRED);
  const weak = evaluateAgentPayment(DEFAULT_AGENT_POLICY, audit({ pqcApproval: { scheme: "ECDSA", verified: true } }), emptyLedger(AT), AT);
  assert.equal(weak.code, AGENT_GUARD_CODES.PQC_APPROVAL_REQUIRED, "ECDSA 단일 서명은 PQC 2차 승인을 대신하지 못한다");
  for (const scheme of AGENT_PQC_SCHEMES) {
    const ok = evaluateAgentPayment(DEFAULT_AGENT_POLICY, audit({ pqcApproval: { scheme, verified: true } }), emptyLedger(AT), AT);
    assert.equal(ok.allowed, true, `${scheme} 승인은 통과해야 한다`);
    assert.equal(ok.approval.pqcScheme, scheme);
    assert.equal(ok.approval.smartWallet, "ERC-4337");
  }
  const falcon = evaluateAgentPayment(DEFAULT_AGENT_POLICY, audit({ pqcApproval: { scheme: "falcon-512", verified: true } }), emptyLedger(AT), AT);
  assert.equal(falcon.allowed, true, "대소문자 무관하게 허용 알고리즘을 인식한다");
  const off = evaluateAgentPayment({ ...DEFAULT_AGENT_POLICY, pqc: { required: false } }, audit({ pqcApproval: undefined }), emptyLedger(AT), AT);
  assert.equal(off.allowed, true, "정책에서 PQC 2차 승인을 끄면 면제된다");
  const del = buildDelegationAuthorization(DEFAULT_AGENT_POLICY, audit({ pqcApproval: undefined }), { at: AT, nonce: NONCE });
  assert.equal(del.ok, false);
  assert.equal(del.code, AGENT_GUARD_CODES.PQC_APPROVAL_REQUIRED);
});

test("agent-guard(PQC): 정책은 수신 전용·지출 분리·로테이션·Safe 2-of-3을 강제하고 3중 방어 설계를 노출한다", () => {
  const p = normalizePolicy({
    receive: { receiveOnly: false, separateSpendAddress: false, publicKeyNeverExposed: false, rotationDays: 9999 },
    pqc: { primaryScheme: "bogus", fallbackScheme: "FALCON-1024", smartWallet: "plain-eoa" },
    multisig: { provider: "none", threshold: "1-of-1", enabled: false },
  });
  assert.equal(p.receive.receiveOnly, true);
  assert.equal(p.receive.separateSpendAddress, true);
  assert.equal(p.receive.publicKeyNeverExposed, true);
  assert.equal(p.receive.envVar, "X402_PAY_TO");
  assert.equal(p.receive.rotationDays, 90, "로테이션 주기는 7~90일로 클램프");
  assert.equal(p.pqc.primaryScheme, "ML-DSA-65", "허용되지 않은 알고리즘은 기본 ML-DSA-65로 고정");
  assert.equal(p.pqc.fallbackScheme, "FALCON-1024");
  assert.equal(p.pqc.smartWallet, "ERC-4337");
  assert.deepEqual(p.multisig, { provider: "Safe", threshold: "2-of-3", enabled: true });
  assert.equal(normalizePolicy({ receive: { rotationDays: 1 } }).receive.rotationDays, 7);
  assert.equal(AGENT_PQC_DESIGN.quantumResistance, true);
  assert.equal(AGENT_PQC_DESIGN.layers.length, 3);
  assert.deepEqual(AGENT_PQC_DESIGN.layers.map((l) => l.id), ["receive-only-rotation", "pqc-second-approval", "damage-cap"]);
  assert.equal(AGENT_PQC_DESIGN.receiveOnly.envVar, "X402_PAY_TO");
  assert.ok(AGENT_PQC_DESIGN.layers[1].title.includes("ML-DSA") && AGENT_PQC_DESIGN.layers[1].title.includes("FALCON"));
  assert.ok(AGENT_PQC_DESIGN.layers[2].title.includes("Safe 2-of-3"));
  assert.equal(AGENT_CUSTODY_MODEL.custodialWallet, false);
  assert.equal(AGENT_CUSTODY_MODEL.privateKeyInDb, false);
  assert.equal(AGENT_CUSTODY_MODEL.quantumResistance, true);
  assert.equal(AGENT_CUSTODY_MODEL.pqcLayers, 3);
});

test("agent-guard(PQC): 위임 서명 요청에 PQC 2차 승인·ERC-4337·Safe 2-of-3·수신 전용 로테이션 정보가 실린다", () => {
  const del = buildDelegationAuthorization(DEFAULT_AGENT_POLICY, audit(), { at: AT, nonce: NONCE });
  assert.equal(del.ok, true);
  assert.equal(del.pqc.required, true);
  assert.equal(del.pqc.secondApproval.scheme, "ML-DSA-65");
  assert.equal(del.pqc.secondApproval.verified, true);
  assert.equal(del.pqc.secondApproval.fallbackScheme, "FALCON-512");
  assert.equal(del.pqc.smartWallet, "ERC-4337");
  assert.equal(del.pqc.multisig, "Safe 2-of-3");
  assert.equal(del.receive.receiveOnly, true);
  assert.equal(del.receive.separateSpendAddress, true);
  assert.equal(del.receive.publicKeyNeverExposed, true);
  assert.equal(del.receive.envVar, "X402_PAY_TO");
  assert.equal(del.receive.rotationDays, 30);
  assert.equal(del.policyDigest.pqcRequired, true);
  assert.equal(del.signing.keyOnServer, false);
  assert.equal(del.signing.keyInBrowser, false);
});
