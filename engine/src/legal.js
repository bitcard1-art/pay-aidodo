// 법적 가드레일 상수와 고지 문구.
//
// 배경 (2026-12 기준, 주요 내용):
//   - 대한민국: 2026-12-03 시행 개정 외국환거래법 아래에서도 무역대금의
//     스테이블코인 직접 수령·환전은 허용되지 않는다. 은행 외 수령 신고는
//     수리되지 않으며, 위반 시 외국환거래법 위반 위험이 있다.
//     가상자산사업자(VASP)·전자금융업자(PG)·외국환업자 인가 없이 자금을
//     수취·보관·환전·송금하는 것은 특금법·전자금융거래법상 문제가 된다.
//   - 미국: 2026-01-18 지니어스법(GENIUS Act) 시행으로 스테이블코인
//     지급결제가 법제화된 관할이 생겼다. 그래도 당사자·통화·파트너 조건이
//     맞아야 하며, AIDODO 는 직접 수취자가 아니라 인허가 파트너를 경유한다.
//
// 그래서 엔진은 다음을 강제한다.
//   1) payer 또는 payee 가 KR 이면 crypto 레일을 절대 선택하지 않는다.
//      methodPreference 가 stablecoin 이어도 예외가 없다.
//   2) 해외↔해외라도 스테이블코인 허용 관할(기본: US)이거나 파트너 컴플라이언스
//      검토를 마친 관할이 아니면 crypto 레일을 열지 않는다.
//   3) AIDODO 는 VASP·PG·외국환업자가 아닌 B2B 인보이스·결제 링크 SaaS 로만
//      표기한다. 자금의 수취·보관·환전·송금은 인허가 파트너가 한다.

export const LEGAL_GUARD_CODES = Object.freeze({
  KR_DIRECT_CRYPTO_BLOCKED: "KR_DIRECT_CRYPTO_BLOCKED",
  STABLECOIN_JURISDICTION_REVIEW: "STABLECOIN_JURISDICTION_REVIEW",
  REFUND_REQUIRES_APPROVAL: "REFUND_REQUIRES_APPROVAL",
  MANUAL_SETTLEMENT_REQUIRES_APPROVAL: "MANUAL_SETTLEMENT_REQUIRES_APPROVAL",
  DAILY_LIMIT_EXCEEDED: "DAILY_LIMIT_EXCEEDED",
});

export const LEGAL_GUARDS = Object.freeze({
  KR_DIRECT_CRYPTO_BLOCKED: {
    code: "KR_DIRECT_CRYPTO_BLOCKED",
    severity: "block",
    titleKo: "국내 법인·국내 수취인의 스테이블코인 직접 수취는 라우팅하지 않습니다",
    titleEn: "Direct stablecoin receipt is never routed for a Korean entity or Korean payee",
    detailKo:
      "2026-12-03 시행 개정 외국환거래법 아래에서도 무역대금의 스테이블코인 직접 수령·환전은 허용되지 않습니다. 국내 수취인에게는 ① 원화 계좌이체·세금계산서·국내 정식 PG, ② 해외 바이어 결제 시 인허가 파트너의 법정화폐 정산(원화 D+1 입금) 또는 외국환은행 T/T 송금만 라우팅합니다.",
    detailEn:
      "Under the amended Foreign Exchange Transactions Act in force from 3 December 2026, trade payments cannot be received or converted directly in stablecoin. For a Korean payee the engine routes only (1) KRW bank transfer, tax invoice or a licensed Korean PG, or (2) for an overseas payer, fiat settlement through a licensed partner (KRW payout, D+1) or a bank T/T wire.",
  },
  STABLECOIN_JURISDICTION_REVIEW: {
    code: "STABLECOIN_JURISDICTION_REVIEW",
    severity: "block",
    titleKo: "해당 관할의 스테이블코인 지급결제 허용 여부가 확인되지 않았습니다",
    titleEn: "Stablecoin payment eligibility in this jurisdiction is not confirmed",
    detailKo:
      "스테이블코인 직접 결제는 미국(2026-01-18 지니어스법 시행) 등 지급결제가 법제화된 관할의 해외 법인 간 거래로 제한합니다. 그 밖의 관할은 인허가 파트너의 컴플라이언스 검토를 마친 뒤에만 엽니다.",
    detailEn:
      "Direct stablecoin payment is limited to overseas-entity transactions in jurisdictions where stablecoin payment is legislated, such as the United States (GENIUS Act in force 18 January 2026). Other jurisdictions open only after the licensed partner's compliance review.",
  },
  REFUND_REQUIRES_APPROVAL: {
    code: "REFUND_REQUIRES_APPROVAL",
    severity: "hold",
    titleKo: "환불은 사람 승인 후에만 실행됩니다",
    titleEn: "Refunds execute only after human approval",
  },
  MANUAL_SETTLEMENT_REQUIRES_APPROVAL: {
    code: "MANUAL_SETTLEMENT_REQUIRES_APPROVAL",
    severity: "hold",
    titleKo: "수동 정산 확정은 사람 승인 후에만 실행됩니다",
    titleEn: "Manual settlement confirmation requires human approval",
  },
  DAILY_LIMIT_EXCEEDED: {
    code: "DAILY_LIMIT_EXCEEDED",
    severity: "hold",
    titleKo: "일일 처리 한도를 넘어 보류되었습니다",
    titleEn: "Held because the daily processing limit was exceeded",
  },
});

