import test from "node:test";
import assert from "node:assert/strict";

import { resolveRoutes, candidateRailIds, stablecoinEligibility, normalizeRegion } from "../src/routing.js";
import { resolveEntity } from "../src/entities.js";

test("국내 B2B 기본값은 세금계산서 + 원화 계좌이체", () => {
  const r = resolveRoutes({ payerRegion: "KR", payeeRegion: "KR", methodPreference: "auto" });
  assert.equal(r.primary.id, "kr_tax_invoice");
  assert.deepEqual(r.alternatives.map((x) => x.id), ["krw_transfer", "kr_pg_card"]);
  assert.equal(r.entity.id, "KR");
});

test("국내 카드 선호는 국내 PG", () => {
  const r = resolveRoutes({ payerRegion: "KR", payeeRegion: "KR", methodPreference: "card" });
  assert.equal(r.primary.id, "kr_pg_card");
});

test("해외 바이어 → 국내 법인은 인허가 파트너 원화 정산(D+1)", () => {
  const r = resolveRoutes({ payerRegion: "US", payeeRegion: "KR" });
  assert.equal(r.primary.id, "partner_fiat_kr");
  assert.equal(r.primary.settlementEta, "D+1");
  assert.equal(r.entity.id, "KR");
  assert.ok(r.alternatives.some((x) => x.id === "usd_wire_tt"));
});

test("해외↔해외 auto 는 홍콩 법인의 달러 수취(Statrys)로", () => {
  const r = resolveRoutes({ payerRegion: "DE", payeeRegion: "US" });
  assert.equal(r.entity.id, "HK");
  assert.equal(r.primary.id, "statrys_usd");
  assert.equal(r.primary.settlementCurrency, "USD");
});

test("해외↔해외 스테이블코인 선호는 Stripe Hong Kong USDC → USD", () => {
  const r = resolveRoutes({ payerRegion: "DE", payeeRegion: "US", methodPreference: "stablecoin" });
  assert.equal(r.entity.id, "HK");
  assert.equal(r.primary.id, "stripe_hk_stablecoin");
  assert.equal(r.primary.kind, "crypto");
  assert.equal(r.cryptoEligible, true);
  assert.deepEqual(r.blocked, []);
});

test("해외↔해외라도 허용 관할이 확인되지 않으면 crypto 를 열지 않는다", () => {
  const r = resolveRoutes({ payerRegion: "US", payeeRegion: "SG", methodPreference: "stablecoin" });
  assert.equal(r.cryptoEligible, false);
  assert.equal(r.primary.id, "statrys_usd");
  assert.equal(r.blocked[0].guard, "STABLECOIN_JURISDICTION_REVIEW");
  assert.equal(r.guards[0].code, "STABLECOIN_JURISDICTION_REVIEW");
});

test("파트너 컴플라이언스 검토를 마친 관할(verified)은 crypto 를 연다", () => {
  const r = resolveRoutes({
    payerRegion: "JP",
    payeeRegion: "AE",
    methodPreference: "stablecoin",
    stablecoinJurisdictionVerified: true,
  });
  assert.equal(r.cryptoEligible, true);
  assert.equal(r.primary.id, "stripe_hk_stablecoin");
});

test("홍콩 수취인은 홍콩 법인 경유 스테이블코인 정산을 쓸 수 있다", () => {
  const r = resolveRoutes({ payerRegion: "SG", payeeRegion: "HK", methodPreference: "stablecoin" });
  assert.equal(r.entity.id, "HK");
  assert.equal(r.primary.id, "stripe_hk_stablecoin");
  assert.equal(r.cryptoEligible, true);
});

test("관할 이름 정규화", () => {
  assert.equal(normalizeRegion("kr"), "KR");
  assert.equal(normalizeRegion("South Korea"), "KR");
  assert.equal(normalizeRegion("대한민국"), "KR");
  assert.equal(normalizeRegion("usa"), "UNKNOWN");
  assert.equal(normalizeRegion("US"), "US");
  assert.equal(normalizeRegion("HK"), "HK");
});

test("stablecoinEligibility — KR 이 하나라도 끼면 불허", () => {
  assert.equal(stablecoinEligibility({ payerRegion: "KR", payeeRegion: "US" }).allowed, false);
  assert.equal(stablecoinEligibility({ payerRegion: "US", payeeRegion: "KR" }).guard, "KR_DIRECT_CRYPTO_BLOCKED");
  assert.equal(stablecoinEligibility({ payerRegion: "US", payeeRegion: "US" }).allowed, true);
});

test("해외 선호가 이 관할 조합에 없으면 대체 경로로 가고 이유를 남긴다", () => {
  const r = resolveRoutes({ payerRegion: "US", payeeRegion: "KR", methodPreference: "transfer" });
  assert.equal(r.primary.id, "partner_fiat_kr");
  assert.equal(r.blocked[0].guard, "RAIL_NOT_AVAILABLE_FOR_JURISDICTION");
});

test("국내 수취인은 홍콩 법인을 요청해도 한국 법인으로 고정된다", () => {
  const r = resolveRoutes({ payerRegion: "US", payeeRegion: "KR", entity: "HK" });
  assert.equal(r.entity.id, "KR");
  assert.equal(r.primary.id, "partner_fiat_kr");
  assert.ok(candidateRailIds({ payerRegion: "US", payeeRegion: "KR", entity: "HK" }).every((id) => !id.startsWith("stripe_hk")));
});

test("resolveEntity 기본값은 홍콩(글로벌 허브), 국내 수취인은 한국", () => {
  assert.equal(resolveEntity({}).id, "HK");
  assert.equal(resolveEntity({ payeeRegion: "KR" }).id, "KR");
  assert.equal(resolveEntity({ entity: "auto", payeeRegion: "US" }).id, "HK");
});
