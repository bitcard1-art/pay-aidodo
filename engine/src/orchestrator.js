// 오케스트레이터 — 결제 인텐트, 웹훅, 환불·수동 정산 승인선을 한 곳에서 묶는다.
//
// 공개 API 는 비동기다(파트너 HTTP 호출이 끼기 때문). 샌드박스 어댑터는 네트워크 없이
// 즉시 resolve 하므로 테스트도 그대로 비동기로 돈다.

import { sha256Hex, TraceChain } from "./trace.js";
import { makeId } from "./ids.js";
import { createMemoryStore } from "./store.js";
import { buildIntentDraft, validateIntentInput, DEFAULT_LIMITS, IntentError } from "./intent.js";
import { resolvePolicy, requiresHumanApproval, canApprove, checkDailyLimit } from "./guardrails.js";
import { createAdapterRegistry } from "./adapters/index.js";
import { verifyWebhookSignature, parseWebhookEvent } from "./webhook.js";
import { LEGAL_GUARD_CODES } from "./legal.js";

const WEBHOOK_STATUS = {
  "payment.pending": "requires_payment",
  "payment.settled": "paid",
  "settlement.completed": "paid",
  "payment.failed": "failed",
  "payment.refunded": "refunded",
};

function fail(code, message, extra = {}) {
  const err = new Error(message || code);
  err.code = code;
  Object.assign(err, extra);
  return err;
}