/**
 * 스테이블코인 지급결제를 인허가 파트너 경유로 열 수 있는 관할(ISO 3166-1 alpha-2).
 *  - US : 2026-01-18 지니어스법(GENIUS Act) 시행 — 스테이블코인 지급결제 법제화
 *  - HK : 홍콩 법인을 글로벌 허브로 두고 Stripe Hong Kong 경유 USDC/USDT → USD/HKD 정산
 * 그 밖의 관할은 인허가 파트너의 컴플라이언스 검토(stablecoinJurisdictionVerified) 후에만 연다.
 */
export const STABLECOIN_ALLOWED_JURISDICTIONS = Object.freeze(["US", "HK"]);

/** AIDODO 의 법적 포지셔닝 — 사이트·약관·API 응답에 같은 문장을 쓴다. */
export const POSITIONING = Object.freeze({
  ko: {
    headline: "AIDODO Pay는 가상자산사업자(VASP)·전자금융업자(PG)·외국환업자가 아닙니다.",
    body:
      "AIDODO(pay.aidodo.kr)는 B2B 인보이스와 결제 링크를 연결하는 순수 SaaS입니다. 고객의 가상자산·자금을 직접 수취·보관·환전·송금하지 않으며, 결제·정산은 인허가를 가진 파트너(국내 PG, 외국환은행, Triple-A·Stripe 등)가 수행합니다. AIDODO는 그 위에서 인보이스 발행, 라우팅, 상태 추적, 감사 기록만 제공합니다.",
    stablecoin:
      "스테이블코인 직접 결제는 미국(2026-01-18 지니어스법 시행) 등 지급결제가 법제화된 관할의 해외 법인 간 거래, 또는 인허가 글로벌 결제 파트너의 법정화폐 정산 옵션으로만 표시합니다. 국내 법인의 스테이블코인 직접 수취는 제공하지 않습니다. AIDODO는 한국 법인과 홍콩 법인 두 정산 엔티티를 두고, 홍콩 법인이 해외 기업 간 카드·스테이블코인 결제를 Stripe Hong Kong·Airwallex·Statrys를 통해 USD/HKD로 정산합니다.",
  },
  en: {
    headline: "AIDODO Pay is not a VASP, a payment gateway or a foreign-exchange business.",
    body:
      "AIDODO (pay.aidodo.kr) is pure software that connects B2B invoices to payment links. It never receives, holds, converts or transmits customer funds or virtual assets. Payment and settlement are performed by licensed partners (a Korean PG, a foreign-exchange bank, Triple-A, Stripe and similar). AIDODO provides invoicing, routing, status tracking and audit records on top.",
    stablecoin:
      "Direct stablecoin payment is shown only for overseas-entity transactions in jurisdictions where stablecoin payment is legislated (the United States, GENIUS Act in force 18 January 2026) or as a fiat-settlement option of a licensed global payment partner. Direct stablecoin receipt by a Korean entity is not offered. AIDODO operates two settlement entities — Korea and Hong Kong — and the Hong Kong entity settles overseas card and stablecoin payments to USD/HKD through Stripe Hong Kong, Airwallex and Statrys.",
  },
});

export function isCryptoRail(rail) {
  return Boolean(rail && rail.kind === "crypto");
}

export function guardOf(code) {
  const g = LEGAL_GUARDS[code];
  if (!g) {
    const err = new Error(`Unknown legal guard: ${code}`);
    err.code = "UNKNOWN_LEGAL_GUARD";
    throw err;
  }
  return g;
}

export class LegalGuardError extends Error {
  constructor(code, context = {}) {
    const g = guardOf(code);
    super(`${g.code}: ${g.titleEn}`);
    this.name = "LegalGuardError";
    this.code = g.code;
    this.severity = g.severity;
    this.context = context;
  }
}
