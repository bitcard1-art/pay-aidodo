// 듀얼 엔티티(한국 법인 + 홍콩 법인) 정산 라우팅.
//
//   KR 엔티티 — 국내 거래 + 해외 바이어의 원화 정산 (KR_DIRECT_CRYPTO_BLOCKED 유지)
//   HK 엔티티 — 해외 기업·바이어 간 거래: Stripe HK 카드·USDC/USDT → USD/HKD, Airwallex·Statrys USD

import test from "node:test";
import assert from "node:assert/strict";

import { resolveRoutes } from "../src/routing.js";
import { ENTITIES } from "../src/entities.js";
import { makeOrchestrator } from "./helpers.js";

const OVERSEAS = {
  platform: "b2b-aidodo",
  tenantId: "hk-hub",
  amount: 20_000,
  currency: "USD",
  payerRegion: "DE",
  payeeRegion: "US",
};

test("HK 엔티티: 해외↔해외 스테이블코인 선호 → Stripe HK USDC → USD 정산", async () => {
  const pay = makeOrchestrator();
  const { ok, intent } = await pay.createPaymentIntent({ ...OVERSEAS, methodPreference: "stablecoin" });
  assert.equal(ok, true);
  assert.equal(intent.entity, "HK");
  assert.equal(intent.entityNameKo, ENTITIES.HK.nameKo);
  assert.equal(intent.railId, "stripe_hk_stablecoin");
  assert.equal(intent.partner, "stripe_hk");
  assert.equal(intent.settlementCurrency, "USD");
  assert.equal(intent.fee.ratePct, 1.1);
  assert.equal(intent.legalGuard, null);
  assert.ok(intent.partnerRef.startsWith("stripe_hk_sbx_"));
});

test("HK 엔티티: 스테이블코인→HKD 정산 레일도 같은 파트너가 처리한다", async () => {
  const r = resolveRoutes({ payerRegion: "SG", payeeRegion: "HK", methodPreference: "stablecoin" });
  assert.equal(r.primary.partner, "stripe_hk");
  assert.equal(r.primary.kind, "crypto");
  assert.equal(r.entity.id, "HK");
});

test("HK 엔티티: 카드 선호 → Stripe HK 글로벌 카드", async () => {
  const pay = makeOrchestrator();
  const { intent } = await pay.createPaymentIntent({ ...OVERSEAS, methodPreference: "card" });
  assert.equal(intent.railId, "stripe_hk_card");
  assert.equal(intent.partner, "stripe_hk");
  assert.equal(intent.fee.ratePct, 3.5);
});

test("HK 엔티티: auto 는 Statrys 달러 수취(0.85%)가 기본", async () => {
  const pay = makeOrchestrator();
  const { intent } = await pay.createPaymentIntent(OVERSEAS);
  assert.equal(intent.entity, "HK");
  assert.equal(intent.railId, "statrys_usd");
  assert.equal(intent.partner, "statrys");
  assert.equal(intent.fee.totalMinor, 17_000); // $20,000 × 0.85% = $170
});

test("HK 엔티티: Airwallex 달러 수취로도 라우팅된다", () => {
  const r = resolveRoutes({ payerRegion: "US", payeeRegion: "SG", methodPreference: "transfer" });
  assert.equal(r.primary.id, "airwallex_usd");
  assert.equal(r.primary.partner, "airwallex");
});

test("KR 지급인이면 HK 엔티티를 요청해도 스테이블코인은 차단된다", async () => {
  const pay = makeOrchestrator();
  const { intent } = await pay.createPaymentIntent({
    ...OVERSEAS,
    payerRegion: "KR",
    payeeRegion: "HK",
    entity: "HK",
    methodPreference: "stablecoin",
  });
  assert.equal(intent.entity, "HK");
  assert.equal(intent.railKind, "fiat");
  assert.equal(intent.legalGuard, "KR_DIRECT_CRYPTO_BLOCKED");
  assert.equal(intent.requestedRail, "stripe_hk_stablecoin");
  assert.ok(["statrys_usd", "airwallex_usd", "stripe_hk_card", "partner_fiat_global", "usd_wire_tt"].includes(intent.railId));
});

test("국내 수취인은 entity:HK 를 요청해도 한국 법인으로 고정되고 crypto 가 없다", async () => {
  const pay = makeOrchestrator();
  const { intent } = await pay.createPaymentIntent({
    platform: "aidodo-pro",
    tenantId: "kr-fixed",
    amount: 3_000,
    currency: "USD",
    payerRegion: "US",
    payeeRegion: "KR",
    entity: "HK",
    methodPreference: "stablecoin",
  });
  assert.equal(intent.entity, "KR");
  assert.equal(intent.railId, "partner_fiat_kr");
  assert.equal(intent.railKind, "fiat");
  assert.ok(intent.partnerRef.startsWith("triplea_sbx_"));
});

test("알 수 없는 엔티티는 거부한다", async () => {
  const pay = makeOrchestrator();
  await assert.rejects(
    () => pay.createPaymentIntent({ ...OVERSEAS, entity: "SG" }),
    (err) => err.code === "INVALID_ENTITY"
  );
});

test("두 엔티티의 레일 목록이 겹치지 않게 분리되어 있다", () => {
  const kr = new Set(ENTITIES.KR.partnerRails);
  const hk = new Set(ENTITIES.HK.partnerRails);
  assert.ok(kr.has("kr_tax_invoice") && kr.has("partner_fiat_kr"));
  assert.ok(hk.has("stripe_hk_stablecoin") && hk.has("airwallex_usd") && hk.has("statrys_usd"));
  assert.equal(kr.has("stripe_hk_stablecoin"), false);
  assert.equal(hk.has("kr_tax_invoice"), false);
});
