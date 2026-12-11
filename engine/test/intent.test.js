import test from "node:test";
import assert from "node:assert/strict";

import { makeOrchestrator } from "./helpers.js";

async function first(overrides = {}) {
  const pay = makeOrchestrator();
  const input = {
    platform: "aidodo-pro",
    tenantId: "krsys",
    amount: 1_200_000,
    currency: "KRW",
    payerRegion: "KR",
    payeeRegion: "KR",
    ...overrides,
  };
  return { pay, ...(await pay.createPaymentIntent(input)) };
}

test("KRW 1,200,000 세금계산서 — 수수료 0, 정산액 동일", async () => {
  const { intent } = await first();
  assert.equal(intent.railId, "kr_tax_invoice");
  assert.equal(intent.fee.totalMinor, 0);
  assert.equal(intent.payoutMinor, 1_200_000);
  assert.equal(intent.amountMinor, 1_200_000);
  assert.equal(intent.status, "requires_payment");
  assert.ok(intent.partnerRef.startsWith("domestic_bank_sbx_"));
});

test("KRW 계좌이체 선호 — 0.30% 수수료", async () => {
  const { intent } = await first({ methodPreference: "transfer" });
  assert.equal(intent.railId, "krw_transfer");
  // 1,200,000 × 30bp = 3,600원
  assert.equal(intent.fee.totalMinor, 3_600);
  assert.equal(intent.fee.ratePct, 0.3);
  assert.equal(intent.payoutMinor, 1_196_400);
});

test("인텐트 응답에 AIDODO 오케스트레이션 이용료(0.5%) 필드가 실린다", async () => {
  const { intent } = await first({
    platform: "cloud-aidodo",
    tenantId: "orch-fee",
    amount: 10_000,
    currency: "USD",
    payerRegion: "US",
    payeeRegion: "KR",
  });
  assert.equal(intent.railId, "partner_fiat_kr");
  assert.equal(intent.fee.ratePct, 1.5); // 파트너 원가
  assert.equal(intent.fee.totalMinor, 15_000); // $150
  assert.equal(intent.fee.orchestration_fee_bps, 50);
  assert.equal(intent.fee.aidodo_saas_fee_rate, 0.005);
  assert.equal(intent.fee.orchestrationFeeMinor, 5_000); // $50
  assert.equal(intent.fee.orchestrationBilling, "monthly_invoice");
  assert.equal(intent.fee.allInMinor, 20_000); // $200 = 2.0%
  assert.equal(intent.fee.allInRatePct, 2);
  assert.equal(intent.payoutMinor, 985_000); // 파트너 정산 후
  assert.equal(intent.netAfterAllFeesMinor, 980_000); // AIDODO 이용료 포함
});

test("USD 카드 — 홍콩 법인 Stripe HK 3.50%", async () => {
  const { intent } = await first({
    platform: "cloud-aidodo",
    tenantId: "us",
    amount: 10_000,
    currency: "USD",
    payerRegion: "US",
    payeeRegion: "US",
    methodPreference: "card",
  });
  assert.equal(intent.railId, "stripe_hk_card");
  assert.equal(intent.fee.totalMinor, 35_000); // $350
  assert.equal(intent.payoutMinor, 965_000);
});

test("USD T/T — 0.90% + 고정 $30", async () => {
  const { intent } = await first({
    platform: "b2b-aidodo",
    tenantId: "us-wire",
    amount: 10_000,
    currency: "USD",
    payerRegion: "US",
    payeeRegion: "KR",
    methodPreference: "wire",
  });
  assert.equal(intent.railId, "usd_wire_tt");
  assert.equal(intent.fee.variableMinor, 9_000);
  assert.equal(intent.fee.fixedMinor, 3_000);
  assert.equal(intent.fee.totalMinor, 12_000);
});

