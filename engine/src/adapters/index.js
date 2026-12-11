// 인허가 파트너 어댑터.
//
// 이 엔진은 자금을 직접 만지지 않는다. 실제 수취·보관·환전·송금은 파트너가 한다.
// 어댑터는 그 파트너의 API 호출을 감싸는 얇은 계층이다.
//
//   mode: "sandbox" — 네트워크 없이 결정적 참조번호를 돌려준다. 데모·테스트·화면 시연용.
//   mode: "live"    — 자격증명이 없으면 즉시 실패한다(fail closed). 테스트 편의를 위해
//                     자격증명이 있으면 fetchImpl 로 POST 한다.
//
// 파트너:
//   domestic_bank — 원화 계좌이체/세금계산서(국내 은행·홈택스 연동)
//   kr_pg         — 국내 정식 PG 카드
//   triplea       — Triple-A: 스테이블코인·법정화폐 정산 (해외↔해외, 국내 수취인 법정화폐 정산)
//   stripe        — Stripe: 해외 카드 결제 (Stripe USDC 정산 옵션 포함)
//   stripe_hk     — Stripe Hong Kong: 글로벌 카드 + USDC/USDT → USD/HKD 정산 (홍콩 법인)
//   airwallex     — Airwallex: 홍콩 법인의 달러 수취 계좌
//   statrys       — Statrys: 홍콩 법인의 달러 수취 계좌
//   wire_bank     — 외국환은행 T/T 송금
//
// 스테이블코인(온체인 직접 수취)은 triplea 어댑터가 맡되, 호출 직전에 법적 가드레일을
// 다시 확인한다(KR 당사자 거래면 LegalGuardError). 라우터만 믿지 않는 이중 방어다.

import { assertRailAllowed } from "../routing.js";
import { isCryptoRail } from "../legal.js";
import { sha256Hex } from "../trace.js";
import { railOf } from "../fees.js";

export class PartnerNotConfiguredError extends Error {
  constructor(partner) {
    super(`Partner "${partner}" is not configured (live mode requires credentials)`);
    this.name = "PartnerNotConfiguredError";
    this.code = "PARTNER_NOT_CONFIGURED";
    this.partner = partner;
  }
}

export class PartnerCallError extends Error {
  constructor(partner, message, status) {
    super(`Partner "${partner}" call failed: ${message}`);
    this.name = "PartnerCallError";
    this.code = "PARTNER_CALL_FAILED";
    this.partner = partner;
    this.status = status;
  }
}

const PARTNER_RAILS = {
  domestic_bank: ["kr_tax_invoice", "krw_transfer"],
  kr_pg: ["kr_pg_card"],
  triplea: ["partner_fiat_kr", "partner_fiat_global", "stablecoin_partner"],
  stripe: ["usd_card"],
  stripe_hk: ["stripe_hk_stablecoin", "stripe_hk_card"],
  airwallex: ["airwallex_usd"],
  statrys: ["statrys_usd"],
  wire_bank: ["usd_wire_tt"],
};

function sandboxRef(partner, intentId, salt = "") {
  return `${partner}_sbx_${sha256Hex(`${partner}:${intentId}:${salt}`).slice(0, 16)}`;
}

export function createAdapterRegistry({
  mode = "sandbox",
  credentials = {},
  fetchImpl = globalThis.fetch,
  now = () => new Date(),
} = {}) {
  const adapters = new Map();

  for (const [partner, rails] of Object.entries(PARTNER_RAILS)) {
    adapters.set(partner, {
      name: partner,
      rails: rails.slice(),
      supports(railId) {
        return rails.includes(railId);
      },
      configured() {
        if (mode === "sandbox") return true;
        const c = credentials[partner];
        return Boolean(c && c.baseUrl && c.apiKey);
      },
      async createPayment(intent) {
        const rail = railOf(intent.railId);
        if (rail.partner !== partner) {
          throw new PartnerCallError(partner, `rail ${intent.railId} is handled by ${rail.partner}`);
        }
        if (isCryptoRail(rail)) assertRailAllowed(intent.railId, intent);

        if (mode === "sandbox") {
          assertRailAllowed(intent.railId, intent);
          return {
            partner,
            partnerRef: sandboxRef(partner, intent.id),
            status: "requires_payment",
            hostedUrl: `https://sandbox.partner.invalid/${partner}/${intent.id}`,
            at: now().toISOString(),
          };
        }
        if (!this.configured()) throw new PartnerNotConfiguredError(partner);

        const c = credentials[partner];
        const res = await fetchImpl(`${c.baseUrl.replace(/\/+$/, "")}/payments`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${c.apiKey}` },
          body: JSON.stringify({
            rail: intent.railId,
            amount_minor: intent.amountMinor,
            currency: intent.currency,
            settlement_currency: intent.settlementCurrency,
            reference: intent.id,
            payer_region: intent.payerRegion,
            payee_region: intent.payeeRegion,
            invoice_number: intent.invoiceNumber,
          }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new PartnerCallError(partner, body.message || `HTTP ${res.status}`, res.status);
        return {
          partner,
          partnerRef: body.id || body.reference || null,
          status: body.status || "requires_payment",
          hostedUrl: body.hosted_url || null,
          at: now().toISOString(),
        };
      },
      async refund({ intent, amountMinor, actionId }) {
        const rail = railOf(intent.railId);
        if (isCryptoRail(rail)) assertRailAllowed(intent.railId, intent);

        if (mode === "sandbox") {
          return {
            partner,
            partnerRef: sandboxRef(partner, intent.id, `refund:${actionId}`),
            status: "refunded",
            amountMinor,
            at: now().toISOString(),
          };
        }
        if (!this.configured()) throw new PartnerNotConfiguredError(partner);
        const c = credentials[partner];
        const res = await fetchImpl(`${c.baseUrl.replace(/\/+$/, "")}/refunds`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${c.apiKey}` },
          body: JSON.stringify({
            payment_reference: intent.partnerRef || intent.id,
            amount_minor: amountMinor,
            currency: intent.currency,
            reason: intent.refundReason || null,
            approval_id: actionId,
          }),
        });
        const body = await res.json().catch(() => ({}));
        if (!res.ok) throw new PartnerCallError(partner, body.message || `HTTP ${res.status}`, res.status);
        return {
          partner,
          partnerRef: body.id || null,
          status: body.status || "refunded",
          amountMinor,
          at: now().toISOString(),
        };
      },
    });
  }

  return {
    mode,
    list() {
      return [...adapters.values()].map((a) => ({ name: a.name, rails: a.rails.slice(), configured: a.configured() }));
    },
    get(partner) {
      const a = adapters.get(partner);
      if (!a) {
        const err = new Error(`Unknown partner: ${partner}`);
        err.code = "UNKNOWN_PARTNER";
        throw err;
      }
      return a;
    },
    forRail(railId) {
      const rail = railOf(railId);
      return this.get(rail.partner);
    },
    async createPayment(intent) {
      return this.forRail(intent.railId).createPayment(intent);
    },
    async refund(args) {
      return this.forRail(args.intent.railId).refund(args);
    },
  };
}
