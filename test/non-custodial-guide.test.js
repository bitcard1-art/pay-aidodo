// /non-custodial-guide/ 경량 정적 가이드 페이지 회귀 테스트 (2026-12-22 신설)
//  ① 정적 HTML 1장 · 20~35KB · 실행 JS 0개(<script>는 application/ld+json만)
//  ② 필수 사실 키워드 · 금지 표현(과장·타 법인명) · 연결(index·sitemap·llms·5개국어 사전)
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const guide = readFileSync(join(ROOT, "non-custodial-guide", "index.html"), "utf8");
const html = readFileSync(join(ROOT, "index.html"), "utf8");
const sitemap = readFileSync(join(ROOT, "sitemap.xml"), "utf8");
const llms = readFileSync(join(ROOT, "llms.txt"), "utf8");
const llmsFull = readFileSync(join(ROOT, "llms-full.txt"), "utf8");

const GUIDE_URL = "https://pay.aidodo.kr/non-custodial-guide/";

test("guide: 20~35KB 정적 HTML, 실행 JS 0개", () => {
  const bytes = Buffer.byteLength(guide, "utf8");
  assert.ok(bytes >= 20480 && bytes <= 35840, `20~35KB 여야 한다 (현재 ${bytes} bytes)`);
  const scripts = [...guide.matchAll(/<script\b[^>]*>/gi)].map((m) => m[0]);
  assert.ok(scripts.length >= 1);
  for (const s of scripts) assert.match(s, /type="application\/ld\+json"/);
  assert.doesNotMatch(guide, /<script\b[^>]*\bsrc=/i);
  assert.doesNotMatch(guide, /\son[a-z]+\s*=/i);
  assert.doesNotMatch(guide, /<iframe\b/i);
});

test("guide: canonical · dateModified 2026-12-22 · FAQPage JSON-LD", () => {
  assert.match(guide, new RegExp(`<link rel="canonical" href="${GUIDE_URL}">`));
  const m = guide.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/);
  assert.ok(m);
  const data = JSON.parse(m[1]);
  const types = data["@graph"].map((n) => n["@type"]);
  assert.ok(types.includes("FAQPage"));
  assert.equal(data["@graph"][0].dateModified, "2026-12-22");
  assert.ok(data["@graph"].find((n) => n["@type"] === "FAQPage").mainEntity.length >= 8);
});

test("guide: 필수 사실 키워드가 있다", () => {
  for (const k of [
    "비수탁 B2B 정산",
    "외국인 근로자",
    "사전 신청",
    "파트너 0곳",
    "전자금융업",
    "1억 VND",
    "Airwallex",
    "본인 직접 전액 지급",
    "지급지시 중계만으로도 전자금융업·외국환 등록 대상이 될 수 있어 법률 검토 선행",
    "임베디드 금융 글로벌 자금 관리 페이지상 한국 법인 제한 여부 사전 확인 필요",
    "이번 달 실제 송금은 거래 외국환은행 또는 인가 송금사 이용",
    "D/P는 지급 보증이 아닙니다",
    "주식회사 케이알시스",
  ]) {
    assert.ok(guide.includes(k), `가이드에 "${k}" 가 있어야 한다`);
  }
});

test("guide: 과장·금지 표현이 없다", () => {
  assert.doesNotMatch(guide, /주식회사\s*에이아이도도/);
  assert.doesNotMatch(guide, /계약 완료\s*파트너\s*[1-9]/);
  assert.match(guide, /계약 완료 파트너 0곳/);
  assert.match(guide, /직접 송금·환전·판매·대금 보관 절대 없음/);
  assert.match(guide, /시범·설계 단계/);
});

test("guide: 홈 히어로·서랍·푸터·sitemap·llms에서 연결한다", () => {
  assert.match(html, /<a class="btn btn-card-light" href="\/non-custodial-guide\/" data-i18n="btnGuide">/);
  assert.match(html, /<a class="rail-a" href="\/non-custodial-guide\/">/);
  assert.match(html, /<a href="\/non-custodial-guide\/" data-i18n="navGuide">/);
  assert.match(html, /data-i18n="guideCta"[\s\S]*?href="\/non-custodial-guide\/"/);
  assert.match(sitemap, new RegExp(`<loc>${GUIDE_URL}</loc>`));
  assert.match(sitemap, /<lastmod>2026-12-22<\/lastmod>/);
  assert.match(llms, new RegExp(GUIDE_URL));
  assert.match(llmsFull, new RegExp(GUIDE_URL));
  assert.match(llms, /비수탁 B2B 정산 가이드/);
  assert.match(llmsFull, /비수탁 B2B 정산 가이드/);
});

test("guide: 5개국어 사전이 새 data-i18n 키를 덮는다", () => {
  for (const [name, file] of [["en", "pay-en.js"], ["ja", "pay-ja.js"], ["zh", "pay-zh.js"], ["vi", "pay-vi.js"]]) {
    const src = readFileSync(join(ROOT, "assets", file), "utf8");
    for (const k of ["btnGuide", "railGuide", "railGuideS", "navGuide", "guideCta"]) {
      assert.match(src, new RegExp(`\\b${k}:`), `${name} 사전에 ${k} 가 필요하다`);
    }
  }
});
