// pay.aidodo.kr 중앙 입출금·플랫폼 연결 허브 정적·모듈 회귀 테스트 (2026-12-20)
//  ① #payhub 섹션 — 입출금 레일 3축 로드맵(입금 · 출금·정산 · 비수탁·개인키 0)
//  ② Pro 초당 0.1원 테스트 포인트 연동 카드 — config · health · wallet 라이브 읽기 + #amMeter 연결
//  ③ KAMF 외국인 근로자 송금 복지 연동 카드 — pay-welfare/health 라이브 읽기 + kamf my/ · #remittance 연결
//  ④ 읽기 전용(GET) · 개인키/비밀번호 입력 없음 · KO/EN 사전이 새 data-i18n 키를 모두 덮는다
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(ROOT, "index.html"), "utf8");
const en = readFileSync(join(ROOT, "assets", "pay-en.js"), "utf8");
const css = readFileSync(join(ROOT, "assets", "pay.css"), "utf8");
const js = readFileSync(join(ROOT, "assets", "payhub.js"), "utf8");

const section = (id) => {
  const start = html.indexOf(`id="${id}"`);
  assert.ok(start > -1, `#${id} 섹션이 있어야 한다`);
  const open = html.lastIndexOf("<section", start);
  const close = html.indexOf("</section>", start);
  return html.slice(open, close);
};

const H = section("payhub");

test("payhub: 중앙 입출금 허브 섹션과 입출금 레일 3축 로드맵이 있다", () => {
  assert.match(H, /class="sec"/);
  assert.match(H, /PAY HUB/);
  for (const id of [
    "payhub",
    "hubTitle",
    "hubPro",
    "hubKamf",
    "hubProBadge",
    "hubProRate",
    "hubProRail",
    "hubProGrant",
    "hubProStatus",
    "hubProWalletBox",
    "hubProWalletBal",
    "hubProWalletId",
    "hubProWalletText",
    "hubProLedger",
    "hubWalletForm",
    "hubWalletInput",
    "hubWalletMsg",
    "hubProMeta",
    "hubProRetry",
    "hubKamfBadge",
    "hubKamfKinds",
    "hubKamfEntities",
    "hubKamfScales",
    "hubKamfStorage",
    "hubKamfStatus",
    "hubKamfNote",
    "hubKamfMeta",
    "hubKamfRetry",
  ]) {
    assert.ok(H.includes(`id="${id}"`), `#${id} 요소가 있어야 한다`);
  }
  // ① 입금 — 국내 PG 충전(법인 후) + 해외 x402(시범)
  assert.match(H, /국내 PG 충전/);
  assert.match(H, /해외 x402/);
  assert.match(H, /x402_test_points/);
  assert.match(H, /KR_DIRECT_CRYPTO_BLOCKED/);
  // ② 출금·정산 — 국내 PG 지급대행 + 센트비·한패스·GME 송금
  assert.match(H, /국내 PG 지급대행/);
  assert.match(H, /외국인·해외 송금/);
  assert.match(H, /센트비\(SentBe\)/);
  assert.match(H, /한패스\(Hanpass\)/);
  assert.match(H, /GME Remit/);
  // ③ 비수탁·개인키 0 원칙
  assert.match(H, /비수탁/);
  assert.match(H, /개인키 0/);
  assert.match(H, /custody: false/);
  assert.match(H, /Safe 2-of-3/);
  // 경계 표기 — 법인 후·시범·계약 완료 파트너 0곳
  assert.match(H, /법인 후/);
  assert.match(H, /시범/);
  assert.match(H, /계약 완료 파트너는 아직 0곳/);
});

