import test from "node:test";
import assert from "node:assert/strict";

import {
  signWebhook,
  verifyWebhookSignature,
  parseWebhookEvent,
  WebhookError,
} from "../src/webhook.js";
import { makeOrchestrator, FIXED_TS } from "./helpers.js";

const SECRET = "whsec_test_aidodo_pay";

function signed(body, { timestamp = Math.floor(Date.now() / 1000), secret = SECRET } = {}) {
  const raw = typeof body === "string" ? body : JSON.stringify(body);
  return { raw, headers: { "X-Aidodo-Signature": signWebhook({ secret, rawBody: raw, timestamp }) } };
}

/** 오케스트레이터의 고정 시계(FIXED_NOW)에 맞춰 서명한다. */
function signedFixed(body) {
  const raw = typeof body === "string" ? body : JSON.stringify(body);
  return { raw, headers: { "X-Aidodo-Signature": signWebhook({ secret: SECRET, rawBody: raw, timestamp: FIXED_TS }) } };
}

test("서명 검증 — 정상 본문 통과", () => {
  const { raw, headers } = signed({ hello: "world" });
  const out = verifyWebhookSignature(raw, headers, { secret: SECRET });
  assert.equal(out.ok, true);
});

test("본문이 1바이트라도 바뀌면 INVALID_SIGNATURE", () => {
  const { raw, headers } = signed({ amount: 100 });
  const tampered = raw.replace("100", "900");
  assert.throws(
    () => verifyWebhookSignature(tampered, headers, { secret: SECRET }),
    (err) => err instanceof WebhookError && err.code === "INVALID_SIGNATURE"
  );
});

test("다른 비밀키로 서명하면 INVALID_SIGNATURE", () => {
  const { raw, headers } = signed({ a: 1 }, { secret: "other-secret" });
  assert.throws(() => verifyWebhookSignature(raw, headers, { secret: SECRET }), (err) => err.code === "INVALID_SIGNATURE");
});

test("5분이 지난 서명은 STALE_TIMESTAMP", () => {
  const old = Math.floor(Date.now() / 1000) - 900;
  const { raw, headers } = signed({ a: 1 }, { timestamp: old });
  assert.throws(() => verifyWebhookSignature(raw, headers, { secret: SECRET }), (err) => err.code === "STALE_TIMESTAMP");
});

test("서명 헤더가 없으면 MISSING_SIGNATURE", () => {
  assert.throws(() => verifyWebhookSignature("{}", {}, { secret: SECRET }), (err) => err.code === "MISSING_SIGNATURE");
});

test("페이로드 파싱 — 필수 필드", () => {
  assert.throws(() => parseWebhookEvent("{oops"), (err) => err.code === "INVALID_PAYLOAD");
  assert.throws(() => parseWebhookEvent(JSON.stringify({ type: "payment.settled" })), (err) => err.code === "INVALID_PAYLOAD");
  assert.throws(
    () => parseWebhookEvent(JSON.stringify({ id: "e1", type: "weird.event", data: { intentId: "pi_1" } })),
    (err) => err.code === "INVALID_PAYLOAD"
  );
  const ev = parseWebhookEvent(JSON.stringify({ id: "e1", type: "payment.settled", data: { intentId: "pi_1" } }));
  assert.equal(ev.intentId, "pi_1");
});

test("웹훅 처리 — 결제 완료 반영과 중복 이벤트 차단", async () => {
  const pay = makeOrchestrator();
  const { intent } = await pay.createPaymentIntent({
    platform: "cloud-aidodo",
    tenantId: "wh",
    amount: 500_000,
    currency: "KRW",
    payerRegion: "KR",
    payeeRegion: "KR",
  });

  const body = {
    id: "evt_settle_1",
    type: "payment.settled",
    createdAt: "2026-12-11T15:05:00Z",
    data: { intentId: intent.id, amountMinor: 500_000, currency: "KRW", partnerRef: intent.partnerRef },
  };
  const { raw, headers } = signedFixed(body);
  const first = pay.handleWebhook(raw, headers);
  assert.equal(first.duplicate, false);
  assert.equal(first.applied, true);
  assert.equal(first.intent.status, "paid");
  assert.ok(first.intent.paidAt);

  const second = pay.handleWebhook(raw, headers);
  assert.equal(second.duplicate, true);
  assert.equal(pay.getIntent(intent.id).status, "paid");

  const trace = pay.listTrace(intent.id).map((e) => e.type);
  assert.equal(trace.filter((t) => t === "payment.settled").length, 1);
});

test("웹훅 처리 — Idempotency-Key 헤더도 중복을 막는다", async () => {
  const pay = makeOrchestrator();
  const { intent } = await pay.createPaymentIntent({
    platform: "cloud-aidodo",
    tenantId: "wh2",
    amount: 100_000,
    currency: "KRW",
    payerRegion: "KR",
    payeeRegion: "KR",
  });
  const a = signedFixed({ id: "evt_a", type: "payment.settled", data: { intentId: intent.id } });
  const b = signedFixed({ id: "evt_b", type: "payment.settled", data: { intentId: intent.id } });
  const first = pay.handleWebhook(a.raw, { ...a.headers, "Idempotency-Key": "retry-1" });
  const second = pay.handleWebhook(b.raw, { ...b.headers, "Idempotency-Key": "retry-1" });
  assert.equal(first.duplicate, false);
  assert.equal(second.duplicate, true);
  assert.equal(pay.verifyTrace().ok, true);
});

test("모르는 인텐트의 웹훅은 UNKNOWN_INTENT", async () => {
  const pay = makeOrchestrator();
  const { raw, headers } = signedFixed({ id: "evt_x", type: "payment.settled", data: { intentId: "pi_missing" } });
  assert.throws(() => pay.handleWebhook(raw, headers), (err) => err.code === "UNKNOWN_INTENT");
});

test("환불 완료 상태는 결제 완료로 되돌아가지 않는다", async () => {
  const pay = makeOrchestrator();
  const { intent } = await pay.createPaymentIntent({
    platform: "cloud-aidodo",
    tenantId: "wh3",
    amount: 200_000,
    currency: "KRW",
    payerRegion: "KR",
    payeeRegion: "KR",
  });
  const settle = signedFixed({ id: "e1", type: "payment.settled", data: { intentId: intent.id } });
  pay.handleWebhook(settle.raw, settle.headers);
  const refund = signedFixed({ id: "e2", type: "payment.refunded", data: { intentId: intent.id } });
  pay.handleWebhook(refund.raw, refund.headers);
  assert.equal(pay.getIntent(intent.id).status, "refunded");

  const late = signedFixed({ id: "e3", type: "payment.settled", data: { intentId: intent.id } });
  const out = pay.handleWebhook(late.raw, late.headers);
  assert.equal(out.applied, false);
  assert.equal(pay.getIntent(intent.id).status, "refunded");
  assert.ok(pay.listTrace(intent.id).some((e) => e.type === "webhook.ignored"));
});

test("웹훅 비밀키가 설정되지 않으면 거부한다", () => {
  const pay = makeOrchestrator({ webhookSecret: null });
  const { raw, headers } = signed({ id: "e", type: "payment.settled", data: { intentId: "pi" } });
  assert.throws(() => pay.handleWebhook(raw, headers), (err) => err.code === "WEBHOOK_SECRET_MISSING");
});
