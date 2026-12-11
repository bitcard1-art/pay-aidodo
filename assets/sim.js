// 수수료 시뮬레이터 순수 계산 모듈 (DOM 없음).
//
// 규칙은 엔진(`engine/src/routing.js`)과 같다. 다른 점은 화면 표시용으로
// USD 금액만 다루고, 고정 수수료를 USD 로 환산해 더한다는 것뿐이다.
// `engine/test/sim.test.js` 가 엔진 라우팅과 이 모듈의 결과를 대조한다.

import { FEES } from "./fees-data.js";

const RAILS = Object.fromEntries(FEES.rails.map((r) => [r.id, r]));

/** 스테이블코인 정산을 열 수 있는 수취 관할(엔진과 동일). */
export const STABLECOIN_ELIGIBLE = ["US", "HK"];

const PREFERENCE_RAIL = {
  KR: {
    tax_invoice: "kr_tax_invoice",
    transfer: "krw_transfer",
    card: "kr_pg_card",
    wire: "usd_wire_tt",
    stablecoin: "stablecoin_partner",
    partner_fiat: "partner_fiat_kr",
  },
  HK: {
    tax_invoice: "airwallex_usd",
    transfer: "airwallex_usd",
    card: "stripe_hk_card",
    wire: "usd_wire_tt",
    stablecoin: "stripe_hk_stablecoin",
    partner_fiat: "partner_fiat_global",
  },
};

export const LEGACY = {
  lowPct: FEES.legacy.rateLowPct,
  highPct: FEES.legacy.rateHighPct,
  midPct: (FEES.legacy.rateLowPct + FEES.legacy.rateHighPct) / 2,
};

/** AIDODO 오케스트레이션 SaaS 이용료(0.5%). 엔진 `ORCHESTRATION_FEE` 와 같은 값. */
export const ORCHESTRATION_BPS = FEES.orchestration.bps;
export const ORCHESTRATION_PCT = FEES.orchestration.ratePct;

export function entityFor(payeeRegion) {
  return payeeRegion === "KR" ? "KR" : "HK";
}

export function candidateRails({ payerRegion, payeeRegion }) {
  const krParty = payerRegion === "KR" || payeeRegion === "KR";
  const stableAllowed = !krParty && STABLECOIN_ELIGIBLE.includes(payeeRegion);
  if (payeeRegion === "KR") {
    return payerRegion === "KR"
      ? ["kr_tax_invoice", "krw_transfer", "kr_pg_card"]
      : ["partner_fiat_kr", "usd_wire_tt", "usd_card"];
  }
  return stableAllowed
    ? ["statrys_usd", "airwallex_usd", "stripe_hk_stablecoin", "stripe_hk_card", "partner_fiat_global", "usd_wire_tt"]
    : ["statrys_usd", "airwallex_usd", "stripe_hk_card", "partner_fiat_global", "usd_wire_tt"];
}

function feeUsd(railId, amount) {
  const rail = RAILS[railId];
  const fixedUsd = rail.fixed && rail.fixed.USD ? rail.fixed.USD / 100 : 0;
  return Math.round((amount * (rail.ratePct / 100) + fixedUsd) * 100) / 100;
}

/** AIDODO 이용료(USD, 센트 단위 반올림). 엔진은 최소단위 올림이므로 1센트 안에서 같다. */
function orchestrationUsd(amount) {
  return Math.round(amount * (ORCHESTRATION_PCT / 100) * 100) / 100;
}

/**
 * @param {{amount:number, payerRegion:string, payeeRegion:string, methodPreference?:string}} input
 * @returns {{
 *   entity: "KR"|"HK", railId: string, labelKo: string, labelEn: string,
 *   ratePct: number, feeUsd: number, payoutUsd: number,
 *   partnerFeeUsd: number, orchestrationFeeUsd: number,
 *   orchestrationBps: number, orchestrationPct: number,
 *   totalFeeUsd: number, allInRatePct: number, netAfterAllFeesUsd: number,
 *   legacyApplicable: boolean,
 *   legacy: {lowUsd:number, midUsd:number, highUsd:number},
 *   savings: {lowUsd:number, midUsd:number, highUsd:number},
 *   savingsPct: number,
 *   blocked: null | {code: string},
 *   requestedRail: string|null,
 *   alternatives: {railId:string,labelKo:string,labelEn:string,ratePct:number}[]
 * }}
 */
