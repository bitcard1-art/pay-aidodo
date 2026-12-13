// 사이트 시뮬레이터(assets/sim.js)가 엔진 라우팅과 같은 답을 내는지 대조한다.
// 어긋나면 사이트에 보이는 숫자와 실제 엔진이 다른 것이므로 실패로 둔다.

import test from "node:test";
import assert from "node:assert/strict";

import { quote, entityFor, candidateRails, CRITERIA } from "../../assets/sim.js";
import { resolveRoutes, candidateRailIds } from "../src/routing.js";
import { quoteFee, ORCHESTRATION_FEE, RAILS } from "../src/fees.js";

const REGIONS = ["KR", "US", "DE", "SG", "HK"];
const METHODS = ["auto", "tax_invoice", "transfer", "card", "wire", "stablecoin", "partner_fiat"];

test("모든 관할·수단 조합에서 시뮬레이터 주 경로가 엔진과 같다", () => {
  for (const payerRegion of REGIONS) {
    for (const payeeRegion of REGIONS) {
      for (const methodPreference of METHODS) {
        const engine = resolveRoutes({ payerRegion, payeeRegion, methodPreference });
        const sim = quote({ amount: 50_000, payerRegion, payeeRegion, methodPreference });
        assert.equal(sim.entity, entityFor(payeeRegion));
        assert.equal(
          sim.railId,
          engine.primary.id,
          `${payerRegion}->${payeeRegion} ${methodPreference}: sim ${sim.railId} vs engine ${engine.primary.id}`
        );
      }
    }
  }
});

test("수수료 숫자가 엔진 견적과 일치한다 (USD, ±1센트)", () => {
  for (const payerRegion of REGIONS) {
    for (const payeeRegion of REGIONS) {
      for (const methodPreference of METHODS) {
        const engine = resolveRoutes({ payerRegion, payeeRegion, methodPreference });
        const quoted = quoteFee(engine.primary.id, 5_000_000, "USD"); // $50,000
        const sim = quote({ amount: 50_000, payerRegion, payeeRegion, methodPreference });
        const label = `${payerRegion}->${payeeRegion} ${methodPreference}`;
        // 파트너 원가
        assert.ok(
          Math.abs(sim.partnerFeeUsd * 100 - quoted.feeMinor) <= 1,
          `${label}: partner ${sim.partnerFeeUsd * 100} vs ${quoted.feeMinor}`
        );
        // AIDODO 오케스트레이션 이용료
        assert.ok(
          Math.abs(sim.orchestrationFeeUsd * 100 - quoted.orchestrationFeeMinor) <= 1,
          `${label}: orchestration ${sim.orchestrationFeeUsd * 100} vs ${quoted.orchestrationFeeMinor}`
        );
        // 총비용 = 파트너 + AIDODO
        assert.ok(
          Math.abs(sim.totalFeeUsd * 100 - quoted.totalFeeMinor) <= 2,
          `${label}: total ${sim.totalFeeUsd * 100} vs ${quoted.totalFeeMinor}`
        );
        assert.equal(sim.orchestrationBps, ORCHESTRATION_FEE.bps);
      }
    }
  }
});

test("차단 사유도 엔진과 같다", () => {
  const cases = [
    [{ payerRegion: "US", payeeRegion: "KR", methodPreference: "stablecoin" }, "KR_DIRECT_CRYPTO_BLOCKED"],
    [{ payerRegion: "KR", payeeRegion: "US", methodPreference: "stablecoin" }, "KR_DIRECT_CRYPTO_BLOCKED"],
    [{ payerRegion: "US", payeeRegion: "SG", methodPreference: "stablecoin" }, "STABLECOIN_JURISDICTION_REVIEW"],
    [{ payerRegion: "US", payeeRegion: "KR", methodPreference: "transfer" }, "RAIL_NOT_AVAILABLE_FOR_JURISDICTION"],
  ];
  for (const [input, code] of cases) {
    const engine = resolveRoutes(input);
    const sim = quote({ amount: 10_000, ...input });
    assert.equal(sim.blocked.code, engine.blocked[0].guard, JSON.stringify(input));
    assert.equal(sim.blocked.code, code);
    if (code === "KR_DIRECT_CRYPTO_BLOCKED" || code === "STABLECOIN_JURISDICTION_REVIEW") {
      assert.ok(!["stripe_hk_stablecoin", "stablecoin_partner"].includes(sim.railId), sim.railId);
    }
  }
});

test("국내 거래는 해외 송금 비교를 하지 않는다", () => {
  const sim = quote({ amount: 1_000_000, payerRegion: "KR", payeeRegion: "KR" });
  assert.equal(sim.railId, "kr_tax_invoice");
  assert.equal(sim.legacyApplicable, false);
  assert.equal(sim.partnerFeeUsd, 0);
  assert.equal(sim.orchestrationFeeUsd, 5_000); // 0.5% of $1,000,000
  assert.equal(sim.totalFeeUsd, 5_000);
});

