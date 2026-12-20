// pay.aidodo.kr 정적 문구 회귀 테스트 — 2026-12-17 라이브 점검 지적사항
//  ① 첫 화면에 '참조 구현 · 파트너 계약 완료 후 실자금 결제 가동 (현재 실자금 결제 불가)'가 있다
//  ② 0.5%가 AIDODO 자사 수수료일 뿐 총비용이 아님을 가격표 옆에서 밝힌다
//  ③ 계약 완료 파트너와 예정·연동 대기 파트너를 나눠 표시하고, 계약 완료는 0곳으로 적는다
//  ④ KO/EN 사전이 모든 data-i18n 키를 덮는다(영문 전환 시 한국어가 새지 않게)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const html = readFileSync(join(ROOT, "index.html"), "utf8");
const en = readFileSync(join(ROOT, "assets", "pay-en.js"), "utf8");
const llms = readFileSync(join(ROOT, "llms.txt"), "utf8");

const section = (id) => {
  const start = html.indexOf(`id="${id}"`);
  assert.ok(start > -1, `#${id} 섹션이 있어야 한다`);
  const open = html.lastIndexOf("<section", start);
  const close = html.indexOf("</section>", start);
  return html.slice(open, close);
};

test("site-copy: 첫 화면 상단에 참조 구현 · 실자금 결제 불가를 명시한다", () => {
  assert.match(html, /class="ref-band"/);
  const band = html.slice(html.indexOf('class="ref-band"'), html.indexOf("</section>", html.indexOf('class="ref-band"')));
  assert.match(band, /참조 구현/);
  assert.match(band, /파트너 계약 완료 후 실자금 결제 가동/);
  assert.match(band, /현재 실자금 결제 불가/);
  // 히어로 리드도 지금 결제가 되는 서비스처럼 읽히지 않아야 한다.
  assert.match(html, /지금 공개된 것은 참조 구현이며/);
  assert.match(html, /현재는 실제 결제·정산이 일어나지 않습니다/);
});

test("site-copy: 0.5%는 자사 수수료일 뿐 총비용이 아니고 파트너 실비가 별도임을 밝힌다", () => {
  const fee = section("fee");
  assert.match(fee, /class="fee-scope"/);
  assert.match(fee, /AIDODO 자사 오케스트레이션 수수료/);
  assert.match(fee, /총비용이 아닙니다/);
  assert.match(fee, /파트너 실비 수수료가 별도로 발생/);
  const settle = section("settle");
  assert.match(settle, /AIDODO 자사 수수료 · 총비용 아님/);
  assert.match(settle, /파트너 실비가 별도로 발생/);
});

test("site-copy: 계약 완료와 예정·연동 대기 파트너를 나눠 표시한다", () => {
  const partners = section("partners");
  assert.match(partners, /계약 완료/);
  assert.match(partners, /예정 · 연동 대기/);
  assert.match(partners, /계약 완료 파트너 0곳/);
  const rows = (partners.match(/class="st st-wait"/g) || []).length;
  assert.equal(rows, 8, "예정·연동 대기 파트너 8곳");
  assert.doesNotMatch(partners, /class="st st-done"/, "지금은 계약 완료 파트너가 없다");
  for (const name of ["국내 은행 계좌이체", "국내 카드 PG (선택)", "Airwallex", "Triple-A (검토)", "외국환은행 T/T", "센트비(SentBe)", "한패스(Hanpass)", "GME Remit"]) {
    assert.ok(partners.includes(name), `파트너 표에 ${name} 이 있어야 한다`);
  }
  assert.doesNotMatch(partners, /Stripe|Statrys|홍콩|HKD|H\/K/, "Stripe Hong Kong 행은 제거하고 한국 법인 기준 파트너로 정리한다");
});

test("site-copy: 실결제 가능 여부를 FAQ 첫 항목에서 바로 답한다", () => {
  const faq = section("faq");
  assert.match(faq, /지금 실제로 결제할 수 있나요\?/);
  assert.match(faq, /실자금 결제·정산이 되지 않습니다/);
  assert.doesNotMatch(faq, /먼저 확인하는 여섯 가지/);
});

test("site-copy: llms.txt 도 같은 상태를 설명한다", () => {
  assert.match(llms, /참조 구현 · 시범\(Mock\) 단계/);
  assert.match(llms, /현재 실자금 결제·정산은 불가/);
  assert.match(llms, /총비용이 아닙니다/);
  assert.match(llms, /계약 완료 \*\*0곳\*\*/);
});

test("site-copy: EN 사전이 새 문구의 영문을 갖는다", () => {
  for (const key of ["refBadge", "refTx", "refCta", "feeScope", "ptKicker", "ptH", "ptWaitTag", "ptNoTag", "q0", "a0", "hcStatus"]) {
    assert.match(en, new RegExp(`\\b${key}:`), `EN 키 ${key} 가 필요하다`);
  }
  assert.match(en, /not the total cost/);
  assert.match(en, /no real-money payment or settlement takes place/);
});

/* ---------- 2026-12-20 검수 5건 회귀 ---------- */
const ja = readFileSync(join(ROOT, "assets", "pay-ja.js"), "utf8");
const zh = readFileSync(join(ROOT, "assets", "pay-zh.js"), "utf8");
const vi = readFileSync(join(ROOT, "assets", "pay-vi.js"), "utf8");
const guardrails = readFileSync(join(ROOT, "assets", "guardrails.js"), "utf8");
const payCss = readFileSync(join(ROOT, "assets", "pay.css"), "utf8");

