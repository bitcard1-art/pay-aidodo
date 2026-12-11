// 결제 레일 카탈로그와 수수료표.
//
// 이 파일이 단일 기준(canonical)이다. 사이트(`assets/fees.json`)는
// `npm run sync-fees` 로 이 표를 내보내고, `test/fees.test.js` 가 둘이
// 어긋나지 않았는지 검사한다.
//
// 요율은 "추정·제안" 값이다. 실제 수수료는 인허가 파트너(Triple-A, Stripe,
// 국내 PG, 외국환은행)와의 계약 조건으로 확정된다. 금액 단위는 money.js 규칙.

import { bpsOf, isSupportedCurrency, currencyOf } from "./money.js";

export const LEGACY_BENCHMARK = {
  id: "legacy_card_wire",
  labelKo: "기존 해외 카드·송금(VATM·스프레드 포함)",
  labelEn: "Legacy international card / wire (incl. FX spread)",
  rateLowBps: 350,
  rateHighBps: 450,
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
    payerRegions: ["*"],
    payeeRegions: ["KR"],
    // 해외 바이어가 USD/현지통화로 결제 → 파트너가 오프램프·환전 → 외국환은행 계좌로 원화 입금.
    rateBps: 200,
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
    payerRegions: ["*"],
    payeeRegions: ["*"],
    rateBps: 180,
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

/** 파트너 정산 한 건의 수수료(최소단위 정수). */
export function quoteFee(railId, amountMinor, currency) {
  const rail = railOf(railId);
  if (!isSupportedCurrency(currency)) currencyOf(currency); // throws with code
  const c = currencyOf(currency);
  const fixed = rail.fixed[c.code] || 0;
  return {
    railId: rail.id,
    rateBps: rail.rateBps,
    ratePct: rail.rateBps / 100,
    variableMinor: bpsOf(amountMinor, rail.rateBps),
    fixedMinor: fixed,
    feeMinor: bpsOf(amountMinor, rail.rateBps) + fixed,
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
        ratePct: r.rateBps / 100,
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
  };
}
