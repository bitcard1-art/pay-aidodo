// 수수료 시뮬레이터 순수 계산 모듈 (DOM 없음).
//
// 규칙은 엔진(`engine/src/routing.js`)과 같다. 다른 점은 화면 표시용으로
// USD 금액만 다루고, 고정 수수료를 USD 로 환산해 더한다는 것뿐이다.
// `engine/test/sim.test.js` 가 엔진 라우팅과 이 모듈의 결과를 대조한다.
//
// 추천 기준(criterion)은 후보 레일의 **정렬만** 바꾼다. 요율·고정비·이용료는
// 엔진 `quoteFee` 와 같은 표(`fees-data.js`)를 쓰므로, 어떤 기준을 골라도
// 숫자는 엔진과 같다. 기본값 `balanced` 는 엔진 라우팅의 후보 1순위와 같다.

import { FEES } from "./fees-data.js";

const RAILS = Object.fromEntries(FEES.rails.map((r) => [r.id, r]));

/** 스테이블코인 정산을 열 수 있는 수취 관할(엔진과 동일). */
export const STABLECOIN_ELIGIBLE = ["US", "HK"];

/**
 * 추천 기준 — 화면의 「추천 기준」 선택값.
 *   balanced : 엔진 후보 순서 그대로 (기본: D+1·원화 균형)
 *   cheapest : 총비용(파트너 원가 + AIDODO 이용료)이 가장 낮은 레일
 *   fastest  : 목표 도착일(settlementDays)이 가장 짧은 레일
 *   krw      : 원화(KRW)로 입금되는 레일 우선 — 없으면 기본 순서
 */
export const CRITERIA = Object.freeze(["balanced", "cheapest", "fastest", "krw"]);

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

function round2(n) {
  return Math.round(n * 100) / 100;
}

/** 레일의 USD 고정 수수료(달러). 예: 외국환은행 T/T $30. */
function fixedUsdOf(rail) {
  return rail && rail.fixed && rail.fixed.USD ? rail.fixed.USD / 100 : 0;
}

function feeUsd(railId, amount) {
  const rail = RAILS[railId];
  return round2(amount * (rail.ratePct / 100) + fixedUsdOf(rail));
}

/** AIDODO 이용료(USD, 센트 단위 반올림). 엔진은 최소단위 올림이므로 1센트 안에서 같다. */
function orchestrationUsd(amount) {
  return round2(amount * (ORCHESTRATION_PCT / 100));
}

/** 한 레일로 보냈을 때의 총비용(파트너 원가 + AIDODO 이용료). */
function totalUsdFor(railId, amount) {
  return round2(feeUsd(railId, amount) + orchestrationUsd(amount));
}

/** 목표 도착일(일). 값이 없으면 가장 느린 것으로 본다. */
function daysOf(railId) {
  const d = RAILS[railId] && RAILS[railId].settlementDays;
  return typeof d === "number" && isFinite(d) ? d : 99;
}

/**
 * 후보 레일을 추천 기준에 맞게 정렬한다(원래 배열은 건드리지 않는다).
 * 동점이면 원래 후보 순서(엔진 순서)를 지킨다.
 */
export function rankRails(ids, criterion, amount) {
  const base = ids.map((id, i) => ({ id, i }));
  const list = Array.isArray(ids) ? base.slice() : [];
  if (criterion === "cheapest") {
    list.sort((a, b) => totalUsdFor(a.id, amount) - totalUsdFor(b.id, amount) || a.i - b.i);
  } else if (criterion === "fastest") {
    list.sort(
      (a, b) =>
        daysOf(a.id) - daysOf(b.id) ||
        totalUsdFor(a.id, amount) - totalUsdFor(b.id, amount) ||
        a.i - b.i
    );
  } else if (criterion === "krw") {
    list.sort((a, b) => {
      const ka = RAILS[a.id].settlementCurrency === "KRW" ? 0 : 1;
      const kb = RAILS[b.id].settlementCurrency === "KRW" ? 0 : 1;
      return ka - kb || a.i - b.i;
    });
  }
  return list.map((x) => x.id);
}

/**
 * @param {{amount:number, payerRegion:string, payeeRegion:string,
 *          methodPreference?:string, criterion?:string}} input
 * @returns {{
 *   entity: "KR"|"HK", railId: string, labelKo: string, labelEn: string,
 *   ratePct: number, fixedUsd: number, feeUsd: number, payoutUsd: number,
 *   partnerFeeUsd: number, orchestrationFeeUsd: number,
 *   partnerPayoutUsd: number, netAfterOrchestrationUsd: number,
 *   orchestrationBps: number, orchestrationPct: number,
 *   totalFeeUsd: number, allInRatePct: number, netAfterAllFeesUsd: number,
 *   settlementCurrency: string, settlementEta: string, settlementDays: number,
 *   criterion: string, reasonKey: string, pinned: boolean,
 *   cheapest: {railId:string,totalFeeUsd:number},
 *   fastest: {railId:string,settlementDays:number},
 *   legacyApplicable: boolean,
 *   legacy: {lowUsd:number, midUsd:number, highUsd:number},
 *   savings: {lowUsd:number, midUsd:number, highUsd:number},
 *   savingsPct: number,
 *   blocked: null | {code: string},
 *   requestedRail: string|null,
 *   alternatives: {railId:string,labelKo:string,labelEn:string,ratePct:number}[]
 * }}
 */
