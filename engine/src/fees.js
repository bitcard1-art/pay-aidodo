// 결제 레일 카탈로그와 수수료표.
//
// 이 파일이 단일 기준(canonical)이다. 사이트(`assets/fees.json`)는
// `npm run sync-fees` 로 이 표를 내보내고, `test/fees.test.js` 가 둘이
// 어긋나지 않았는지 검사한다.
//
// 요율은 "추정·제안" 값이다. 실제 수수료는 인허가 파트너(Triple-A, Stripe,
// 국내 PG, 외국환은행)와의 계약 조건으로 확정된다. 금액 단위는 money.js 규칙.

import { bpsOf, isSupportedCurrency, currencyOf } from "./money.js";

// AIDODO 오케스트레이션 SaaS 이용료 — 파트너 원가(RAILS[].rateBps)와 별도로 부과한다.
//
// AIDODO 는 비수탁(VASP·PG·외국환업자 아님)이므로 고객 자금에서 직접 차감하지 않는다.
// 결제·정산은 인허가 파트너가 자기 명의로 수행하고, AIDODO 는 정산 완료 건을 기준으로
// 이용료를 월말 인보이스로 별도 발행·청구한다(orchestrationBilling = "monthly_invoice").
// 사이트 계산기·요금표는 "파트너 원가 + AIDODO 0.5%" 두 줄로 나누어 보여 준다.
export const ORCHESTRATION_FEE = {
  bps: 50,
  ratePct: 0.5,
  billing: "monthly_invoice",
  basisKo: "정산 완료 건 기준 · 월말 인보이스 별도 청구",
  basisEn: "Per settled transaction · invoiced monthly, separately from partner fees",
};

export const LEGACY_BENCHMARK = {
  id: "legacy_card_wire",
  labelKo: "기존 해외 카드·송금(VATM·스프레드 포함)",
  labelEn: "Legacy international card / wire (incl. FX spread)",
  rateLowBps: 350,
  rateHighBps: 450,
};

/**
 * AI 에이전트 초소액 결제 레일 (x402 · Circle Nanopayments).
 *
 * B2B 월말 인보이스 정산(ORCHESTRATION_FEE 0.5%)과 나란히 서는 두 번째 레일이다.
 * 건당 $0.001~$1 규모의 API 호출·예약·검증을 결제 시점에 정산하므로, 건당
 * 고정수수료가 붙는 카드(PG)로는 성립하지 않는 구간을 담당한다.
 *
 * 아래 값은 각 사업자가 공개한 표시 가격(2026-12 확인)이며, 이 저장소의 다른
 * 요율과 마찬가지로 제안·추정치다. 실제 비용은 계약 조건으로 확정된다.
 *  - x402 / CDP Facilitator: 월 1,000건 온체인 정산 무료, 이후 건당 $0.001.
 *    facilitator-managed batch-settlement 는 바우처당 $0.0001. 가스비는 facilitator 부담.
 *  - Circle Gateway Nanopayments: 배치 정산, 가스비 0, 건당 수수료 0, 최소 $0.000001.
 *  - 카드: 2.9% + $0.30. 건당 $0.30 고정수수료 때문에 단가 $0.31 미만은 정산액이 0 이하다.
 *
 * 대한민국이 당사자인 거래에는 이 레일을 열지 않는다(KR_DIRECT_CRYPTO_BLOCKED).
 * 국내 사업자는 선불 충전 크레딧에서 차감하고 월말 0.5% 인보이스로 정산한다.
 * crypto 레일이므로 정산 엔티티는 홍콩 법인(HK)이다.
 */
