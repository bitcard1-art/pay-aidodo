import test from "node:test";
import assert from "node:assert/strict";

import { makeOrchestrator, FIXED_TS, WEBHOOK_SECRET } from "./helpers.js";
import { signWebhook } from "../src/webhook.js";
import { resolvePolicy, requiresHumanApproval, checkDailyLimit } from "../src/guardrails.js";

async function paidIntent(pay, overrides = {}) {
  const { intent } = await pay.createPaymentIntent({
    platform: "aidodo-pro",
    tenantId: "ppr",
    amount: 1_000_000,
    currency: "KRW",
    payerRegion: "KR",
    payeeRegion: "KR",
    ...overrides,
  });
  const raw = JSON.stringify({ id: `evt_${intent.id}`, type: "payment.settled", data: { intentId: intent.id } });
  pay.handleWebhook(raw, {
    "X-Aidodo-Signature": signWebhook({ secret: WEBHOOK_SECRET, rawBody: raw, timestamp: FIXED_TS }),
  });
  return intent;
}

test("환불 요청은 awaiting_approval 로만 만들어지고 혼자 실행되지 않는다", async () => {
  const pay = makeOrchestrator();
  const intent = await paidIntent(pay);
  const { action } = pay.requestRefund(intent.id, { amountMinor: 300_000, reason: "부분 취소" });
  assert.equal(action.status, "awaiting_approval");
  assert.equal(pay.getIntent(intent.id).status, "paid");
  assert.equal(pay.getIntent(intent.id).refundedMinor, undefined);
  assert.ok(pay.listTrace(intent.id).some((e) => e.type === "refund.requested"));
});

test("사람 승인 후 1회만 실행된다", async () => {
  const pay = makeOrchestrator();
  const intent = await paidIntent(pay);
  const { action } = pay.requestRefund(intent.id, { amountMinor: 1_000_000 });

  const approved = await pay.approveAction(action.id, { approver: "이영도", role: "owner" });
  assert.equal(approved.ok, true);
  assert.equal(approved.action.status, "executed");
  assert.equal(pay.getIntent(intent.id).status, "refunded");
  assert.equal(pay.getIntent(intent.id).refundedMinor, 1_000_000);
  assert.ok(approved.action.partnerRef);

  await assert.rejects(
    () => pay.approveAction(action.id, { approver: "이영도", role: "owner" }),
    (err) => err.code === "ACTION_NOT_PENDING"
  );
});

test("권한 없는 역할·이름 없는 승인은 거부된다", async () => {
  const pay = makeOrchestrator();
  const intent = await paidIntent(pay);
  const { action } = pay.requestRefund(intent.id, { amountMinor: 100_000 });

  await assert.rejects(
    () => pay.approveAction(action.id, { approver: "외부인", role: "viewer" }),
    (err) => err.code === "APPROVER_NOT_AUTHORIZED"
  );
  await assert.rejects(() => pay.approveAction(action.id, { role: "owner" }), (err) => err.code === "APPROVER_REQUIRED");
  assert.equal(pay.store.getAction(action.id).status, "awaiting_approval");
});

test("반려하면 실행되지 않는다", async () => {
  const pay = makeOrchestrator();
  const intent = await paidIntent(pay);
  const { action } = pay.requestRefund(intent.id, { amountMinor: 100_000 });
  const rejected = pay.rejectAction(action.id, { approver: "이영도", reason: "계약 조건 확인 필요" });
  assert.equal(rejected.action.status, "rejected");
  assert.equal((await pay.approveAction(action.id, { approver: "이영도", role: "owner" }).catch((e) => e)).code, "ACTION_NOT_PENDING");
});

test("수동 정산 확정도 사람 승인 없이는 진행되지 않는다", async () => {
  const pay = makeOrchestrator();
  const { intent } = await pay.createPaymentIntent({
    platform: "bpo-aidodo",
    tenantId: "manual",
    amount: 2_000_000,
    currency: "KRW",
    payerRegion: "KR",
    payeeRegion: "KR",
  });
  const { action } = pay.confirmManualSettlement(intent.id, { amountMinor: 2_000_000, note: "계좌 입금 확인" });
  assert.equal(action.status, "awaiting_approval");
  assert.equal(pay.getIntent(intent.id).status, "requires_payment");

  const out = await pay.approveAction(action.id, { approver: "재무담당", role: "finance_manager" });
  assert.equal(out.action.status, "executed");
  assert.equal(pay.getIntent(intent.id).status, "settled_manually");
});

test("결제 전 인텐트는 환불할 수 없다", async () => {
  const pay = makeOrchestrator();
  const { intent } = await pay.createPaymentIntent({
    platform: "aidodo-pro",
    tenantId: "pre",
    amount: 100_000,
    currency: "KRW",
    payerRegion: "KR",
    payeeRegion: "KR",
  });
  assert.throws(() => pay.requestRefund(intent.id, {}), (err) => err.code === "REFUND_NOT_ALLOWED");
});

test("일일 한도를 넘으면 held_for_review 로 보류된다", async () => {
  const pay = makeOrchestrator({ policy: { dailyLimits: { KRW: 1_000_000 } } });
  const ok1 = await pay.createPaymentIntent({
    platform: "aidodo-pro",
    tenantId: "limit",
    amount: 600_000,
    currency: "KRW",
    payerRegion: "KR",
    payeeRegion: "KR",
  });
  assert.equal(ok1.intent.status, "requires_payment");

  const held = await pay.createPaymentIntent({
    platform: "aidodo-pro",
    tenantId: "limit",
    amount: 600_000,
    currency: "KRW",
    payerRegion: "KR",
    payeeRegion: "KR",
  });
  assert.equal(held.intent.status, "held_for_review");
  assert.equal(held.intent.hold.code, "DAILY_LIMIT_EXCEEDED");
  assert.equal(held.intent.partnerRef, undefined);
  assert.deepEqual(held.guardrails, ["DAILY_LIMIT_EXCEEDED"]);
  assert.ok(pay.listTrace(held.intent.id).some((e) => e.type === "payment_intent.held"));
});

test("한도는 테넌트·통화별로 따로 계산된다", async () => {
  const pay = makeOrchestrator({ policy: { dailyLimits: { KRW: 1_000_000, USD: 100_000 } } });
  await pay.createPaymentIntent({
    platform: "aidodo-pro",
    tenantId: "a",
    amount: 900_000,
    currency: "KRW",
    payerRegion: "KR",
    payeeRegion: "KR",
  });
  const other = await pay.createPaymentIntent({
    platform: "aidodo-pro",
    tenantId: "b",
    amount: 900_000,
    currency: "KRW",
    payerRegion: "KR",
    payeeRegion: "KR",
  });
  assert.equal(other.intent.status, "requires_payment");
});

test("정책 해석 — 기본값과 덮어쓰기", () => {
  const p = resolvePolicy({ dailyLimits: { KRW: 123 } });
  assert.equal(p.dailyLimits.KRW, 123);
  assert.equal(p.dailyLimits.USD, 10_000_000);
  assert.equal(requiresHumanApproval("refund", p), true);
  assert.equal(requiresHumanApproval("payment", p), false);
  const limit = checkDailyLimit({ policy: p, currency: "KRW", amountMinor: 200, usedMinor: 0 });
  assert.equal(limit.ok, false);
  assert.equal(limit.code, "DAILY_LIMIT_EXCEEDED");
  const unknown = checkDailyLimit({ policy: p, currency: "HKD", amountMinor: 1, usedMinor: 0 });
  assert.equal(unknown.ok, false);
});
