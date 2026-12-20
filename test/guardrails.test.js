// pay.aidodo.kr 에이전트 결제 가드레일 콘솔 정적·모듈 회귀 테스트 (2026-12-20)
//  ① 에이전트 결제 가드레일 콘솔 섹션과 필수 컨트롤(건당 상한·일일/월간 한도·허용 상품·수신 주소 고정·긴급 정지)
//  ② 라이브 x402 카탈로그(api.aidodo.kr/v1/x402/catalog) 연동 + 정책 시뮬레이터
//  ③ 개인키 입력 필드 없음 · 개인키 모양 값 거부 · CDP TEE 위임 서명(EIP-3009 TransferWithAuthorization) 정책
//  ④ KO/EN 사전이 새 data-i18n 키를 모두 덮는다
//  ⑤ 브라우저 재수출(assets/agent-policy.js)이 엔진 정책 엔진과 같은 코드를 쓴다
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(ROOT, "index.html"), "utf8");
const en = readFileSync(join(ROOT, "assets", "pay-en.js"), "utf8");
const css = readFileSync(join(ROOT, "assets", "pay.css"), "utf8");
const grjs = readFileSync(join(ROOT, "assets", "guardrails.js"), "utf8");
const policyReexport = readFileSync(join(ROOT, "assets", "agent-policy.js"), "utf8");
const engineFile = readFileSync(join(ROOT, "engine", "src", "agentGuardrails.js"), "utf8");

const section = (id) => {
  const start = html.indexOf(`id="${id}"`);
  assert.ok(start > -1, `#${id} 섹션이 있어야 한다`);
  const open = html.lastIndexOf("<section", start);
  const close = html.indexOf("</section>", start);
  return html.slice(open, close);
};

const G = section("guardrails");

test("guardrails: 에이전트 결제 가드레일 콘솔 섹션과 필수 컨트롤이 있다", () => {
  assert.match(G, /class="sec[^"]*"/);
  assert.match(G, /에이전트|가드레일/);
  for (const id of [
    "grFreeze",
    "grMaxPerTx",
    "grDaily",
    "grMonthly",
    "grAllow",
    "grPayToPin",
    "grCatList",
    "grSimProduct",
    "grSimBtn",
    "grSim5Btn",
    "grResetLedger",
    "grResult",
    "grPolicyJson",
    "grDelWrap",
  ]) {
    assert.ok(G.includes(`id="${id}"`), `컨트롤 #${id} 가 있어야 한다`);
  }
  // 원클릭 긴급 정지 토글
  assert.match(G, /id="grFreeze"[^>]*role="switch"[^>]*aria-checked="false"/);
  assert.match(G, /긴급 정지/);
  // 한도·허용목록·수신주소 고정
  assert.match(G, /id="grMaxPerTx"/);
  assert.match(G, /id="grDaily"/);
  assert.match(G, /id="grMonthly"/);
  assert.match(G, /allowlistedResources/);
  assert.match(G, /payToPin/);
  // 빠른 선택 $0.50 / $2.00
  assert.match(G, /data-gr-max="0\.50"/);
  assert.match(G, /data-gr-max="2\.00"/);
});