export const MICROPAYMENT = {
  entity: "HK",
  card: { ratePct: 2.9, fixedUsd: 0.3 },
  domesticCardRatePct: 2.2,
  x402: {
    id: "x402_cdp",
    labelKo: "x402 — HTTP 402 · USDC (Base · Solana)",
    labelEn: "x402 — HTTP 402 · USDC (Base · Solana)",
    freeTxPerMonth: 1000,
    feePerTxUsd: 0.001,
    batchFeePerVoucherUsd: 0.0001,
    minUnitUsd: 0.001,
    gasPaidBy: "facilitator",
    networks: ["Base", "Solana", "Polygon", "Arbitrum", "World"],
  },
  gateway: {
    id: "circle_gateway_nanopayments",
    labelKo: "Circle Nanopayments — 배치 정산 · 가스비 0",
    labelEn: "Circle Nanopayments — batched settlement · no gas",
    feePerTxUsd: 0,
    gasUsd: 0,
    minUnitUsd: 0.000001,
    settlement: "batched",
  },
  orchestration: {
    ratePct: ORCHESTRATION_FEE.ratePct,
    minMonthlyUsd: 1,
    basis: "monthly_aggregate",
  },
  simulator: {
    unitMinUsd: 0.001,
    unitMaxUsd: 1,
    unitStepUsd: 0.001,
    callsMin: 1000,
    callsMax: 1000000,
    callsStep: 1000,
  },
  entitySplit: {
    guard: "KR_DIRECT_CRYPTO_BLOCKED",
    overseasRail: "hk_x402",
    domesticRail: "kr_prepaid_credit",
  },
};

/**
 * kind:
 *   - "fiat"   : 법정화폐 정산 (은행·PG·인허가 파트너)
 *   - "crypto" : 스테이블코인 직접 수취(온체인 지갑)
 *
 * entity: 이 레일을 운영하는 AIDODO 정산 엔티티 (KR · HK · ANY). entities.js 참고.
 *   KR — 국내 거래와 국내 수취인 원화 정산
 *   HK — 해외↔해외 거래의 Stripe Hong Kong 카드·스테이블코인→USD/HKD, Airwallex·Statrys
 *
 * crypto 레일은 대한민국이 당사자인 거래에서 라우터가 절대 선택하지 않는다
 * (routing.js 의 KR_DIRECT_CRYPTO_BLOCKED 참고).
 */