test("해외↔해외 스테이블코인 — 홍콩 법인 Stripe HK 경유 1.10%", async () => {
  const { intent } = await first({
    platform: "b2b-aidodo",
    tenantId: "us-us",
    amount: 50_000,
    currency: "USD",
    payerRegion: "US",
    payeeRegion: "US",
    methodPreference: "stablecoin",
  });
  assert.equal(intent.railId, "stripe_hk_stablecoin");
  assert.equal(intent.entity, "HK");
  assert.equal(intent.fee.totalMinor, 55_000); // $550
  assert.equal(intent.settlementCurrency, "USD");
  assert.equal(intent.legalGuard, null);
});

test("인보이스 메타데이터가 보존된다", async () => {
  const { intent } = await first({ invoiceNumber: "AX-2026-0042", description: "4주 파일럿", dueAt: "2026-12-31" });
  assert.equal(intent.invoiceNumber, "AX-2026-0042");
  assert.equal(intent.description, "4주 파일럿");
  assert.equal(intent.dueAt, "2026-12-31T00:00:00.000Z");
});

test("같은 Idempotency-Key + 같은 본문 → 같은 인텐트", async () => {
  const pay = makeOrchestrator();
  const input = { platform: "aidodo-pro", tenantId: "idem", amount: 400_000, currency: "KRW", payerRegion: "KR", payeeRegion: "KR" };
  const a = await pay.createPaymentIntent(input, { idempotencyKey: "k-1" });
  const b = await pay.createPaymentIntent(input, { idempotencyKey: "k-1" });
  assert.equal(b.duplicate, true);
  assert.equal(a.intent.id, b.intent.id);
  assert.equal(pay.store.intents.size, 1);
});

test("같은 키 + 다른 본문 → IDEMPOTENCY_KEY_REUSED", async () => {
  const pay = makeOrchestrator();
  await pay.createPaymentIntent(
    { platform: "aidodo-pro", tenantId: "idem", amount: 400_000, currency: "KRW", payerRegion: "KR", payeeRegion: "KR" },
    { idempotencyKey: "k-2" }
  );
  await assert.rejects(
    () =>
      pay.createPaymentIntent(
        { platform: "aidodo-pro", tenantId: "idem", amount: 500_000, currency: "KRW", payerRegion: "KR", payeeRegion: "KR" },
        { idempotencyKey: "k-2" }
      ),
    (err) => err.code === "IDEMPOTENCY_KEY_REUSED"
  );
});

test("입력 검증 — 플랫폼·통화·금액·수단", async () => {
  const pay = makeOrchestrator();
  const base = { platform: "aidodo-pro", tenantId: "v", amount: 100, currency: "USD", payerRegion: "US", payeeRegion: "US" };
  const cases = [
    [{ ...base, platform: "unknown" }, "INVALID_PLATFORM"],
    [{ ...base, tenantId: "" }, "INVALID_INPUT"],
    [{ ...base, currency: "EUR" }, "UNSUPPORTED_CURRENCY"],
    [{ ...base, amount: 0 }, "INVALID_AMOUNT"],
    [{ ...base, amount: -5 }, "INVALID_AMOUNT"],
    [{ ...base, amount: 0.001 }, "INVALID_AMOUNT"],
    [{ ...base, amount: 0.5 }, "AMOUNT_BELOW_MINIMUM"],
    [{ ...base, amount: 20_000_000 }, "AMOUNT_ABOVE_MAXIMUM"],
    [{ ...base, methodPreference: "cash" }, "INVALID_METHOD_PREFERENCE"],
  ];
  for (const [input, code] of cases) {
    await assert.rejects(() => pay.createPaymentIntent(input), (err) => err.code === code, code);
  }
});

test("금액 상한·하한은 옵션으로 조정된다", async () => {
  const pay = makeOrchestrator({ limits: { minMinor: 50, maxMinor: 5_000 } });
  await assert.rejects(
    () => pay.createPaymentIntent({ platform: "aidodo-pro", tenantId: "l", amount: 100, currency: "USD", payerRegion: "US", payeeRegion: "US" }),
    (err) => err.code === "AMOUNT_ABOVE_MAXIMUM"
  );
});
