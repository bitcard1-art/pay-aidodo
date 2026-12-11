// AI 에이전트 초소액 결제(x402 · Circle Nanopayments) 계산 모듈 (DOM 없음).
//
// 단가 × 월 호출 건수로 세 레일의 월 비용을 나란히 계산한다.
//   카드(2.9% + $0.30) · x402(월 1,000건 무료 → 건당 $0.001) · Circle Nanopayments(배치·가스비 0)
//
// 요율은 engine/src/fees.js 의 MICROPAYMENT 표(단일 기준)를 그대로 읽는다.
// `engine/test/micro.test.js` 가 이 모듈과 엔진 표를 대조한다.
//
// 법적 가드: 수취 주체가 국내 사업자(KR)면 초소액 USDC 직접 수취를 열지 않는다
// (KR_DIRECT_CRYPTO_BLOCKED). 그 경우 선불 충전 크레딧으로 차감하고 월말
// 0.5%(최소 월 $1) 인보이스로 정산하는 경로로 계산한다.

import { FEES } from "./fees-data.js";

const M = FEES.micropayments;

const RAILS = Object.fromEntries(FEES.rails.map((r) => [r.id, r]));

export const MICRO = {
  entity: M.entity,
  card: M.card,
  domesticCardRatePct: M.domesticCardRatePct,
  x402: M.x402,
  gateway: M.gateway,
  orchestration: M.orchestration,
  simulator: M.simulator,
  entitySplit: M.entitySplit,
  /** 카드로 정산액이 0 이하가 되는 단가 경계: $0.30 / (1 − 2.9%) = $0.3089 → $0.31. */
  cardMinUnitUsd: Math.ceil((M.card.fixedUsd / (1 - M.card.ratePct / 100)) * 1000) / 1000,
};

function clamp(n, lo, hi) {
  const v = Number(n);
  if (!Number.isFinite(v)) return lo;
  return Math.min(hi, Math.max(lo, v));
}

/** 센트 아래 금액까지 보이도록 소수 6자리에서 반올림한다(표시용). */
function r6(n) {
  return Math.round(n * 1e6) / 1e6;
}

function r2(n) {
  return Math.round(n * 100) / 100;
}

export function normalizeMicroInput({ unitUsd, callsPerMonth } = {}) {
  const s = M.simulator;
  const unit = clamp(unitUsd, s.unitMinUsd, s.unitMaxUsd);
  const calls = Math.round(clamp(callsPerMonth, s.callsMin, s.callsMax));
  return { unitUsd: r6(unit), calls };
}

function x402Cost(calls) {
  const free = Math.min(calls, M.x402.freeTxPerMonth);
  const billable = Math.max(0, calls - free);
  return { freeCalls: free, billableCalls: billable, feeUsd: r6(billable * M.x402.feePerTxUsd) };
}

function cardCost(unit, calls, entity) {
  const ratePct = entity === "KR" ? M.domesticCardRatePct : M.card.ratePct;
  const fixed = entity === "KR" ? 0 : M.card.fixedUsd;
  const perTx = unit * (ratePct / 100) + fixed;
  return { ratePct, fixedUsd: fixed, perTxUsd: r6(perTx), feeUsd: r6(perTx * calls) };
}

/**
 * @param {{unitUsd:number, callsPerMonth:number, rail?:\"x402\"|\"gateway\"|\"card\", payeeEntity?:\"HK\"|\"KR\"}} input
 * @returns {{
 *   entity:"HK"|"KR", payeeEntity:string, requestedRail:string, effectiveRail:string,
 *   unitUsd:number, calls:number, grossUsd:number,
 *   railLabelKo:string, railLabelEn:string, railMetaKo:string, railMetaEn:string,
 *   railFeeUsd:number, railFeePerTxUsd:number, railFeeRatePct:number,
 *   orchFeeUsd:number, orchRatePct:number, orchMinMonthlyUsd:number,
 *   totalFeeUsd:number, netUsd:number,
 *   card:{feeUsd:number, perTxUsd:number, ratePct:number, fixedUsd:number, netUsd:number, viable:boolean},
 *   x402:{freeCalls:number, billableCalls:number, feeUsd:number, perTxUsd:number, minUnitUsd:number},
 *   nano:{feeUsd:number, perTxUsd:number, gasUsd:number, minUnitUsd:number},
 *   savingsUsd:number, savingsPct:number, cardMinUnitUsd:number,
 *   blocked:null|{code:string}
 * }}
 */
