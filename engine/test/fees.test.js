import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";

import { RAILS, RAIL_IDS, quoteFee, exportFeeTable, LEGACY_BENCHMARK, ORCHESTRATION_FEE } from "../src/fees.js";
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

test("AIDODO 오케스트레이션 이용료는 0.5% · 월말 별도 인보이스", () => {
  assert.equal(ORCHESTRATION_FEE.bps, 50);
  assert.equal(ORCHESTRATION_FEE.ratePct, 0.5);
  assert.equal(ORCHESTRATION_FEE.billing, "monthly_invoice");
});

test("quoteFee — 파트너 원가 · AIDODO 이용료 · 총비용을 분리해 돌려준다", () => {
  const q = quoteFee("partner_fiat_kr", 5_000_000, "USD"); // $50,000
  assert.equal(q.partnerFeeMinor, 75_000); // 1.5%
  assert.equal(q.orchestration_fee_bps, 50);
  assert.equal(q.aidodo_saas_fee_rate, 0.005);
  assert.equal(q.orchestrationFeeMinor, 25_000); // 0.5%
  assert.equal(q.totalFeeMinor, 100_000); // $1,000 = 2.0%
  assert.equal(q.totalRatePct, 2);
  // 하위 호환: feeMinor 는 파트너 원가
  assert.equal(q.feeMinor, q.partnerFeeMinor);
});

test("인허가 파트너·스테이블코인 경유 총비용은 1.5~2.0% (사이트 문구와 일치)", () => {
  for (const id of ["partner_fiat_kr", "partner_fiat_global", "stablecoin_partner", "stripe_hk_stablecoin", "airwallex_usd"]) {
    const bps = RAILS[id].rateBps + ORCHESTRATION_FEE.bps;
    assert.ok(bps >= 150 && bps <= 200, `${id}: ${bps}bps`);
  }
});

test("고객 총비용은 해외 카드·송금 중간값(4.0%)의 절반 이하", () => {
  const q = quoteFee("partner_fiat_kr", 5_000_000, "USD");
  const midBps = (LEGACY_BENCHMARK.rateLowBps + LEGACY_BENCHMARK.rateHighBps) / 2;
  const halfOfMid = (5_000_000 * midBps) / 10000 / 2;
  assert.ok(q.totalFeeMinor <= halfOfMid, `${q.totalFeeMinor} vs ${halfOfMid}`);
  // 가장 비싼 인허가 파트너 경로도 3.5%(벤치마크 하한)의 절반 * 2 이내
  const krGlobal = quoteFee("partner_fiat_global", 5_000_000, "USD");
  assert.ok(krGlobal.totalFeeMinor <= halfOfMid, `${krGlobal.totalFeeMinor} vs ${halfOfMid}`);
});

test("요금표 내보내기에도 이용료 구조가 들어간다", () => {
  const table = exportFeeTable();
  assert.equal(table.orchestration.bps, 50);
  assert.equal(table.orchestration.ratePct, 0.5);
  assert.equal(table.orchestration.billing, "monthly_invoice");
  const kr = table.rails.find((r) => r.id === "partner_fiat_kr");
  assert.equal(kr.ratePct, 1.5);
  assert.equal(kr.allInRatePct, 2);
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