test("guardrails: 라이브 x402 카탈로그 연동과 정책 시뮬레이터가 있다", () => {
  assert.ok(grjs.includes("https://api.aidodo.kr/v1/x402/catalog"), "라이브 카탈로그 URL");
  assert.match(grjs, /fetch\(CATALOG_URL/);
  assert.match(grjs, /evaluateAndRecord/);
  assert.match(grjs, /buildDelegationAuthorization/);
  assert.match(grjs, /agent-policy\.js/);
  assert.match(G, /라이브 x402 카탈로그/);
  assert.match(G, /정책 시뮬레이터/);
  // 모든 상품·가격·모드(mock/facilitator) 표시에 쓰는 필드
  assert.match(grjs, /pay\.mode/);
  assert.match(grjs, /usd_display/);
  assert.match(grjs, /pay_to_configured/);
  assert.match(grjs, /settle_before_serve/);
  // 카탈로그를 못 불러와도 기본 상품으로 시뮬레이션한다
  assert.match(grjs, /FALLBACK_PRODUCTS/);
});

test("guardrails: 개인키 제로 — 개인키 입력 필드가 없고 참조 구현·비수탁 고지를 유지한다", () => {
  assert.doesNotMatch(G, /type="password"/, "개인키·비밀번호 입력 필드는 두지 않는다");
  assert.doesNotMatch(G, /<input[^>]+private/i, "개인키 입력 필드 없음");
  assert.match(G, /메타마스크/);
  assert.match(G, /CDP Server Wallet v2/);
  assert.match(G, /EIP-3009/);
  assert.match(G, /TransferWithAuthorization/);
  assert.match(G, /realmroot\/wallet/);
  assert.match(G, /KR_DIRECT_CRYPTO_BLOCKED/);
  assert.match(G, /x402_test_points/);
  assert.doesNotMatch(G, /Stripe|홍콩 법인\(설립 예정\)/);
  assert.match(G, /참조 구현/);
  assert.match(G, /비수탁|보관하지 않/);
  assert.match(G, /VASP/);
  // styles + module wiring
  assert.match(html, /<script type="module" src="assets\/guardrails\.js\?v=/);
  assert.match(html, /href="#guardrails" data-rail-spy/);
  assert.match(css, /\.gr-console\{display:grid/);
  assert.match(css, /\.gr-freeze\[aria-checked="true"\]/);
});

test("guardrails: 브라우저 재수출은 엔진의 단일 기준을 그대로 쓴다", () => {
  assert.match(policyReexport, /export \* from "\.\.\/engine\/src\/agentGuardrails\.js"/);
  // 서버·브라우저 어디에도 개인키를 저장·서명하는 코드가 없다
  assert.doesNotMatch(engineFile, /privateKey\s*[:=]\s*["']0x/i);
  assert.doesNotMatch(grjs, /localStorage\.setItem\([^)]*private/i);
  // 서명 정책은 CDP TEE 위임 · EIP-3009 전용으로 고정
  assert.match(engineFile, /mode: "cdp-tee-delegated"/);
  assert.match(engineFile, /custodian: "Coinbase CDP Server Wallet v2 \(TEE\)"/);
  assert.match(engineFile, /allowedFunction: "TransferWithAuthorization"/);
  assert.match(engineFile, /keyOnServer: false/);
  assert.match(engineFile, /keyInBrowser: false/);
});

test("guardrails: EN 사전이 가드레일 섹션의 모든 data-i18n 키를 덮는다", () => {
  const keys = new Set();
  for (const m of G.matchAll(/data-i18n="([^"]+)"/g)) keys.add(m[1]);
  for (const m of G.matchAll(/data-i18n-ph="([^"]+)"/g)) keys.add(m[1]);
  assert.ok(keys.size >= 40, `가드레일 i18n 키가 충분해야 한다 (${keys.size})`);
  for (const key of keys) {
    assert.match(en, new RegExp(`\\b${key}:`), `EN 키 ${key} 가 필요하다`);
  }
  assert.match(en, /navGuard:/);
  assert.match(en, /Emergency freeze/);
  assert.match(en, /no private key/i);
});

test("guardrails: 브라우저 정책 모듈(assets/agent-policy.js)이 카탈로그 모양 상품으로 그대로 동작한다", async () => {
  const mod = await import("../assets/agent-policy.js");
  const catalogShaped = {
    products: [
      { id: "audit", method: "POST", path: "/v1/x402/audit", price: { usd: 0.1, atomic: "100000" }, payTo: "0x0000000000000000000000000000000000000000", asset: "0x036CbD53842c5426634e7929541eC2318f3dCF7e", network: "eip155:84532" },
      { id: "verify-entity", method: "GET", path: "/v1/x402/verify-entity", price: { usd: 0.05, atomic: "50000" }, payTo: "0x0000000000000000000000000000000000000000", asset: "0x036CbD53842c5426634e7929541eC2318f3dCF7e", network: "eip155:84532" },
    ],
  };
  const now = "2026-12-20T07:00:00.000Z";
  let ledger = mod.emptyLedger(now);
  const p = mod.normalizePolicy({});
  for (const prod of catalogShaped.products) {
    const out = mod.evaluateAndRecord(
      p,
      { resource: prod.path, amountUsd: prod.price.usd, payTo: prod.payTo, asset: prod.asset, network: prod.network, scheme: "exact", pqcApproval: { scheme: "ML-DSA-65", verified: true } },
      ledger,
      now
    );
    assert.equal(out.result.allowed, true, `${prod.id} 는 기본 정책을 통과해야 한다`);
    ledger = out.ledger;
  }
  assert.equal(ledger.spentTodayUsd, 0.15);
  const frozen = mod.evaluateAndRecord(
    mod.normalizePolicy({ freeze: true }),
    { resource: "/v1/x402/audit", amountUsd: 0.1, payTo: "0x0000000000000000000000000000000000000000", pqcApproval: { scheme: "ML-DSA-65", verified: true } },
    ledger,
    now
  );
  assert.equal(frozen.result.code, mod.AGENT_GUARD_CODES.EMERGENCY_FREEZE);
  assert.equal(frozen.ledger.spentTodayUsd, 0.15, "차단된 결제는 누적 지출을 바꾸지 않는다");
  const noPqc = mod.evaluateAndRecord(
    p,
    { resource: "/v1/x402/audit", amountUsd: 0.1, payTo: "0x0000000000000000000000000000000000000000", asset: "0x036CbD53842c5426634e7929541eC2318f3dCF7e", network: "eip155:84532" },
    ledger,
    now
  );
  assert.equal(noPqc.result.code, mod.AGENT_GUARD_CODES.PQC_APPROVAL_REQUIRED, "PQC 2차 승인이 없으면 차단");
  const del = mod.buildDelegationAuthorization(p, { resource: "/v1/x402/audit", amountUsd: 0.1, payTo: "0x0000000000000000000000000000000000000000", asset: "0x036CbD53842c5426634e7929541eC2318f3dCF7e", network: "eip155:84532", pqcApproval: { scheme: "ML-DSA-65", verified: true } }, { at: now });
  assert.equal(del.ok, true);
  assert.equal(del.type, "EIP-3009 TransferWithAuthorization");
  assert.equal(del.message.value, "100000");
  assert.equal(del.pqc.secondApproval.scheme, "ML-DSA-65");
  assert.equal(del.pqc.smartWallet, "ERC-4337");
  assert.equal(del.pqc.multisig, "Safe 2-of-3");
  assert.equal(del.receive.receiveOnly, true);
  assert.equal(del.receive.rotationDays, 30);
});

test("guardrails(PQC): 양자 컴퓨터 대응 3중 방어와 비수탁 원칙이 UI·엔진에 반영되어 있다", () => {
  // UI 카피 — 비수탁 원칙(수탁 지갑 아님 · 정책 통제 + 서명 분리)
  assert.match(G, /수탁 지갑이 아니라|수탁 지갑을 만들지 않|정책 통제/);
  // 3중 방어 1) Receive-Only Rotation — 수신/지출 주소 분리 · 공개키 미노출 · X402_PAY_TO
  assert.match(G, /Receive-Only Rotation/);
  assert.match(G, /X402_PAY_TO/);
  assert.match(G, /공개키/);
  assert.match(G, /분리/);
  assert.match(G, /로테이션/);
  // 3중 방어 2) PQC 2차 승인 레이어 (NIST ML-DSA / FALCON) + ERC-4337 스마트 지갑
  assert.match(G, /ML-DSA/);
  assert.match(G, /FALCON/);
  assert.match(G, /ERC-4337/);
  assert.match(G, /NIST/);
  // 3중 방어 3) 상한 + 원클릭 긴급 정지 + Safe 2-of-3 멀티시그
  assert.match(G, /Safe 2-of-3/);
  assert.match(G, /긴급 정지/);
  // 정책 옵션·시뮬레이터 컨트롤
  assert.match(G, /id="grPqcReq"/);
  assert.match(G, /id="grPqcApproval"/);
  assert.match(G, /id="grRotationDays"/);
  // 엔진 3중 방어 상수
  assert.match(engineFile, /AGENT_PQC_DESIGN/);
  assert.match(engineFile, /AGENT_PQC_SCHEMES = Object\.freeze\(\["ML-DSA-65", "ML-DSA-87", "FALCON-512", "FALCON-1024"\]\)/);
  assert.match(engineFile, /id: "receive-only-rotation"/);
  assert.match(engineFile, /id: "pqc-second-approval"/);
  assert.match(engineFile, /id: "damage-cap"/);
  assert.match(engineFile, /PQC_APPROVAL_REQUIRED/);
  assert.match(engineFile, /custodialWallet: false/);
  assert.match(engineFile, /privateKeyInDb: false/);
  assert.match(engineFile, /envVar: "X402_PAY_TO"/);
  assert.match(engineFile, /smartWallet: "ERC-4337"/);
  assert.match(engineFile, /{ provider: "Safe", threshold: "2-of-3", enabled: true }/);
});

test("guardrails(통합회원): 상단 Google 로그인 위젯과 #guardrails 회원 프로필·권한 표시가 api.aidodo.kr 세션에 연결된다", () => {
  // 상단 계정 위젯(AIDODO 통합회원 SSO) — Google OAuth는 cloud.aidodo.kr/account/ 에서 한다
  assert.match(html, /id="aidodoAccount"[^>]*data-aidodo-account[^>]*data-site="pay"/);
  assert.match(html, /https:\/\/cloud\.aidodo\.kr\/assets\/account-widget\.js/);
  // #guardrails 회원 스트립
  for (const id of ["grMember", "grMemberAv", "grMemberName", "grMemberSub", "grMemberRoles", "grMemberLogin"]) {
    assert.ok(G.includes(`id="${id}"`), `#${id} 회원 스트립 요소`);
  }
  assert.match(G, /Google\s*로그인|Google로 로그인/);
  assert.match(G, /AIDODO 통합회원/);
  assert.match(G, /카드 · 선불 크레딧/);
  assert.match(G, /AI 한도 · 원클릭 긴급정지/);
  // 비로그인 상태에서도 시뮬레이터는 그대로 동작하고, 로그인하면 회원 프로필·권한을 보여 준다
  assert.match(G, /로그인하지 않아도/);
  assert.match(grjs, /비로그인 상태에서도/);
  assert.match(grjs, /https:\/\/api\.aidodo\.kr\/v1\/account\/session\?probe=1/);
  assert.match(grjs, /window\.aidodoAccount|aidodoAccount/);
  assert.match(grjs, /aidodo:account/);
  assert.match(grjs, /grMemberRoles/);
  assert.match(grjs, /roleLabel/);
  assert.match(grjs, /isAdmin/);
  assert.match(grjs, /activeRole/);
  // 원칙 유지 — 메타마스크 연결 버튼·개인키/시드 입력창 없음
  assert.doesNotMatch(grjs, /metamask\s*connect|connectMetamask|eth_requestAccounts/i);
  assert.doesNotMatch(G, /type="password"|<input[^>]+(private|mnemonic|seed)/i);
  assert.match(grjs, /evaluateAndRecord/);
});

test("guardrails(분리): ① 수금 금고(Treasury) 카드와 ② 13개 도메인 지출 버킷 목록이 있다", () => {
  // UI — 수금 금고 카드
  for (const id of ["grSplit", "grTreasury", "grTreasuryBadge", "grTreasuryTry", "grTreasuryResult", "grBuckets", "grBucketsSummary", "grBudgetJson", "grSimPlatform"]) {
    assert.ok(G.includes(`id="${id}"`), `#${id} 분리 뷰 요소`);
  }
  assert.match(G, /수금 금고/);
  assert.match(G, /Safe 2-of-3/);
  assert.match(G, /입금 전용/);
  assert.match(G, /에이전트 출금 요청 차단/);
  assert.match(G, /정책 엔진상 에이전트의 임의 출금 요청을 차단하도록 설계돼 있습니다/);
  assert.match(G, /0원|\$0/);
  assert.match(G, /PQC/);
  assert.match(G, /13개 도메인/);
  assert.match(G, /도메인별 개별 한도/);
  assert.match(G, /나머지 12개/);
  // 브라우저 모듈이 엔진의 분리 모델·함수를 그대로 쓴다
  for (const sym of ["AIDODO_PLATFORMS", "emptyPlatformBudgets", "normalizePlatformBudgets", "evaluatePlatformSpend", "evaluateAndRecordPlatform", "freezePlatform", "resetPlatformSpending", "summarizePlatformBudgets", "evaluateTreasuryAction", "normalizeTreasury", "TREASURY_MODEL"]) {
    assert.ok(grjs.includes(sym), `guardrails.js 가 ${sym} 를 써야 한다`);
  }
  // 엔진 — 13개 도메인 키 · platformBudgets · treasury
  for (const key of ["aidodo", "axc", "cloud", "bpo", "b2b", "pro", "showcase", "kamf", "pay", "geo", "trade", "job", "cs"]) {
    assert.match(engineFile, new RegExp(`key: "${key}"`), `플랫폼 키 ${key}`);
  }
  assert.match(engineFile, /export const AIDODO_PLATFORMS/);
  assert.match(engineFile, /export const DEFAULT_PLATFORM_BUDGETS/);
  assert.match(engineFile, /export const TREASURY_MODEL/);
  assert.match(engineFile, /export function emptyPlatformBudgets/);
  assert.match(engineFile, /export function normalizePlatformBudgets/);
  assert.match(engineFile, /export function evaluatePlatformSpend/);
  assert.match(engineFile, /export function evaluateAndRecordPlatform/);
  assert.match(engineFile, /export function freezePlatform/);
  assert.match(engineFile, /export function summarizePlatformBudgets/);
  assert.match(engineFile, /export function evaluateTreasuryAction/);
  assert.match(engineFile, /platformBudgets/);
  assert.match(engineFile, /treasury/);
  assert.match(engineFile, /depositOnly: true/);
  assert.match(engineFile, /agentWithdrawAllowed: false/);
  assert.match(engineFile, /agentWithdrawLimitUsd: 0/);
  assert.match(engineFile, /pqcRotation: true/);
  // EN 사전도 새 분리 뷰 문구를 덮는다
  for (const k of ["grSplitTitle", "grTrTitle", "grBucketsTitle", "grBucketsNote", "grSimPlatformL", "grBudgetJsonSum", "grScope8"]) {
    assert.match(en, new RegExp(`\\b${k}:`), `EN 키 ${k}`);
  }
});

test("guardrails(송금): 글로벌 급여·송금 파트너 레일 섹션과 비수탁 파라미터가 KO/EN으로 있다", () => {
  const R = section("remittance");
  assert.match(html, /<a class="rail-a" href="#remittance" data-rail-spy>/);
  assert.match(R, /id="rmPartnerRail"[^>]*>licensed_remittance_partner</);
  assert.match(R, /id="rmCustody"[^>]*>false</);
  assert.match(R, /법인 설립 후 파트너 제휴 대기/);
  // 권장안 — 메인 SentBe(SENDA·Kala·174개국) · 보완 Hanpass(BIDV·100+·3분·캐시픽업) · GME Remit(SPS·VAS)
  assert.match(R, /SentBe/);
  assert.match(R, /SENDA/);
  assert.match(R, /Kala/);
  assert.match(R, /174개국/);
  assert.match(R, /Hanpass/);
  assert.match(R, /BIDV/);
  assert.match(R, /100\+/);
  assert.match(R, /캐시픽업/);
  assert.match(R, /GME Remit/);
  assert.match(R, /SPS/);
  assert.match(R, /VAS/);
  assert.match(R, /비수탁/);
  assert.match(R, /보관하지/);
  assert.match(R, /라이선스/);
  // EN 사전이 이 섹션의 모든 data-i18n 키를 덮는다
  for (const m of R.matchAll(/data-i18n="([^"]+)"/g)) {
    assert.match(en, new RegExp(`\\b${m[1]}:`), `EN 키 ${m[1]} 가 필요하다`);
  }
  // 엔진 메타
  assert.match(engineFile, /export const REMITTANCE_PARTNER_RAIL/);
  assert.match(engineFile, /partnerRail: "licensed_remittance_partner"/);
  assert.match(engineFile, /custody: false/);
  assert.match(engineFile, /status: "법인 설립 후 파트너 제휴 대기"/);
  assert.match(engineFile, /SENDA B2B API/);
  assert.match(engineFile, /Kala/);
  assert.match(engineFile, /"SPS", "VAS B2B API"/);
});
