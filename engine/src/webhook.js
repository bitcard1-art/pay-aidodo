// 웹훅 서명 검증과 페이로드 파싱.
//
// 서명 형식:  x-aidodo-signature: t=<unix seconds>,v1=<hex hmac-sha256>
// 서명 대상:  `${t}.${rawBody}`  (파싱 전 원문 바이트 그대로)
//
// - 시간 허용창(toleranceSec, 기본 300초)을 두어 재전송(replay)을 막는다.
// - 본문을 먼저 파싱한 뒤 서명을 검사하면 공격자가 파싱 결과를 흔들 수 있으므로
//   반드시 "원문 → 서명 검증 → 파싱" 순서로 쓴다.

import { createHmac, timingSafeEqual } from "node:crypto";

export const EVENT_TYPES = Object.freeze([
  "payment.pending",
  "payment.settled",
  "payment.failed",
  "payment.refunded",
  "settlement.completed",
]);

export class WebhookError extends Error {
  constructor(code, message) {
    super(message || code);
    this.name = "WebhookError";
    this.code = code;
  }
}

function normalizeHeaders(headers = {}) {
  const out = {};
  for (const [k, v] of Object.entries(headers || {})) {
    out[String(k).toLowerCase()] = Array.isArray(v) ? v[0] : v;
  }
  return out;
}

export function hmacHex(secret, payload) {
  return createHmac("sha256", String(secret)).update(payload).digest("hex");
}

/** 테스트·파트너 시뮬레이터용 서명 생성. */
export function signWebhook({ secret, rawBody, timestamp }) {
  const t = Math.floor(Number(timestamp ?? Date.now() / 1000));
  const body = typeof rawBody === "string" ? rawBody : JSON.stringify(rawBody);
  const v1 = hmacHex(secret, `${t}.${body}`);
  return `t=${t},v1=${v1}`;
}

function parseSignatureHeader(header) {
  const parts = String(header || "").split(",");
  const out = {};
  for (const p of parts) {
    const idx = p.indexOf("=");
    if (idx === -1) continue;
    out[p.slice(0, idx).trim()] = p.slice(idx + 1).trim();
  }
  return out;
}

/**
 * @param {string} rawBody
 * @param {object} headers
 * @param {{secret: string, toleranceSec?: number, now?: Date}} opts
 * @returns {{ok: true, timestamp: number}}
 */
export function verifyWebhookSignature(rawBody, headers, { secret, toleranceSec = 300, now = new Date() } = {}) {
  if (!secret) throw new WebhookError("WEBHOOK_SECRET_MISSING", "Webhook secret is not configured");
  const h = normalizeHeaders(headers);
  const header = h["x-aidodo-signature"];
  if (!header) throw new WebhookError("MISSING_SIGNATURE", "x-aidodo-signature header is missing");
  const { t, v1 } = parseSignatureHeader(header);
  if (!t || !v1) throw new WebhookError("MISSING_SIGNATURE", "Signature header is malformed");
  const ts = Number(t);
  if (!Number.isFinite(ts)) throw new WebhookError("MISSING_SIGNATURE", "Signature timestamp is invalid");

  const skew = Math.abs(Math.floor(now.getTime() / 1000) - ts);
  if (skew > toleranceSec) throw new WebhookError("STALE_TIMESTAMP", `Signature timestamp is ${skew}s old`);

  const expected = hmacHex(secret, `${t}.${rawBody}`);
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(String(v1), "utf8");
  if (a.length !== b.length || !timingSafeEqual(a, b)) {
    throw new WebhookError("INVALID_SIGNATURE", "Signature does not match the body");
  }
  return { ok: true, timestamp: ts };
}

/** 서명이 확인된 원문을 이벤트 객체로. */
export function parseWebhookEvent(rawBody) {
  let payload;
  try {
    payload = JSON.parse(rawBody);
  } catch {
    throw new WebhookError("INVALID_PAYLOAD", "Body is not valid JSON");
  }
  if (!payload || typeof payload !== "object") {
    throw new WebhookError("INVALID_PAYLOAD", "Body must be a JSON object");
  }
  const id = payload.id || payload.eventId;
  const type = payload.type || payload.eventType;
  if (!id || typeof id !== "string") throw new WebhookError("INVALID_PAYLOAD", "Webhook event id is missing");
  if (!EVENT_TYPES.includes(type)) {
    throw new WebhookError("INVALID_PAYLOAD", `Unsupported event type: ${type}`);
  }
  const data = payload.data && typeof payload.data === "object" ? payload.data : {};
  const intentId = data.intentId || data.paymentIntentId || null;
  if (!intentId) throw new WebhookError("INVALID_PAYLOAD", "data.intentId is missing");
  return {
    id,
    type,
    createdAt: payload.createdAt || null,
    intentId,
    amountMinor: Number.isInteger(data.amountMinor) ? data.amountMinor : null,
    currency: data.currency || null,
    partnerRef: data.partnerRef || null,
    raw: payload,
  };
}