export function quote({ amount, payerRegion, payeeRegion, methodPreference = "auto", criterion = "balanced" }) {
  const value = Math.max(0, Number(amount) || 0);
  const payer = String(payerRegion || "UNKNOWN").toUpperCase();
  const payee = String(payeeRegion || "UNKNOWN").toUpperCase();
  const entity = entityFor(payee);
  const crit = CRITERIA.includes(criterion) ? criterion : "balanced";
  let ids = candidateRails({ payerRegion: payer, payeeRegion: payee });
  let blocked = null;
  let requestedRail = null;
  let pinned = false;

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
    } else if (requestedRail) {
      ids = [requestedRail, ...ids.filter((id) => id !== requestedRail)];
      pinned = true;
    }
  }

  // 기준에 따른 정렬은 사용자가 결제수단을 직접 고르지 않았을 때만 적용한다.
  const ordered = pinned ? ids : rankRails(ids, crit, value);
  const railId = ordered[0];
  const rail = RAILS[railId];
  const partnerFee = feeUsd(railId, value);
  const orchestrationFee = orchestrationUsd(value);
  const totalFee = round2(partnerFee + orchestrationFee);
  const partnerPayout = round2(value - partnerFee);
  const netAfterOrchestration = round2(partnerPayout - orchestrationFee);
  const legacyApplicable = !(payer === "KR" && payee === "KR");
  const legacyLow = round2(value * (LEGACY.lowPct / 100));
  const legacyHigh = round2(value * (LEGACY.highPct / 100));
  const legacyMid = round2(value * (LEGACY.midPct / 100));
  const savingsLow = round2(legacyHigh - totalFee);
  const savingsMid = round2(legacyMid - totalFee);
  const savingsHigh = round2(legacyLow - totalFee);

  const cheapestId = rankRails(ids, "cheapest", value)[0];
  const fastestId = rankRails(ids, "fastest", value)[0];

  /* 왜 이 경로인지 — 화면이 문장으로 풀어 쓰는 키. `manual` 은 직접 고른 경우. */
  let reasonKey = "balanced";
  if (pinned) reasonKey = "manual";
  else if (crit === "cheapest") reasonKey = "cheapest";
  else if (crit === "fastest") reasonKey = "fastest";
  else if (crit === "krw") reasonKey = rail.settlementCurrency === "KRW" ? "krw" : "krwFallback";

  return {
    entity,
    railId,
    labelKo: rail.labelKo,
    labelEn: rail.labelEn,
    partner: rail.partner,
    settlementCurrency: rail.settlementCurrency,
    settlementEta: rail.settlementEta,
    settlementEtaEn: rail.settlementEtaEn || rail.settlementEta,
    settlementDays: daysOf(railId),
    ratePct: rail.ratePct,
    fixedUsd: fixedUsdOf(rail),
    feeUsd: partnerFee,
    partnerFeeUsd: partnerFee,
    orchestrationFeeUsd: orchestrationFee,
    orchestrationBps: ORCHESTRATION_BPS,
    orchestrationPct: ORCHESTRATION_PCT,
    totalFeeUsd: totalFee,
    allInRatePct: round2(rail.ratePct + ORCHESTRATION_PCT),
    /* 파트너가 자기 원가만 빼고 실제로 입금하는 금액 */
    partnerPayoutUsd: partnerPayout,
    /* 월말 이용료까지 낸 뒤 남는 금액 (이용료는 자금에서 차감되지 않고 별도 청구) */
    netAfterOrchestrationUsd: netAfterOrchestration,
    /* 하위 호환: 엔진 테스트·기존 코드가 쓰는 이름 */
    payoutUsd: netAfterOrchestration,
    netAfterAllFeesUsd: netAfterOrchestration,
    criterion: crit,
    reasonKey,
    pinned,
    cheapest: { railId: cheapestId, totalFeeUsd: totalUsdFor(cheapestId, value) },
    fastest: { railId: fastestId, settlementDays: daysOf(fastestId) },
    legacyApplicable,
    legacy: { lowUsd: legacyLow, midUsd: legacyMid, highUsd: legacyHigh },
    savings: { lowUsd: savingsLow, midUsd: savingsMid, highUsd: savingsHigh },
    savingsPct: legacyMid > 0 ? (savingsMid / legacyMid) * 100 : 0,
    blocked,
    requestedRail,
    alternatives: ordered.slice(1).map((id) => ({
      railId: id,
      labelKo: RAILS[id].labelKo,
      labelEn: RAILS[id].labelEn,
      ratePct: RAILS[id].ratePct,
    })),
  };
}

export { FEES };
