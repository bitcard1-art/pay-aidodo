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
  for (const name of ["국내 카드 PG", "Triple-A", "Stripe Hong Kong", "Airwallex", "Statrys", "x402 · Circle Nanopayments"]) {
    assert.ok(partners.includes(name), `파트너 표에 ${name} 이 있어야 한다`);
  }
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
