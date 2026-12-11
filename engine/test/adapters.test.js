import test from "node:test";
import assert from "node:assert/strict";

import { createAdapterRegistry, PartnerNotConfiguredError } from "../src/adapters/index.js";
import { LegalGuardError } from "../src/legal.js";
import { makeOrchestrator } from "./helpers.js";
import { RAILS } from "../src/fees.js";

const NOW = () => new Date("2026-12-11T15:00:00Z");

test("샌드박스 — 결정적 참조번호, 네트워크 없음", async () => {
  const reg = createAdapterRegistry({ mode: "sandbox", now: NOW });
  const a = await reg.forRail("krw_transfer").createPayment({ id: "pi_1", railId: "krw_transfer" });
  const b = await reg.forRail("krw_transfer").createPayment({ id: "pi_1", railId: "krw_transfer" });
  assert.equal(a.partnerRef, b.partnerRef);
  assert.ok(a.partnerRef.startsWith("domestic_bank_sbx_"));
});

test("파트너-레일 매핑이 카탈로그와 일치한다", () => {
  const reg = createAdapterRegistry({ mode: "sandbox" });
  for (const [railId, rail] of Object.entries(RAILS)) {
    const adapter = reg.forRail(railId);
    assert.equal(adapter.name, rail.partner, `${railId} → ${rail.partner}`);
    assert.ok(adapter.supports(railId));
  }
});

test("live 모드에서 자격증명이 없으면 fail closed (PARTNER_NOT_CONFIGURED)", async () => {
  const reg = createAdapterRegistry({ mode: "live", credentials: {} });
  await assert.rejects(
    () => reg.forRail("krw_transfer").createPayment({ id: "pi_1", railId: "krw_transfer" }),
    (err) => err instanceof PartnerNotConfiguredError && err.code === "PARTNER_NOT_CONFIGURED"
  );

  const pay = makeOrchestrator({ adapters: reg });
  const out = await pay.createPaymentIntent({
    platform: "aidodo-pro",
    tenantId: "live",
    amount: 100_000,
    currency: "KRW",
    payerRegion: "KR",
    payeeRegion: "KR",
  });
  assert.equal(out.ok, false);
  assert.equal(out.intent.status, "partner_unavailable");
  assert.equal(out.intent.partnerRef, undefined);
  assert.equal(out.error.code, "PARTNER_NOT_CONFIGURED");
});

test("live 모드 — 자격증명이 있으면 HTTP 호출 결과를 쓴다", async () => {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return { ok: true, status: 201, json: async () => ({ id: "live_ref_1", status: "requires_payment", hosted_url: "https://pay.example/x" }) };
  };
  const reg = createAdapterRegistry({
    mode: "live",
    credentials: { stripe_hk: { baseUrl: "https://partner.example/", apiKey: "sk_test" } },
    fetchImpl,
    now: NOW,
  });
  const pay = makeOrchestrator({ adapters: reg });
  const out = await pay.createPaymentIntent({
    platform: "b2b-aidodo",
    tenantId: "live-ok",
    amount: 2_000,
    currency: "USD",
    payerRegion: "DE",
    payeeRegion: "US",
    methodPreference: "card",
  });
  assert.equal(out.ok, true);
  assert.equal(out.intent.partnerRef, "live_ref_1");
  assert.equal(out.intent.paymentUrl, "https://pay.example/x");
  assert.equal(calls[0].url, "https://partner.example/payments");
  assert.equal(calls[0].body.reference, out.intent.id);
});

test("adapter 는 KR 맥락의 crypto 레일을 스스로 거부한다 (이중 방어)", async () => {
  const reg = createAdapterRegistry({ mode: "sandbox", now: NOW });
  await assert.rejects(
    () =>
      reg.forRail("stablecoin_partner").createPayment({
        id: "pi_kr",
        railId: "stablecoin_partner",
        payerRegion: "US",
        payeeRegion: "KR",
      }),
    (err) => err instanceof LegalGuardError && err.code === "KR_DIRECT_CRYPTO_BLOCKED"
  );
});

test("환불 어댑터 — sandbox 는 결정적 참조번호", async () => {
  const reg = createAdapterRegistry({ mode: "sandbox", now: NOW });
  const out = await reg.forRail("kr_pg_card").refund({ intent: { id: "pi_1", railId: "kr_pg_card" }, amountMinor: 1000, actionId: "act_1" });
  assert.ok(out.partnerRef.startsWith("kr_pg_sbx_"));
  assert.equal(out.status, "refunded");
});