export const RAILS = {
  kr_tax_invoice: {
    id: "kr_tax_invoice",
    kind: "fiat",
    entity: "KR",
    labelKo: "세금계산서 발행 + 원화 계좌이체",
    labelEn: "Korean tax invoice + KRW bank transfer",
    partner: "domestic_bank",
    settlementCurrency: "KRW",
    settlementEta: "D+0 ~ D+3 (외상 조건)",
    settlementEtaEn: "D+0 – D+3 (credit terms)",
    settlementDays: 1.5, // 목표 도착일(일) — 빠른 정산 기준 정렬용. 추정치
    payerRegions: ["KR"],
    payeeRegions: ["KR"],
    rateBps: 0,
    fixed: { KRW: 0 },
  },
  krw_transfer: {
    id: "krw_transfer",
    kind: "fiat",
    entity: "KR",
    labelKo: "원화 계좌이체 (국내)",
    labelEn: "KRW bank transfer (domestic)",
    partner: "domestic_bank",
    settlementCurrency: "KRW",
    settlementEta: "D+0",
    settlementEtaEn: "D+0",
    settlementDays: 0, // 목표 도착일(일) — 빠른 정산 기준 정렬용. 추정치
    payerRegions: ["KR"],
    payeeRegions: ["KR"],
    rateBps: 30,
    fixed: { KRW: 0 },
  },
  kr_pg_card: {
    id: "kr_pg_card",
    kind: "fiat",
    entity: "KR",
    labelKo: "국내 정식 PG 카드 결제",
    labelEn: "Licensed Korean PG card payment",
    partner: "kr_pg",
    settlementCurrency: "KRW",
    settlementEta: "D+2 ~ D+5",
    settlementEtaEn: "D+2 – D+5",
    settlementDays: 3.5, // 목표 도착일(일) — 빠른 정산 기준 정렬용. 추정치
    payerRegions: ["KR"],
    payeeRegions: ["KR"],
    rateBps: 220,
    fixed: { KRW: 0 },
  },
  partner_fiat_kr: {
    id: "partner_fiat_kr",
    kind: "fiat",
    entity: "KR",
    labelKo: "인허가 파트너 법정화폐 정산 → 원화 입금 (D+1)",
    labelEn: "Licensed partner fiat settlement → KRW payout (D+1)",
    partner: "triplea",
    settlementCurrency: "KRW",
    settlementEta: "D+1",
    settlementEtaEn: "D+1",
    settlementDays: 1, // 목표 도착일(일) — 빠른 정산 기준 정렬용. 추정치
    payerRegions: ["*"],
    payeeRegions: ["KR"],
    // 해외 바이어가 USD/현지통화로 결제 → 파트너가 오프램프·환전 → 외국환은행 계좌로 원화 입금.
    // rateBps 는 파트너 원가만. AIDODO 0.5%(ORCHESTRATION_FEE)를 더해 고객 총 2.0%.
    rateBps: 150,
    fixed: { KRW: 0, USD: 0 },
  },
  usd_wire_tt: {
    id: "usd_wire_tt",
    kind: "fiat",
    entity: "ANY",
    labelKo: "외국환은행 T/T 송금 (USD)",
    labelEn: "Foreign-exchange bank T/T wire (USD)",
    partner: "wire_bank",
    settlementCurrency: "USD",
    settlementEta: "1 ~ 3 영업일",
    settlementEtaEn: "1–3 business days",
    settlementDays: 2, // 목표 도착일(일) — 빠른 정산 기준 정렬용. 추정치
    payerRegions: ["*"],
    payeeRegions: ["*"],
    rateBps: 90,
    fixed: { USD: 3000, KRW: 0 },
  },
  usd_card: {
    id: "usd_card",
    kind: "fiat",
    entity: "ANY",
    labelKo: "해외 카드 결제 (USD)",
    labelEn: "International card payment (USD)",
    partner: "stripe",
    settlementCurrency: "USD",
    settlementEta: "D+2 ~ D+7",
    settlementEtaEn: "D+2 – D+7",
    settlementDays: 4.5, // 목표 도착일(일) — 빠른 정산 기준 정렬용. 추정치
    payerRegions: ["*"],
    payeeRegions: ["*"],
    rateBps: 390,
    fixed: { USD: 0 },
  },
  partner_fiat_global: {
    id: "partner_fiat_global",
    kind: "fiat",
    entity: "ANY",
    labelKo: "인허가 파트너 법정화폐 정산 (해외 법인 간, USD)",
    labelEn: "Licensed partner fiat settlement (overseas-to-overseas, USD)",
    partner: "triplea",
    settlementCurrency: "USD",
    settlementEta: "D+0 ~ D+1",
    settlementEtaEn: "D+0 – D+1",
    settlementDays: 0.5, // 목표 도착일(일) — 빠른 정산 기준 정렬용. 추정치
    payerRegions: ["*"],
    payeeRegions: ["*"],
    // 파트너 원가 1.5% + AIDODO 0.5% = 고객 총 2.0%.
    rateBps: 150,
    fixed: { USD: 0 },
  },
  stripe_hk_stablecoin: {
    id: "stripe_hk_stablecoin",
    kind: "crypto",
    entity: "HK",
    labelKo: "USDC/USDT → USD/HKD 정산 (Stripe Hong Kong 경유)",
    labelEn: "USDC/USDT → USD/HKD settlement via Stripe Hong Kong",
    partner: "stripe_hk",
    settlementCurrency: "USD",
    settlementEta: "수분 ~ D+1",
    settlementEtaEn: "Minutes – D+1",
    settlementDays: 0.25, // 목표 도착일(일) — 빠른 정산 기준 정렬용. 추정치
    payerRegions: ["*"],
    payeeRegions: ["*"],
    rateBps: 110,
    fixed: { USD: 0, USDC: 0, USDT: 0, HKD: 0 },
  },
  stripe_hk_card: {
    id: "stripe_hk_card",
    kind: "fiat",
    entity: "HK",
    labelKo: "글로벌 카드 결제 → USD/HKD 정산 (Stripe Hong Kong)",
    labelEn: "Global card payment → USD/HKD settlement (Stripe Hong Kong)",
    partner: "stripe_hk",
    settlementCurrency: "USD",
    settlementEta: "D+2 ~ D+7",
    settlementEtaEn: "D+2 – D+7",
    settlementDays: 4.5, // 목표 도착일(일) — 빠른 정산 기준 정렬용. 추정치
    payerRegions: ["*"],
    payeeRegions: ["*"],
    rateBps: 350,
    fixed: { USD: 0, HKD: 0 },
  },
  airwallex_usd: {
    id: "airwallex_usd",
    kind: "fiat",
    entity: "HK",
    labelKo: "Airwallex 달러 수취 계좌 (USD)",
    labelEn: "Airwallex USD receiving account",
    partner: "airwallex",
    settlementCurrency: "USD",
    settlementEta: "D+1 ~ D+2",
    settlementEtaEn: "D+1 – D+2",
    settlementDays: 1.5, // 목표 도착일(일) — 빠른 정산 기준 정렬용. 추정치
    payerRegions: ["*"],
    payeeRegions: ["*"],
    rateBps: 100,
    fixed: { USD: 0 },
  },
  statrys_usd: {
    id: "statrys_usd",
    kind: "fiat",
    entity: "HK",
    labelKo: "Statrys 달러 수취 계좌 (USD)",
    labelEn: "Statrys USD receiving account",
    partner: "statrys",
    settlementCurrency: "USD",
    settlementEta: "D+1 ~ D+2",
    settlementEtaEn: "D+1 – D+2",
    settlementDays: 1.5, // 목표 도착일(일) — 빠른 정산 기준 정렬용. 추정치
    payerRegions: ["*"],
    payeeRegions: ["*"],
    rateBps: 85,
    fixed: { USD: 0 },
  },
  stablecoin_partner: {
    id: "stablecoin_partner",
    kind: "crypto",
    entity: "ANY",
    labelKo: "USDC/USDT (Polygon · Base · Solana) — 인허가 파트너 경유",
    labelEn: "USDC/USDT (Polygon · Base · Solana) via licensed partner",
    partner: "triplea",
    settlementCurrency: "USDC",
    settlementEta: "수분 내",
    settlementEtaEn: "Within minutes",
    settlementDays: 0.1, // 목표 도착일(일) — 빠른 정산 기준 정렬용. 추정치
    payerRegions: ["*"],
    payeeRegions: ["*"],
    rateBps: 125,
    fixed: { USD: 0, USDC: 0, USDT: 0 },
  },
};