test("review: 5개국어(ko/en/ja/zh/vi) 선택지와 hreflang이 있다", () => {
  for (const l of ["ko", "en", "ja", "zh", "vi"]) {
    assert.match(html, new RegExp(`<option value="${l}"`), `언어 선택지 ${l}`);
  }
  assert.match(html, /hreflang="ja"/);
  assert.match(html, /hreflang="zh-Hant"/);
  assert.match(html, /hreflang="vi"/);
  assert.match(html, /assets\/pay-ja\.js/);
  assert.match(html, /assets\/pay-zh\.js/);
  assert.match(html, /assets\/pay-vi\.js/);
});

test("review: 4개 언어 사전이 모든 data-i18n 키를 덮는다", () => {
  const keys = new Set([...html.matchAll(/data-i18n(?:-ph|-alt|-aria)?="([^"]+)"/g)].map((m) => m[1]));
  assert.ok(keys.size > 800);
  for (const [name, dict] of [["en", en], ["ja", ja], ["zh", zh], ["vi", vi]]) {
    const missing = [...keys].filter((k) => !new RegExp(`\\b${k}:`).test(dict));
    assert.equal(missing.length, 0, `${name} 사전 누락: ${missing.slice(0, 8).join(", ")}`);
  }
});

test("review: 안전 절대 표현을 설계·정책 문구로 순화했다", () => {
  for (const bad of [/한 푼도 출금할 수 없/, /0원 불가/, /어떤 영향도 가지지 않/, /아무것도 출금할 수 없/, /100% 불가능/]) {
    assert.doesNotMatch(html, bad);
  }
  assert.doesNotMatch(guardrails, /0원도 출금할 수 없습니다/);
  assert.doesNotMatch(guardrails, /그대로 안전합니다/);
  assert.match(html, /정책 엔진상 에이전트의 임의 출금 요청을 차단하도록 설계돼 있습니다/);
});

test("review: SentBe 등 송금 파트너는 예정·협의 대기형으로 적는다", () => {
  const rm = section("remittance");
  assert.match(rm, /예정 파트너 후보/);
  assert.match(rm, /법인 설립 후 정식 제휴를 협의할 예정/);
  assert.match(rm, /계약 완료 파트너는 현재 0곳/);
  assert.doesNotMatch(rm, /1순위 · 메인 레일/);
  assert.doesNotMatch(rm, /대량 급여 정산·x402 연계 최적/);
  assert.match(rm, /SentBe/);
});

test("review: 한국 법인 단일 체제 — 홍콩 법인 미설립 + Airwallex·국내 은행 직접 계좌이체 중심으로 통일한다", () => {
  const ent = section("entities");
  assert.match(ent, /한국 법인 단일 체제/);
  assert.match(ent, /홍콩 법인은 설립하지 않고/);
  assert.match(ent, /홍콩 법인 설립 안 함 — 한국 법인 단일 운영/);
  assert.match(ent, /설립 추진 중/);
  assert.match(ent, /12월 30일 세무사 미팅 예정/);
  assert.match(ent, /국내 은행 법인계좌/);
  assert.match(ent, /직접 계좌이체/);
  assert.match(ent, /가상계좌/);
  assert.match(ent, /펌뱅킹/);
  assert.match(ent, /전자세금계산서/);
  assert.match(ent, /카드 자동결제가 필요한 경로에만/);
  assert.match(ent, /Airwallex/);
  assert.match(ent, /외국환은행 T\/T/);
  assert.match(ent, /연동 예정 · 계약 대기/);
  assert.match(ent, /아직 설립 전/);
  assert.match(html, /주식회사 AIDODO는 아직 설립 전/);
  assert.match(html, /한국 법인은 설립 추진 중/);
  assert.doesNotMatch(ent, /Stripe|HKD|듀얼 정산 엔티티|설립 예정 · 개설 후 적용/);
});

test("review: 사이트 5개국어 어디에도 홍콩 법인·Stripe Hong Kong 안내가 남지 않는다", () => {
  for (const [name, src] of [["ko", html], ["en", en], ["ja", ja], ["zh", zh], ["vi", vi]]) {
    assert.doesNotMatch(src, /Stripe Hong Kong|Stripe HK|USD\/HKD|USD → USD\/HKD/, `${name}: Stripe HK/HKD 잔존`);
    assert.doesNotMatch(src, /Hong Kong entity \(|Hong Kong entity \(incorporation|香港法人（設立|香港法人（設立後）/);
    assert.doesNotMatch(src, /Pháp nhân Hồng Kông dự kiến|Pháp nhân AIDODO Hồng Kông \(trung tâm/);
  }
  assert.match(html, /홍콩 법인은 설립하지 않고 한국 법인 단일 체제/);
  assert.match(en, /No Hong Kong entity is established/);
  assert.match(ja, /香港法人は設立せず/);
  assert.match(zh, /不設立香港法人/);
  assert.match(vi, /Không thành lập pháp nhân Hồng Kông/);
});

test("review: 모바일에서는 플로팅 AI 버튼을 숨기고 본문 버튼으로 연다", () => {
  assert.match(html, /data-site="pay" data-mobile-fab="hide"/);
  assert.match(html, /data-cs-open/);
  assert.match(html, /window\.AIDODOCS/);
  assert.match(payCss, /@media \(max-width:768px\)\{[\s\S]*?\.cs-inline-btn\{display:inline-flex;\}/);
  assert.match(payCss, /\.aidodo-official\{padding-bottom:104px !important;\}/);
});
