// AIDODO 의 운영 엔티티(정산 주체) 두 곳.
//
//   KR — 한국 법인. 국내 거래(원화 계좌이체·세금계산서·국내 PG)와
//        해외 바이어가 결제하는 국내 수취인의 원화 정산(인허가 파트너 오프램프)을 맡는다.
//        대한민국이 당사자인 거래에서는 스테이블코인 직접 수취를 열지 않는다.
//
//   HK — 홍콩 법인(글로벌 허브). 해외 기업·바이어 간 거래에서
//        Stripe Hong Kong(글로벌 카드 + USDC/USDT → USD/HKD 정산)과
//        Airwallex·Statrys 달러 수취 계좌로 라우팅한다.
//
// 두 엔티티는 같은 AIDODO Pay SaaS 위에서 돈을 직접 만지지 않고, 인허가 파트너의
// 정산 계좌로 연결만 한다. 엔티티 선택은 라우터가 결정하고 intent 에 기록된다.

export const ENTITIES = Object.freeze({
  KR: {
    id: "KR",
    nameKo: "AIDODO 한국 법인",
    nameEn: "AIDODO Korea entity",
    roleKo: "국내 거래 + 해외 바이어의 원화 정산 (Triple-A → KRW, D+1)",
    roleEn: "Domestic KRW rails + KRW payout for overseas buyers (Triple-A → KRW, D+1)",
    partnerRails: ["kr_tax_invoice", "krw_transfer", "kr_pg_card", "partner_fiat_kr", "usd_wire_tt", "usd_card"],
    cryptoAllowed: false,
  },
  HK: {
    id: "HK",
    nameKo: "AIDODO 홍콩 법인 (글로벌 허브)",
    nameEn: "AIDODO Hong Kong entity (global hub)",
    roleKo: "해외 기업 간 거래 — Stripe HK 카드·USDC/USDT → USD/HKD 정산, Airwallex·Statrys 달러 수취",
    roleEn: "Overseas-to-overseas — Stripe HK card and USDC/USDT → USD/HKD, Airwallex / Statrys USD receipt",
    partnerRails: ["stripe_hk_stablecoin", "airwallex_usd", "statrys_usd", "stripe_hk_card", "partner_fiat_global", "usd_wire_tt"],
    cryptoAllowed: true,
  },
});

export const ENTITY_IDS = Object.keys(ENTITIES);

export function entityOf(id) {
  const e = ENTITIES[String(id || "").toUpperCase()];
  if (!e) {
    const err = new Error(`Unknown entity: ${id}`);
    err.code = "UNKNOWN_ENTITY";
    throw err;
  }
  return e;
}

/**
 * 정산 엔티티 결정.
 *  - 국내 수취인(수취 관할 KR)은 요청과 무관하게 한국 법인으로 고정한다.
 *  - 그 밖에는 요청값(기본 HK — 글로벌 허브)을 쓴다.
 */
export function resolveEntity({ entity, payeeRegion } = {}) {
  const payee = String(payeeRegion || "").toUpperCase();
  if (payee === "KR") return ENTITIES.KR;
  const requested = String(entity || "HK").toUpperCase();
  if (requested === "AUTO" || requested === "") return ENTITIES.HK;
  if (!ENTITIES[requested]) {
    const err = new Error(`Unknown entity: ${entity}`);
    err.code = "UNKNOWN_ENTITY";
    throw err;
  }
  return ENTITIES[requested];
}