export const RAIL_IDS = Object.keys(RAILS);

export function railOf(railId) {
  const rail = RAILS[railId];
  if (!rail) {
    const err = new Error(`Unknown rail: ${railId}`);
    err.code = "UNKNOWN_RAIL";
    throw err;
  }
  return rail;
}

/** AIDODO 오케스트레이션 이용료(최소단위 정수). */
export function orchestrationFee(amountMinor) {
  return bpsOf(amountMinor, ORCHESTRATION_FEE.bps);
}

/**
 * 파트너 정산 한 건의 수수료(최소단위 정수).
 *
 * partnerFeeMinor 는 인허가 파트너가 떼는 원가이고, orchestrationFeeMinor 는
 * AIDODO 가 월말 인보이스로 따로 청구하는 이용료다. totalFeeMinor 가 고객이
 * 실제로 부담하는 합계다. `feeMinor` 는 파트너 원가의 옛 이름(하위 호환).
 */
export function quoteFee(railId, amountMinor, currency) {
  const rail = railOf(railId);
  if (!isSupportedCurrency(currency)) currencyOf(currency); // throws with code
  const c = currencyOf(currency);
  const fixed = rail.fixed[c.code] || 0;
  const partnerFeeMinor = bpsOf(amountMinor, rail.rateBps) + fixed;
  const orchestrationFeeMinor = orchestrationFee(amountMinor);
  return {
    railId: rail.id,
    rateBps: rail.rateBps,
    ratePct: rail.rateBps / 100,
    variableMinor: bpsOf(amountMinor, rail.rateBps),
    fixedMinor: fixed,
    partnerFeeMinor,
    feeMinor: partnerFeeMinor,
    orchestration_fee_bps: ORCHESTRATION_FEE.bps,
    aidodo_saas_fee_rate: ORCHESTRATION_FEE.bps / 10000,
    orchestrationFeeMinor,
    totalFeeMinor: partnerFeeMinor + orchestrationFeeMinor,
    totalRatePct: rail.rateBps / 100 + ORCHESTRATION_FEE.ratePct,
    currency: c.code,
  };
}