export function createOrchestrator(options = {}) {
  const store = options.store || createMemoryStore();
  const now = options.now || (() => new Date());
  const trace = options.trace || new TraceChain({ now });
  const policy = resolvePolicy(options.policy || {});
  const limits = { ...DEFAULT_LIMITS, ...(options.limits || {}) };
  const adapters = options.adapters || createAdapterRegistry({ mode: "sandbox", now });
  const idFactory = options.idFactory;
  const webhookSecret = options.webhookSecret || null;
  const webhookToleranceSec = options.webhookToleranceSec || 300;

  function append(type, actor, subject, data) {
    return trace.append({ type, actor, subject, data });
  }

  async function createPaymentIntent(input = {}, { idempotencyKey = null } = {}) {
    if (idempotencyKey) {
      const existing = store.getIdempotent(`intent:${idempotencyKey}`);
      if (existing) {
        const same = existing.requestHash === sha256Hex(JSON.stringify(input));
        if (!same) throw fail("IDEMPOTENCY_KEY_REUSED", "Idempotency-Key was reused with a different payload");
        return { ok: true, duplicate: true, intent: existing.intent };
      }
    }

    const draft = buildIntentDraft(input, { id: makeId("pi", idFactory), now: now(), limits, policy });

    append("payment_intent.created", input.actor || "system", draft.id, {
      platform: draft.platform,
      tenantId: draft.tenantId,
      amountMinor: draft.amountMinor,
      currency: draft.currency,
      payerRegion: draft.payerRegion,
      payeeRegion: draft.payeeRegion,
      railId: draft.railId,
    });

    append("route.selected", "router", draft.id, {
      requestedRail: draft.requestedRail,
      railId: draft.railId,
      alternatives: draft.alternatives.map((a) => a.railId),
      blockedRails: draft.blockedRails.map((b) => ({ railId: b.railId, guard: b.guard })),
    });

    for (const guard of draft.legalGuards) {
      append("legal_guard.applied", "legal-guardrail", draft.id, { code: guard.code, severity: guard.severity });
    }

    const used = store.usedTodayMinor(draft.tenantId, draft.currency, now());
    const limit = checkDailyLimit({
      policy,
      currency: draft.currency,
      amountMinor: draft.amountMinor,
      usedMinor: used,
    });

    if (!limit.ok) {
      draft.status = "held_for_review";
      draft.hold = {
        code: LEGAL_GUARD_CODES.DAILY_LIMIT_EXCEEDED,
        limitMinor: limit.limitMinor,
        usedMinor: limit.usedMinor,
        remainingMinor: limit.remainingMinor,
      };
      append("payment_intent.held", "ppr-guardrail", draft.id, {
        code: draft.hold.code,
        limitMinor: limit.limitMinor,
        usedMinor: limit.usedMinor,
      });
      store.saveIntent(draft);
      rememberIdempotent(idempotencyKey, input, draft);
      return { ok: true, intent: draft, guardrails: [LEGAL_GUARD_CODES.DAILY_LIMIT_EXCEEDED] };
    }

    draft.status = "requires_payment";
    store.saveIntent(draft);

    try {
      const result = await adapters.forRail(draft.railId).createPayment(draft);
      draft.partnerRef = result.partnerRef;
      draft.paymentUrl = result.hostedUrl || null;
      draft.partnerStatus = result.status;
      append("partner.payment_created", `partner:${draft.partner}`, draft.id, {
        partnerRef: result.partnerRef,
        status: result.status,
      });
      store.saveIntent(draft);
      rememberIdempotent(idempotencyKey, input, draft);
      return { ok: true, intent: draft };
    } catch (err) {
      draft.status = "partner_unavailable";
      draft.partnerError = { code: err.code || "PARTNER_ERROR", message: err.message };
      append("partner.call_failed", `partner:${draft.partner}`, draft.id, { code: draft.partnerError.code });
      store.saveIntent(draft);
      rememberIdempotent(idempotencyKey, input, draft);
      return { ok: false, intent: draft, error: draft.partnerError };
    }
  }

  function rememberIdempotent(key, input, intent) {
    if (!key) return;
    store.rememberIdempotent(`intent:${key}`, { intent, requestHash: sha256Hex(JSON.stringify(input)) });
  }

  function getIntent(id) {
    return store.getIntent(id);
  }

  function listTrace(subject) {
    return trace.list(subject);
  }

  function verifyTrace() {
    return trace.verify();
  }

  function handleWebhook(rawBody, headers = {}) {
    verifyWebhookSignature(rawBody, headers, {
      secret: webhookSecret,
      toleranceSec: webhookToleranceSec,
      now: now(),
    });
    const event = parseWebhookEvent(rawBody);

    const headerKey = Object.entries(headers || {}).find(([k]) => String(k).toLowerCase() === "idempotency-key");
    const idem = headerKey ? `webhook:${headerKey[1]}` : null;
    if (idem && store.getIdempotent(idem)) {
      return { ok: true, duplicate: true, intent: store.getIntent(event.intentId) };
    }
    if (store.hasWebhookEvent(event.id)) {
      return { ok: true, duplicate: true, intent: store.getIntent(event.intentId) };
    }

    const intent = store.getIntent(event.intentId);
    if (!intent) throw fail("UNKNOWN_INTENT", `Unknown payment intent: ${event.intentId}`);

    append("webhook.received", `partner:${intent.partner}`, intent.id, {
      eventId: event.id,
      eventType: event.type,
    });

    const next = WEBHOOK_STATUS[event.type];
    const terminal = new Set(["refunded", "failed"]);
    let applied = false;

    if (next && !(terminal.has(intent.status) && next === "paid")) {
      intent.previousStatus = intent.status;
      intent.status = next;
      if (next === "paid") intent.paidAt = now().toISOString();
      applied = true;
      append(`payment.${next === "paid" ? "settled" : next}`, `partner:${intent.partner}`, intent.id, {
        eventId: event.id,
        previousStatus: intent.previousStatus,
        amountMinor: event.amountMinor,
      });
    } else if (next) {
      append("webhook.ignored", `partner:${intent.partner}`, intent.id, {
        eventId: event.id,
        reason: `status ${intent.status} does not regress to ${next}`,
      });
    }

    store.saveIntent(intent);
    store.rememberWebhookEvent(event);
    if (idem) store.rememberIdempotent(idem, { eventId: event.id });
    return { ok: true, duplicate: false, applied, intent };
  }

  function requestRefund(intentId, { amountMinor, reason = null, actor = "ai" } = {}) {
    const intent = store.getIntent(intentId);
    if (!intent) throw fail("UNKNOWN_INTENT", `Unknown payment intent: ${intentId}`);
    if (intent.status !== "paid" && intent.status !== "settled_manually") {
      throw fail("REFUND_NOT_ALLOWED", `Refund is not allowed while status is ${intent.status}`);
    }
    const amount = Number.isInteger(amountMinor) ? amountMinor : intent.amountMinor;
    if (amount <= 0 || amount > intent.amountMinor - (intent.refundedMinor || 0)) {
      throw fail("INVALID_AMOUNT", "Refund amount exceeds the refundable balance");
    }

    const action = {
      id: makeId("act", idFactory),
      intentId,
      type: "refund",
      amountMinor: amount,
      currency: intent.currency,
      reason,
      requestedBy: actor,
      status: "awaiting_approval",
      approvals: [],
      createdAt: now().toISOString(),
    };
    append("refund.requested", actor, intent.id, {
      actionId: action.id,
      amountMinor: amount,
      requiresApproval: policy.refundsRequireApproval !== false,
    });
    store.saveAction(action);
    return { ok: true, action };
  }

  function confirmManualSettlement(intentId, { amountMinor, note = null, actor = "ai" } = {}) {
    const intent = store.getIntent(intentId);
    if (!intent) throw fail("UNKNOWN_INTENT", `Unknown payment intent: ${intentId}`);
    const amount = Number.isInteger(amountMinor) ? amountMinor : intent.amountMinor;
    const action = {
      id: makeId("act", idFactory),
      intentId,
      type: "manual_settlement",
      amountMinor: amount,
      currency: intent.currency,
      note,
      requestedBy: actor,
      status: "awaiting_approval",
      approvals: [],
      createdAt: now().toISOString(),
    };
    append("manual_settlement.requested", actor, intent.id, { actionId: action.id, amountMinor: amount });
    store.saveAction(action);
    return { ok: true, action };
  }

  function beginApproval(action, approver, role) {
    action.approvals.push({ approver, role, at: now().toISOString() });
    action.status = "approved";
    action.approvedBy = approver;
    append(`${action.type}.approved`, `human:${approver}`, action.intentId, { actionId: action.id, role });
  }

  function settleManually(action, intent, approver) {
    intent.status = "settled_manually";
    intent.manualSettlement = { amountMinor: action.amountMinor, approvedBy: approver, at: now().toISOString() };
    action.status = "executed";
    action.executedAt = now().toISOString();
    append("settlement.confirmed", `human:${approver}`, intent.id, {
      actionId: action.id,
      amountMinor: action.amountMinor,
    });
    store.saveIntent(intent);
    store.saveAction(action);
    return { ok: true, action };
  }

  async function approveAction(actionId, { approver = null, role = null } = {}) {
    const action = store.getAction(actionId);
    if (!action) throw fail("UNKNOWN_ACTION", `Unknown action: ${actionId}`);
    if (action.status !== "awaiting_approval") {
      throw fail("ACTION_NOT_PENDING", `Action is ${action.status}, not awaiting_approval`);
    }
    if (!approver) throw fail("APPROVER_REQUIRED", "A named human approver is required");
    if (!canApprove(role, policy)) throw fail("APPROVER_NOT_AUTHORIZED", `Role "${role}" cannot approve this action`);
    if (!requiresHumanApproval(action.type, policy)) {
      throw fail("APPROVAL_NOT_REQUIRED", "This action does not require approval");
    }

    beginApproval(action, approver, role);
    const intent = store.getIntent(action.intentId);

    if (action.type === "manual_settlement") return settleManually(action, intent, approver);
    if (action.type !== "refund") throw fail("UNKNOWN_ACTION_TYPE", `Unsupported action type: ${action.type}`);

    try {
      const result = await adapters.forRail(intent.railId).refund({
        intent,
        amountMinor: action.amountMinor,
        actionId: action.id,
      });
      action.status = "executed";
      action.executedAt = now().toISOString();
      action.partnerRef = result.partnerRef;
      intent.refundedMinor = (intent.refundedMinor || 0) + action.amountMinor;
      if (intent.refundedMinor >= intent.amountMinor) intent.status = "refunded";
      append("refund.executed", `human:${approver}`, intent.id, {
        actionId: action.id,
        amountMinor: action.amountMinor,
        partnerRef: result.partnerRef,
      });
      store.saveIntent(intent);
      store.saveAction(action);
      return { ok: true, action };
    } catch (err) {
      action.status = "failed";
      action.error = { code: err.code || "PARTNER_ERROR", message: err.message };
      append("refund.failed", `partner:${intent.partner}`, intent.id, {
        actionId: action.id,
        code: action.error.code,
      });
      store.saveAction(action);
      return { ok: false, action, error: action.error };
    }
  }

  function rejectAction(actionId, { approver = null, reason = null } = {}) {
    const action = store.getAction(actionId);
    if (!action) throw fail("UNKNOWN_ACTION", `Unknown action: ${actionId}`);
    if (action.status !== "awaiting_approval") {
      throw fail("ACTION_NOT_PENDING", `Action is ${action.status}, not awaiting_approval`);
    }
    if (!approver) throw fail("APPROVER_REQUIRED", "A named human approver is required");
    action.status = "rejected";
    action.rejectedBy = approver;
    action.rejectReason = reason;
    append(`${action.type}.rejected`, `human:${approver}`, action.intentId, { actionId: action.id, reason });
    store.saveAction(action);
    return { ok: true, action };
  }

  function health() {
    return {
      ok: true,
      policy,
      limits,
      adapters: adapters.list ? adapters.list() : [],
      trace: trace.verify(),
    };
  }

  return {
    policy,
    limits,
    adapters,
    store,
    createPaymentIntent,
    createPaymentIntentAsync: createPaymentIntent,
    getIntent,
    handleWebhook,
    requestRefund,
    confirmManualSettlement,
    approveAction,
    rejectAction,
    listTrace,
    verifyTrace,
    health,
    validateIntentInput,
    IntentError,
  };
}
