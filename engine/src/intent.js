// 인보이스 · 결제 인텐트 생성.
//
// createPaymentIntent({ platform, tenantId, amount, currency, payerRegion,
//                       methodPreference, invoiceNumber, dueAt, description, ... })
//   → 라우팅 결정 + 수수료 견적 + 법적 가드 + PPR 요건이 붙은 intent 객체

import { RAILS, quoteFee, railOf } from "./fees.js";
import { isSupportedCurrency, currencyOf, assertPositiveMinor } from "./money.js";
import { resolveRoutes } from "./routing.js";
import { ENTITY_IDS } from "./entities.js";

export const PLATFORMS = Object.freeze({
  "aidodo-pro": { id: "aidodo-pro", nameKo: "aidodo.kr /pro/ · AX 경영진단", nameEn: "aidodo.kr /pro/ · AX diagnostic" },
  "b2b-aidodo": { id: "b2b-aidodo", nameKo: "b2b.aidodo.kr · FOB 중개·에스크로", nameEn: "b2b.aidodo.kr · FOB brokerage & escrow" },
  "cloud-aidodo": { id: "cloud-aidodo", nameKo: "cloud.aidodo.kr · 월 SaaS 구독", nameEn: "cloud.aidodo.kr · monthly SaaS" },
  "bpo-aidodo": { id: "bpo-aidodo", nameKo: "bpo.aidodo.kr · 월 위탁 정산", nameEn: "bpo.aidodo.kr · monthly BPO settlement" },
  sandbox: { id: "sandbox", nameKo: "샌드박스", nameEn: "Sandbox" },
});

export const DEFAULT_LIMITS = Object.freeze({
  minMinor: 100,
  maxMinor: 1_000_000_000,
});

export const METHOD_PREFERENCES = Object.freeze([
  "auto",
  "tax_invoice",
  "transfer",
  "card",
  "wire",
  "stablecoin",
  "partner_fiat",
]);

export class IntentError extends Error {
  constructor(code, message, fields = {}) {
    super(message || code);
    this.name = "IntentError";
    this.code = code;
    this.fields = fields;
  }
}

function requireText(value, field, { max = 120 } = {}) {
  const v = typeof value === "string" ? value.trim() : "";
  if (!v) throw new IntentError("INVALID_INPUT", `${field} is required`, { [field]: "required" });
  return v.slice(0, max);
}

function optionalIso(value, field) {
  if (value === undefined || value === null || value === "") return null;
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) throw new IntentError("INVALID_INPUT", `${field} must be an ISO date`, { [field]: "invalid" });
  return d.toISOString();
}

/** 입력 검증만 분리해 둔다(웹 계층에서 400 응답을 만들기 쉽게). */
export function validateIntentInput(input = {}) {
  const platform = String(input.platform || "").trim();
  if (!PLATFORMS[platform]) {
    throw new IntentError("INVALID_PLATFORM", `Unknown platform: ${platform || "(empty)"}`, { platform: "invalid" });
  }
  const tenantId = requireText(input.tenantId, "tenantId", { max: 80 });
  const currency = String(input.currency || "").toUpperCase();
  if (!isSupportedCurrency(currency)) {
    throw new IntentError("UNSUPPORTED_CURRENCY", `Unsupported currency: ${input.currency}`, { currency: "invalid" });
  }
  const c = currencyOf(currency);
  const amount = Number(input.amount);
  if (!Number.isFinite(amount) || amount <= 0) {
    throw new IntentError("INVALID_AMOUNT", "amount must be a positive number", { amount: "invalid" });
  }
  const amountMinor = Math.round(amount * c.minorPerUnit);
  assertPositiveMinor(amountMinor, { min: 1, field: "amount" });

  const methodPreference = String(input.methodPreference || "auto").toLowerCase();
  if (!METHOD_PREFERENCES.includes(methodPreference)) {
    throw new IntentError("INVALID_METHOD_PREFERENCE", `Unknown methodPreference: ${methodPreference}`, {
      methodPreference: "invalid",
    });
  }

  const entity = String(input.entity || "auto").toUpperCase();
  if (entity !== "AUTO" && !ENTITY_IDS.includes(entity)) {
    throw new IntentError("INVALID_ENTITY", `Unknown entity: ${input.entity}`, { entity: "invalid" });
  }

  return {
    platform,
    tenantId,
    amount,
    amountMinor,
    currency,
    payerRegion: input.payerRegion || "UNKNOWN",
    payeeRegion: input.payeeRegion || input.payeeJurisdiction || "UNKNOWN",
    payeeJurisdiction: input.payeeJurisdiction || input.payeeRegion || "UNKNOWN",
    stablecoinJurisdictionVerified: input.stablecoinJurisdictionVerified === true,
    methodPreference,
    entity,
    invoiceNumber: input.invoiceNumber ? String(input.invoiceNumber).slice(0, 60) : null,
    description: input.description ? String(input.description).slice(0, 500) : null,
    dueAt: optionalIso(input.dueAt, "dueAt"),
    metadata: input.metadata && typeof input.metadata === "object" ? input.metadata : {},
  };
}