test("해외 바이어 → 국내 수취인: 파트너 1.5% + AIDODO 0.5% = 총 2.0%", () => {
  const sim = quote({ amount: 50_000, payerRegion: "US", payeeRegion: "KR" });
  assert.equal(sim.railId, "partner_fiat_kr");
  assert.equal(sim.ratePct, 1.5); // 파트너 원가
  assert.equal(sim.partnerFeeUsd, 750);
  assert.equal(sim.orchestrationFeeUsd, 250);
  assert.equal(sim.totalFeeUsd, 1_000);
  assert.equal(sim.allInRatePct, 2);
  assert.equal(sim.payoutUsd, 49_000);
  assert.equal(sim.legacy.lowUsd, 1_750);
  assert.equal(sim.legacy.highUsd, 2_250);
  assert.equal(sim.savings.midUsd, 1_000); // 4.0% − 2.0%
});

/* ---------- 추천 기준(criterion) ---------- */

/** 엔진 quoteFee 기준 한 레일의 USD 총비용(파트너 원가 + AIDODO 이용료). */
function engineTotalUsd(railId, amountUsd) {
  const q = quoteFee(railId, Math.round(amountUsd * 100), "USD");
  return q.totalFeeMinor / 100;
}

test("US → KR $10,000 · 추천 기준별 경로와 금액이 정확하다", () => {
  const base = { amount: 10_000, payerRegion: "US", payeeRegion: "KR" };
  const balanced = quote({ ...base, criterion: "balanced" });
  // 균형 추천: 인허가 파트너 원화 정산 1.5% + 0.5% = 2.0% = $200
  assert.equal(balanced.railId, "partner_fiat_kr");
  assert.equal(balanced.totalFeeUsd, 200);
  assert.equal(balanced.partnerFeeUsd, 150);
  assert.equal(balanced.orchestrationFeeUsd, 50);
  assert.equal(balanced.partnerPayoutUsd, 9_850);
  assert.equal(balanced.netAfterOrchestrationUsd, 9_800);
  assert.equal(balanced.allInRatePct, 2);
  assert.equal(balanced.reasonKey, "balanced");

  // 최저 비용: 외국환은행 T/T 0.9% + $30 + 0.5% = 1.4% + $30 = $170
  const cheapest = quote({ ...base, criterion: "cheapest" });
  assert.equal(cheapest.railId, "usd_wire_tt");
  assert.equal(cheapest.ratePct, 0.9);
  assert.equal(cheapest.fixedUsd, 30);
  assert.equal(cheapest.partnerFeeUsd, 120);
  assert.equal(cheapest.totalFeeUsd, 170);
  assert.equal(cheapest.partnerPayoutUsd, 9_880);
  assert.equal(cheapest.netAfterOrchestrationUsd, 9_830);
  assert.equal(cheapest.reasonKey, "cheapest");

  // 빠른 정산·원화 수취: 둘 다 D+1 원화 입금 경로로 돌아온다.
  for (const criterion of ["fastest", "krw"]) {
    const r = quote({ ...base, criterion });
    assert.equal(r.railId, "partner_fiat_kr", criterion);
    assert.equal(r.settlementCurrency, "KRW", criterion);
    assert.equal(r.partnerPayoutUsd, 9_850, criterion);
    assert.equal(r.orchestrationFeeUsd, 50, criterion);
    assert.equal(r.netAfterOrchestrationUsd, 9_800, criterion);
    assert.equal(r.reasonKey, criterion);
  }
});

test("추천 기준은 후보 중 약속한 최적 경로를 고른다 (모든 관할 조합)", () => {
  const AMOUNT = 10_000;
  for (const payerRegion of REGIONS) {
    for (const payeeRegion of REGIONS) {
      const ids = candidateRailIds({ payerRegion, payeeRegion });
      assert.deepEqual(candidateRails({ payerRegion, payeeRegion }).slice().sort(), ids.slice().sort());
      const label = `${payerRegion}->${payeeRegion}`;

      const cheapest = quote({ amount: AMOUNT, payerRegion, payeeRegion, criterion: "cheapest" });
      const minTotal = Math.min(...ids.map((id) => engineTotalUsd(id, AMOUNT)));
      assert.ok(
        Math.abs(cheapest.totalFeeUsd - minTotal) <= 0.02,
        `${label}: cheapest ${cheapest.railId} $${cheapest.totalFeeUsd} vs min $${minTotal}`
      );
      assert.equal(cheapest.railId, cheapest.cheapest.railId, label);

      const fastest = quote({ amount: AMOUNT, payerRegion, payeeRegion, criterion: "fastest" });
      const minDays = Math.min(...ids.map((id) => RAILS[id].settlementDays));
      assert.equal(fastest.settlementDays, minDays, `${label}: fastest ${fastest.railId}`);
      assert.equal(fastest.railId, fastest.fastest.railId, label);

      const krw = quote({ amount: AMOUNT, payerRegion, payeeRegion, criterion: "krw" });
      const krwIds = ids.filter((id) => RAILS[id].settlementCurrency === "KRW");
      if (krwIds.length) assert.equal(krw.settlementCurrency, "KRW", `${label}: krw ${krw.railId}`);
      else assert.equal(krw.reasonKey, "krwFallback", label);
    }
  }
});