/** 레일 카탈로그를 사이트가 읽을 수 있는 JSON 으로. */
export function exportFeeTable() {
  return {
    generatedFrom: "engine/src/fees.js",
    note:
      "요율은 제안·추정치입니다. 실제 수수료는 인허가 파트너(Triple-A, Stripe, 국내 PG, 외국환은행) 계약 조건으로 확정됩니다.",
    noteEn:
      "Rates are indicative. Final pricing is set by the licensed partner contract (Triple-A, Stripe, Korean PG, foreign-exchange bank).",
    orchestration: {
      bps: ORCHESTRATION_FEE.bps,
      ratePct: ORCHESTRATION_FEE.ratePct,
      billing: ORCHESTRATION_FEE.billing,
      labelKo: "AIDODO 오케스트레이션 SaaS 이용료",
      labelEn: "AIDODO orchestration SaaS fee",
      basisKo: ORCHESTRATION_FEE.basisKo,
      basisEn: ORCHESTRATION_FEE.basisEn,
    },
    legacy: {
      id: LEGACY_BENCHMARK.id,
      labelKo: LEGACY_BENCHMARK.labelKo,
      labelEn: LEGACY_BENCHMARK.labelEn,
      rateLowPct: LEGACY_BENCHMARK.rateLowBps / 100,
      rateHighPct: LEGACY_BENCHMARK.rateHighBps / 100,
    },
    rails: RAIL_IDS.map((id) => {
      const r = RAILS[id];
      return {
        id: r.id,
        kind: r.kind,
        entity: r.entity,
        labelKo: r.labelKo,
        labelEn: r.labelEn,
        partner: r.partner,
        settlementCurrency: r.settlementCurrency,
        settlementEta: r.settlementEta,
        settlementEtaEn: r.settlementEtaEn,
        settlementDays: r.settlementDays,
        ratePct: r.rateBps / 100,
        allInRatePct: r.rateBps / 100 + ORCHESTRATION_FEE.ratePct,
        fixed: r.fixed,
        payerRegions: r.payerRegions,
        payeeRegions: r.payeeRegions,
      };
    }),
    limits: {
      simulatorMinUsd: 1000,
      simulatorMaxUsd: 500000,
      minChargeMinorUsd: 100,
    },
    micropayments: {
      ...MICROPAYMENT,
      noteKo:
        "x402·Circle Nanopayments 요율은 사업자 공개 표시 가격(2026-12)이며 제안·추정치입니다. 국내 사업자는 초소액 USDC 직접 수취 대신 선불 충전 크레딧·월말 0.5% 정산으로 분기합니다.",
      noteEn:
        "x402 and Circle Nanopayments rates are the providers' published list prices (checked 2026-12) and are indicative. A Korean payee is routed to prepaid credits and the monthly 0.5% settlement instead of direct USDC receipt.",
    },
  };
}
