import test from "node:test";
import assert from "node:assert/strict";

import { formatMinor, toMinor, fromMinor, bpsOf, pctToBps, bpsToPct, isSupportedCurrency } from "../src/money.js";

test("금액 표기 — 원화는 소수 없이, 달러는 센트까지", () => {
  assert.equal(formatMinor(1_234_500, "KRW"), "₩1,234,500");
  assert.equal(formatMinor(1_234_567, "USD"), "$12,345.67");
  assert.equal(formatMinor(-500, "USD"), "-$5.00");
});

test("소수 금액 ↔ 최소단위", () => {
  assert.equal(toMinor(12.5, "USD"), 1250);
  assert.equal(toMinor(400_000, "KRW"), 400_000);
  assert.equal(fromMinor(1250, "USD"), 12.5);
  assert.equal(fromMinor(400_000, "KRW"), 400_000);
});

test("bps 계산은 올림한다", () => {
  assert.equal(bpsOf(1000, 125), 13); // 12.5 → 13
  assert.equal(bpsOf(400_000, 30), 1200);
  assert.equal(bpsOf(1_000_000, 0), 0);
});

test("퍼센트 ↔ bps", () => {
  assert.equal(pctToBps(2.2), 220);
  assert.equal(bpsToPct(220), 2.2);
});

test("통화 검사", () => {
  assert.equal(isSupportedCurrency("usd"), true);
  assert.equal(isSupportedCurrency("EUR"), false);
  assert.throws(() => formatMinor(1, "EUR"), (err) => err.code === "UNSUPPORTED_CURRENCY");
});

test("잘못된 금액·요율은 거부", () => {
  assert.throws(() => toMinor("abc", "USD"), (err) => err.code === "INVALID_AMOUNT");
  assert.throws(() => bpsOf(100, -1), (err) => err.code === "INVALID_RATE");
});