/**
 * 검증된 입력 → 결제 인텐트 초안.
 * 저장·한도·TRACE 는 orchestrator 가 담당한다.
 */
export function buildIntentDraft(input, { id, now = new Date(), limits = DEFAULT_LIMITS, policy } = {}) {
  const v = validateIntentInput(input);
  if (v.amountMinor < limits.minMinor) {
    throw new IntentError("AMOUNT_BELOW_MINIMUM", `amount is below the minimum (${limits.minMinor} minor units)`, {
      amount: "below_minimum",
    });
  }
  if (v.amountMinor > limits.maxMinor) {
    throw new IntentError("AMOUNT_ABOVE_MAXIMUM", `amount is above the maximum (${limits.maxMinor} minor units)`, {
      amount: "above_maximum",
    });
  }

  const routes = resolveRoutes({
    payerRegion: v.payerRegion,
    payeeRegion: v.payeeRegion,
    payeeJurisdiction: v.payeeJurisdiction,
    methodPreference: v.methodPreference,
    stablecoinJurisdictionVerified: v.stablecoinJurisdictionVerified,
    entity: v.entity,
  });

  if (!routes.primary) {
    throw new IntentError("NO_ELIGIBLE_ROUTE", "No eligible rail for this jurisdiction pair", {
      payerRegion: "unsupported",
      payeeRegion: "unsupported",
    });
  }

  const primary = routes.primary;
  const fee = quoteFee(primary.id, v.amountMinor, v.currency);
  const platform = PLATFORMS[v.platform];

  return {
    id,
    platform: v.platform,
    platformNameKo: platform.nameKo,
    platformNameEn: platform.nameEn,
    tenantId: v.tenantId,
    amountMinor: v.amountMinor,
    currency: v.currency,
    payerRegion: routes.regions.payerRegion,
    payeeRegion: routes.regions.payeeRegion,
    entity: routes.entity.id,
    entityNameKo: routes.entity.nameKo,
    entityNameEn: routes.entity.nameEn,
    entityRoleKo: routes.entity.roleKo,
    entityRoleEn: routes.entity.roleEn,
    requestedRail: routes.requestedRail,
    railId: primary.id,
    railKind: primary.kind,
    partner: primary.partner,
    settlementCurrency: primary.settlementCurrency,
    settlementEta: primary.settlementEta,
    fee: {
      currency: v.currency,
      rateBps: fee.rateBps,
      ratePct: fee.ratePct,
      variableMinor: fee.variableMinor,
      fixedMinor: fee.fixedMinor,
      totalMinor: fee.feeMinor,
    },
    payoutMinor: v.amountMinor - fee.feeMinor,
    legalGuard: routes.blocked.length ? routes.blocked[0].guard : null,
    legalGuards: routes.guards,
    blockedRails: routes.blocked,
    alternatives: routes.alternatives.map((r) => ({
      railId: r.id,
      labelKo: r.labelKo,
      labelEn: r.labelEn,
      settlementEta: r.settlementEta,
      ratePct: r.rateBps / 100,
    })),
    cryptoEligible: routes.cryptoEligible,
    invoiceNumber: v.invoiceNumber,
    description: v.description,
    dueAt: v.dueAt,
    metadata: v.metadata,
    // 법적 가드로 스테이블코인 경로가 막혔더라도, 법정화폐 대체 경로가 있으면 결제는 진행 가능하다.
    // 이때 intent.legalGuard 에 차단 사유가 남아 화면·API 가 그 사실을 표시한다.
    status: "requires_payment",
    ppr: {
      refundRequiresApproval: policy ? policy.refundsRequireApproval !== false : true,
      manualSettlementRequiresApproval: policy ? policy.manualSettlementRequiresApproval !== false : true,
    },
    createdAt: now.toISOString(),
  };
}

export { RAILS, railOf };