export function microQuote({ unitUsd, callsPerMonth, rail = "x402", payeeEntity = "HK" } = {}) {
  const { unitUsd: unit, calls } = normalizeMicroInput({ unitUsd, callsPerMonth });
  const payee = String(payeeEntity || "HK").toUpperCase() === "KR" ? "KR" : "HK";
  const entity = payee;
  const requested = ["x402", "gateway", "card"].includes(rail) ? rail : "x402";
  const grossUsd = r2(unit * calls);

  const card = cardCost(unit, calls, entity);
  const x402 = x402Cost(calls);
  const nano = { feeUsd: 0, perTxUsd: M.gateway.feePerTxUsd, gasUsd: M.gateway.gasUsd, minUnitUsd: M.gateway.minUnitUsd };

  // 수취 주체가 국내 사업자면 crypto 레일은 열지 않는다.
  const blocked = payee === "KR" && requested !== "card" ? { code: M.entitySplit.guard } : null;
  const effectiveRail = payee === "KR" ? (requested === "card" ? "card" : "kr_prepaid") : requested;

  let railFeeUsd = 0;
  let railFeePerTxUsd = 0;
  let railLabelKo = "";
  let railLabelEn = "";
  let railMetaKo = "";
  let railMetaEn = "";

  if (effectiveRail === "card") {
    railFeeUsd = card.feeUsd;
    railFeePerTxUsd = card.perTxUsd;
    railLabelKo = `카드 결제 · ${card.ratePct}%${card.fixedUsd ? ` + $${card.fixedUsd.toFixed(2)}` : ""}`;
    railLabelEn = `Card payment · ${card.ratePct}%${card.fixedUsd ? ` + $${card.fixedUsd.toFixed(2)}` : ""}`;
    railMetaKo = payee === "KR" ? "국내 정식 PG · 원화 정산" : "해외 카드 · USD 정산";
    railMetaEn = payee === "KR" ? "Licensed Korean PG · KRW settlement" : "International card · USD settlement";
  } else if (effectiveRail === "x402") {
    railFeeUsd = x402.feeUsd;
    railFeePerTxUsd = x402.billableCalls ? M.x402.feePerTxUsd : 0;
    railLabelKo = M.x402.labelKo;
    railLabelEn = M.x402.labelEn;
    railMetaKo = `월 ${M.x402.freeTxPerMonth.toLocaleString("en-US")}건 무료 · 이후 건당 $${M.x402.feePerTxUsd} · 가스비 facilitator 부담`;
    railMetaEn = `${M.x402.freeTxPerMonth.toLocaleString("en-US")} free per month · then $${M.x402.feePerTxUsd} per settlement · gas paid by the facilitator`;
  } else if (effectiveRail === "gateway") {
    railFeeUsd = nano.feeUsd;
    railFeePerTxUsd = 0;
    railLabelKo = M.gateway.labelKo;
    railLabelEn = M.gateway.labelEn;
    railMetaKo = `배치 정산 · 건당 수수료 $0 · 가스비 $0 · 최소 $${M.gateway.minUnitUsd}`;
    railMetaEn = `Batched settlement · $0 per payment · $0 gas · minimum $${M.gateway.minUnitUsd}`;
  } else {
    // 국내 사업자: 선불 충전 크레딧에서 차감, 건당 온체인 비용 없음.
    railFeeUsd = 0;
    railFeePerTxUsd = 0;
    railLabelKo = "국내 사업자 — 선불 충전 크레딧 차감";
    railLabelEn = "Korean business — prepaid credit drawdown";
    railMetaKo = "초소액 USDC 직접 수취 대신 충전 잔액에서 차감 · 월말 0.5% 인보이스 정산";
    railMetaEn = "Drawn from a prepaid balance instead of direct USDC receipt · settled monthly at 0.5%";
  }

  const orchRatePct = M.orchestration.ratePct;
  const orchFeeUsd = r2(Math.max((grossUsd * orchRatePct) / 100, M.orchestration.minMonthlyUsd));
  const totalFeeUsd = r2(railFeeUsd + orchFeeUsd);
  const netUsd = r2(grossUsd - totalFeeUsd);
  const savingsUsd = r2(card.feeUsd - totalFeeUsd);
  const savingsPct = card.feeUsd > 0 ? (savingsUsd / card.feeUsd) * 100 : 0;
  const railFeeRatePct = grossUsd > 0 ? (railFeeUsd / grossUsd) * 100 : 0;

  return {
    entity,
    payeeEntity: payee,
    requestedRail: requested,
    effectiveRail,
    unitUsd: unit,
    calls,
    grossUsd,
    railLabelKo,
    railLabelEn,
    railMetaKo,
    railMetaEn,
    railFeeUsd: r6(railFeeUsd),
    railFeePerTxUsd,
    railFeeRatePct: Math.round(railFeeRatePct * 10000) / 10000,
    orchFeeUsd,
    orchRatePct,
    orchMinMonthlyUsd: M.orchestration.minMonthlyUsd,
    totalFeeUsd,
    netUsd,
    card: { ...card, netUsd: r2(grossUsd - card.feeUsd), viable: card.perTxUsd < unit },
    x402: { ...x402, perTxUsd: M.x402.feePerTxUsd, minUnitUsd: M.x402.minUnitUsd },
    nano,
    savingsUsd,
    savingsPct: Math.round(savingsPct * 10) / 10,
    cardMinUnitUsd: MICRO.cardMinUnitUsd,
    blocked,
  };
}

export { FEES };