test("payhub: Pro·KAMF 연동 카드가 라이브 API 와 바로가기로 연결된다", () => {
  // Pro 카드
  assert.match(H, /Pro · 초당 0\.1원 테스트 포인트/);
  assert.match(H, /href="https:\/\/pro\.aidodo\.kr\/#amMeter"/);
  assert.match(H, /data-i18n="hubProCta"/);
  // KAMF 카드
  assert.match(H, /KAMF · 외국인 근로자 송금 복지/);
  assert.match(H, /href="https:\/\/kamf\.aidodo\.kr\/my\/"/);
  assert.match(H, /href="#remittance"/);
  assert.match(H, /kamf\.aidodo\.kr\/my\//);
  // 좌측 ☰ 서랍 · 푸터 · 모듈/스타일 연결
  assert.match(html, /<a class="rail-a" href="#payhub" data-rail-spy>/);
  assert.match(html, /<a href="#payhub" data-i18n="navHub">/);
  assert.match(html, /<script type="module" src="assets\/payhub\.js\?v=20261220hub"><\/script>/);
  assert.match(html, /assets\/pay\.css\?v=2026/);
  assert.match(css, /\.hub-axis\{/);
  assert.match(css, /\.hub-card\{/);
  assert.match(css, /\.hub-links\{/);
});

test("payhub: api.aidodo.kr 의 Pro·KAMF 라이브 응답을 읽기 전용(GET)으로 쓴다", () => {
  assert.match(js, /https:\/\/api\.aidodo\.kr\/v1\/pro\/amateur-meter/);
  assert.match(js, /PRO_API \+ "\/config\?lang="/);
  assert.match(js, /PRO_API \+ "\/health"/);
  assert.match(js, /PRO_API \+ "\/wallet\/"/);
  assert.match(js, /https:\/\/api\.aidodo\.kr\/v1\/kamf\/pay-welfare\/health/);
  assert.match(js, /fetchJson\(/);
  assert.match(js, /fetch\(url,/);
  // 응답 계약 필드
  for (const field of [
    "rateKrwPerSec",
    "rateKrwPerMin",
    "rateKrwPerHour",
    "settlementRail",
    "initialGrant",
    "maxBalance",
    "apiVersion",
    "rateLimitPerHour",
    "cs_consultations",
    "kinds",
    "entities",
    "scales",
    "nationalities",
    "balanceText",
    "ledger",
  ]) {
    assert.ok(js.includes(field), `응답 필드 ${field} 를 읽어야 한다`);
  }
  // 지갑 ID — 주소(?walletId=) · 해시 쿼리 · localStorage(Pro 키 포함)에서 읽는다
  assert.match(js, /aidodo\.pro\.meter\.wallet\.v1/);
  assert.match(js, /"walletId"/);
  assert.match(js, /new URLSearchParams\(location\.search/);
  assert.match(js, /wallet_not_found/);
  assert.match(js, /status === 404/);
  // 데모/안내 상태 — 지갑 ID 가 없을 때
  assert.match(js, /walletDemoBody/);
  // 읽기 전용: POST/PUT/DELETE 없음 · 개인키·비밀번호 입력 없음
  assert.doesNotMatch(js, /method:\s*["'](POST|PUT|PATCH|DELETE)["']/i);
  assert.doesNotMatch(H, /type="password"/);
  assert.doesNotMatch(js, /privateKey|seedPhrase|mnemonic/i);
  // 지갑 ID 형식은 서버와 같은 규칙(영문·숫자·-·_ 6~64자)
  assert.match(js, /\^\[A-Za-z0-9_-\]\{6,64\}\$/);
  assert.match(H, /id="hubWalletInput"[^>]*maxlength="64"/);
});

test("payhub: EN 사전이 섹션의 모든 data-i18n 키를 덮는다", () => {
  const keys = new Set();
  for (const m of H.matchAll(/data-i18n="([^"]+)"/g)) keys.add(m[1]);
  for (const m of H.matchAll(/data-i18n-ph="([^"]+)"/g)) keys.add(m[1]);
  assert.ok(keys.size >= 45, `허브 i18n 키가 충분해야 한다 (${keys.size})`);
  for (const key of keys) {
    assert.match(en, new RegExp(`\\b${key}:`), `EN 키 ${key} 가 필요하다`);
  }
  assert.match(en, /navHub:/);
  assert.match(en, /PLATFORM LINK · PRO/);
  assert.match(en, /PLATFORM LINK · KAMF/);
  assert.match(en, /After incorporation/);
  // 동적 문자열 T.en 이 KO 와 같은 키를 가진다
  const koBlock = js.slice(js.indexOf("  ko: {"), js.indexOf("  en: {"));
  const enBlock = js.slice(js.indexOf("  en: {"), js.indexOf("\n};", js.indexOf("  en: {")));
  const keysOf = (block) => new Set([...block.matchAll(/^\s{4}([a-zA-Z0-9]+):/gm)].map((m) => m[1]));
  const koKeys = keysOf(koBlock);
  const enKeys = keysOf(enBlock);
  assert.ok(koKeys.size >= 25, `동적 KO 키 수 (${koKeys.size})`);
  for (const k of koKeys) assert.ok(enKeys.has(k), `동적 EN 키 ${k} 가 필요하다`);
});

test("payhub: ② 정산 연결 카드 6개(Trade·B2B·BPO·Cloud·AXC·GEO)와 ③ 13개 도메인 · 11대 핵심 플랫폼 매트릭스가 있다", () => {
  for (const id of ["hubTrade", "hubB2b", "hubBpo", "hubCloud", "hubAxc", "hubGeo"]) {
    assert.ok(H.includes(`id="${id}"`), `#${id} 카드가 있어야 한다`);
  }
  for (const href of [
    "https://trade.aidodo.kr/#how",
    "https://b2b.aidodo.kr/#fee",
    "https://bpo.aidodo.kr/#tracks",
    "https://cloud.aidodo.kr/#packages",
    "https://axc.aidodo.kr/#pricing",
    "https://geo.aidodo.kr/#plans",
  ]) {
    assert.ok(H.includes(`href="${href}"`), `${href} 정산 앵커로 이어져야 한다`);
  }
  // 각 플랫폼 수수료·정산 구조 문구
  assert.match(H, /FOB 2~3%/);
  assert.match(H, /FOB 5~7%/);
  assert.match(H, /순마진 50:50/);
  assert.match(H, /Starter 월 150만 원 · Pro 월 300만 원/);
  assert.match(H, /\$149/);
  assert.match(H, /기본 캄프 무료/);
  assert.doesNotMatch(H, /29,000원/);
  // 13개 도메인 매트릭스 — aidodo·axc·cloud·b2b·trade·bpo·pro·kamf·showcase·geo·job·cs·pay
  const rows = (H.match(/class="hub-mrow(?:\s|")/g) || []).length;
  assert.equal(rows, 13, "13개 도메인 매트릭스 행");
  for (const name of ["aidodo.kr", "AXC", "Cloud", "B2B", "Trade", "BPO", "PRO", "KAMF", "Showcase", "GEO", "Job", "CS", "Pay"]) {
    assert.ok(H.includes(`>${name}</a>`), `매트릭스에 ${name} 이 있어야 한다`);
  }
  // 경계 표기 — 시범/설계 vs 법인 후 실결제 정직 표기
  assert.match(H, /시범\/설계/);
  assert.match(H, /법인 후 실결제/);
  assert.match(H, /정적 카드입니다\(라이브 API 읽기 아님\)/);
  assert.match(en, /PLATFORM LINK · TRADE/);
  assert.match(en, /All 13 AIDODO domains/);
  assert.match(en, /real payment after incorporation/);
  assert.ok(css.includes(".hub-matrix{"), "매트릭스 스타일이 있어야 한다");
});