test("결제수단을 직접 고르면 추천 기준보다 그 수단이 우선한다", () => {
  // 최저 비용 기준이면 T/T($170)가 1순위지만, 파트너 정산을 직접 고르면 그 수단이 남는다.
  const r = quote({ amount: 10_000, payerRegion: "US", payeeRegion: "KR", methodPreference: "partner_fiat", criterion: "cheapest" });
  assert.equal(r.railId, "partner_fiat_kr");
  assert.equal(r.reasonKey, "manual");
  assert.equal(r.pinned, true);
});

/* ---------- 입금액 vs 월말 이용료 분리 ---------- */

test("파트너 입금액 · 월말 이용료 · 순액이 엔진 견적과 1센트 안에서 맞는다", () => {
  const AMOUNT = 10_000;
  for (const railId of ["partner_fiat_kr", "usd_wire_tt", "statrys_usd", "stripe_hk_stablecoin"]) {
    const q = quoteFee(railId, AMOUNT * 100, "USD");
    const partnerPayout = (AMOUNT * 100 - q.partnerFeeMinor) / 100;
    const net = (AMOUNT * 100 - q.partnerFeeMinor - q.orchestrationFeeMinor) / 100;
    // 파트너가 실제로 입금하는 금액과 순액의 차이는 정확히 월말 이용료다.
    assert.equal(partnerPayout - net, q.orchestrationFeeMinor / 100, railId);
    assert.equal(q.totalFeeMinor, q.partnerFeeMinor + q.orchestrationFeeMinor, railId);
  }
  const r = quote({ amount: AMOUNT, payerRegion: "US", payeeRegion: "KR", criterion: "balanced" });
  assert.equal(r.partnerPayoutUsd - r.netAfterOrchestrationUsd, r.orchestrationFeeUsd);
  assert.equal(r.partnerPayoutUsd, AMOUNT - r.partnerFeeUsd);
  assert.equal(r.payoutUsd, r.netAfterOrchestrationUsd); // 하위 호환
});

test("예상 절감 범위는 기존 3.5~4.5% 범위에서 총비용을 뺀 값이다", () => {
  const r = quote({ amount: 10_000, payerRegion: "US", payeeRegion: "KR", criterion: "balanced" });
  assert.equal(r.legacy.lowUsd, 350);
  assert.equal(r.legacy.highUsd, 450);
  // $450 − $200 = $250, $350 − $200 = $150 → 범위 $150 ~ $250
  assert.deepEqual([r.savings.lowUsd, r.savings.highUsd].sort((a, b) => a - b), [150, 250]);
  assert.equal(r.savings.midUsd, 200); // 4.0% − 2.0%
  for (const criterion of CRITERIA) {
    const q = quote({ amount: 10_000, payerRegion: "US", payeeRegion: "KR", criterion });
    const low = Math.min(q.savings.lowUsd, q.savings.highUsd);
    const high = Math.max(q.savings.lowUsd, q.savings.highUsd);
    assert.ok(low < high, criterion);
    assert.ok(Math.abs(low - (350 - q.totalFeeUsd)) <= 0.02, criterion);
    assert.ok(Math.abs(high - (450 - q.totalFeeUsd)) <= 0.02, criterion);
  }
});

test("해외↔해외 스테이블코인 선호는 Stripe HK 파트너 1.10% + AIDODO 0.5%", () => {
  const sim = quote({ amount: 100_000, payerRegion: "DE", payeeRegion: "US", methodPreference: "stablecoin" });
  assert.equal(sim.railId, "stripe_hk_stablecoin");
  assert.equal(sim.ratePct, 1.1); // 파트너 원가
  assert.equal(sim.partnerFeeUsd, 1_100);
  assert.equal(sim.orchestrationFeeUsd, 500);
  assert.equal(sim.totalFeeUsd, 1_600);
  assert.equal(sim.allInRatePct, 1.6);
  assert.equal(sim.entity, "HK");
});
