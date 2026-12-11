import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

import { RAILS, RAIL_IDS, quoteFee, exportFeeTable, LEGACY_BENCHMARK } from "../src/fees.js";
import { FEES } from "../../assets/fees-data.js";

test("모든 레일은 kind·entity·정산통화·요율을 갖는다", () => {
  for (const id of RAIL_IDS) {
    const r = RAILS[id];
    assert.ok(["fiat", "crypto"].includes(r.kind), id);
    assert.ok(["KR", "HK", "ANY"].includes(r.entity), id);
    assert.ok(r.settlementCurrency, id);
    assert.ok(Number.isInteger(r.rateBps) && r.rateBps >= 0, id);
    assert.ok(r.payerRegions.length && r.payeeRegions.length, id);
  }
});

test("crypto 레일은 한국 법인(KR) 소유가 아니다", () => {
  for (const id of RAIL_IDS) {
    const r = RAILS[id];
    if (r.kind === "crypto") assert.notEqual(r.entity, "KR", id);
  }
});

test("수수료 계산 — 요율 + 고정", () => {
  assert.equal(quoteFee("kr_tax_invoice", 1_234_567, "KRW").feeMinor, 0);
  assert.equal(quoteFee("krw_transfer", 1_234_567, "KRW").feeMinor, Math.ceil(1_234_567 * 0.003));
  assert.equal(quoteFee("usd_wire_tt", 1_000_000, "USD").feeMinor, 9_000 + 3_000);
  assert.equal(quoteFee("stripe_hk_stablecoin", 1_000_000, "USD").feeMinor, 11_000);
  assert.equal(quoteFee("statrys_usd", 1_000_000, "USD").feeMinor, 8_500);
});

test("기존 카드·송금 벤치마크는 3.5~4.5%", () => {
  assert.equal(LEGACY_BENCHMARK.rateLowBps / 100, 3.5);
  assert.equal(LEGACY_BENCHMARK.rateHighBps / 100, 4.5);
});

test("사이트 assets/fees.json 이 엔진 표와 일치한다 (npm run sync-fees)", () => {
  const path = new URL("../../assets/fees.json", import.meta.url);
  if (!existsSync(path)) {
    assert.fail("assets/fees.json 이 없습니다. `npm run sync-fees` 를 먼저 실행하세요.");
  }
  const site = JSON.parse(readFileSync(path, "utf8"));
  assert.deepEqual(site, exportFeeTable());
});

test("사이트 시뮬레이터용 assets/fees-data.js 도 엔진 표와 일치한다", () => {
  assert.deepEqual(FEES, exportFeeTable());
});
