// 금액 계산 유틸.
//
// 단위 규칙 (엔진 전체 공통):
//   amountMinor 는 "통화의 최소 단위 정수"다.
//     - USD / USDC / USDT : 센트 (1 USD = 100)
//     - KRW              : 원   (1 KRW = 1)
//   부동소수점 누적 오차를 피하려고 수수료·정산액은 모두 정수 최소단위로 계산한다.

export const CURRENCIES = {
  USD: { code: "USD", minorPerUnit: 100, digits: 2, symbol: "$" },
  USDC: { code: "USDC", minorPerUnit: 100, digits: 2, symbol: "USDC " },
  USDT: { code: "USDT", minorPerUnit: 100, digits: 2, symbol: "USDT " },
  KRW: { code: "KRW", minorPerUnit: 1, digits: 0, symbol: "₩" },
};

export function isSupportedCurrency(code) {
  return Object.prototype.hasOwnProperty.call(CURRENCIES, String(code || "").toUpperCase());
}

export function currencyOf(code) {
  const key = String(code || "").toUpperCase();
  if (!isSupportedCurrency(key)) {
    const err = new Error(`Unsupported currency: ${code}`);
    err.code = "UNSUPPORTED_CURRENCY";
    throw err;
  }
  return CURRENCIES[key];
}

/** 사람이 읽는 금액 표기 (예: 1,250,000원 / $12,500.00). */
export function formatMinor(amountMinor, currency) {
  const c = currencyOf(currency);
  const negative = amountMinor < 0;
  const abs = Math.abs(Math.trunc(amountMinor));
  const unit = Math.floor(abs / c.minorPerUnit);
  const rest = abs % c.minorPerUnit;
  const grouped = String(unit).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  const body = c.digits ? `${grouped}.${String(rest).padStart(c.digits, "0")}` : grouped;
  return `${negative ? "-" : ""}${c.symbol}${body}`;
}

/** 소수 금액(예: 12500.5 USD)을 최소단위 정수로. 반올림은 은행식(사사오입). */
export function toMinor(amount, currency) {
  const c = currencyOf(currency);
  const n = Number(amount);
  if (!Number.isFinite(n)) {
    const err = new Error(`Invalid amount: ${amount}`);
    err.code = "INVALID_AMOUNT";
    throw err;
  }
  return Math.round(n * c.minorPerUnit);
}

/** 최소단위 정수를 소수 금액으로. */
export function fromMinor(amountMinor, currency) {
  const c = currencyOf(currency);
  return amountMinor / c.minorPerUnit;
}

/** 요율(bps, 1bp = 0.01%)을 금액에 적용. 수수료는 올림(보수적). */
export function bpsOf(amountMinor, rateBps) {
  if (!Number.isFinite(rateBps) || rateBps < 0) {
    const err = new Error(`Invalid rateBps: ${rateBps}`);
    err.code = "INVALID_RATE";
    throw err;
  }
  return Math.ceil((amountMinor * rateBps) / 10000);
}

/** 퍼센트 문자열(예: 1.25)을 bps(125)로. */
export function pctToBps(pct) {
  return Math.round(Number(pct) * 100);
}

/** bps 를 퍼센트 문자열로(표시용). */
export function bpsToPct(rateBps) {
  return Number((rateBps / 100).toFixed(4));
}

export function assertPositiveMinor(amountMinor, { min = 1, max = Number.MAX_SAFE_INTEGER, field = "amountMinor" } = {}) {
  if (!Number.isInteger(amountMinor) || amountMinor < min || amountMinor > max) {
    const err = new Error(
      `${field} must be an integer between ${min} and ${max} in minor units (got ${amountMinor})`
    );
    err.code = "INVALID_AMOUNT";
    throw err;
  }
  return amountMinor;
}