export function quote({ amount, payerRegion, payeeRegion, methodPreference = "auto" }) {
  const value = Math.max(0, Number(amount) || 0);
  const payer = String(payerRegion || "UNKNOWN").toUpperCase();
  const payee = String(payeeRegion || "UNKNOWN").toUpperCase();
  const entity = entityFor(payee);
  let ids = candidateRails({ payerRegion: payer, payeeRegion: payee });
  let blocked = null;
  let requestedRail = null;

  if (methodPreference && methodPreference !== "auto") {
    requestedRail = (PREFERENCE_RAIL[entity] || {})[methodPreference] || null;
    if (requestedRail && !ids.includes(requestedRail)) {
      const isCrypto = RAILS[requestedRail] && RAILS[requestedRail].kind === "crypto";
      blocked = {
        code: isCrypto
          ? payer === "KR" || payee === "KR"
            ? "KR_DIRECT_CRYPTO_BLOCKED"
            : "STABLECOIN_JURISDICTION_REVIEW"
          : "RAIL_NOT_AVAILABLE_FOR_JURISDICTION",
      };
      requestedRail = isCrypto ? requestedRail : requestedRail;
    } else if (requestedRail) {
      ids = [requestedRail, ...ids.filter((id) => id !== requestedRail)];
    }
  }

  const railId = ids[0];
  const rail = RAILS[railId];
  const partnerFee = feeUsd(railId, value);
  const orchestrationFee = orchestrationUsd(value);
  const totalFee = Math.round((partnerFee + orchestrationFee) * 100) / 100;
  const legacyApplicable = !(payer === "KR" && payee === "KR");
  const legacyLow = Math.round(value * (LEGACY.lowPct / 100) * 100) / 100;
  const legacyHigh = Math.round(value * (LEGACY.highPct / 100) * 100) / 100;
  const legacyMid = Math.round(value * (LEGACY.midPct / 100) * 100) / 100;
  const savingsLow = legacyHigh - totalFee;
  const savingsMid = legacyMid - totalFee;
  const savingsHigh = legacyLow - totalFee;

  return {
    entity,
    railId,
    labelKo: rail.labelKo,
    labelEn: rail.labelEn,
    partner: rail.partner,
    settlementCurrency: rail.settlementCurrency,
    settlementEta: rail.settlementEta,
    ratePct: rail.ratePct,
    feeUsd: partnerFee,
    partnerFeeUsd: partnerFee,
    orchestrationFeeUsd: orchestrationFee,
    orchestrationBps: ORCHESTRATION_BPS,
    orchestrationPct: ORCHESTRATION_PCT,
    totalFeeUsd: totalFee,
    allInRatePct: Math.round((rail.ratePct + ORCHESTRATION_PCT) * 100) / 100,
    payoutUsd: value - totalFee,
    netAfterAllFeesUsd: value - totalFee,
    legacyApplicable,
    legacy: { lowUsd: legacyLow, midUsd: legacyMid, highUsd: legacyHigh },
    savings: { lowUsd: savingsLow, midUsd: savingsMid, highUsd: savingsHigh },
    savingsPct: legacyMid > 0 ? (savingsMid / legacyMid) * 100 : 0,
    blocked,
    requestedRail,
    alternatives: ids.slice(1).map((id) => ({
      railId: id,
      labelKo: RAILS[id].labelKo,
      labelEn: RAILS[id].labelEn,
      ratePct: RAILS[id].ratePct,
    })),
  };
}

export { FEES };
