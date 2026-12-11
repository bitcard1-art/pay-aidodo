// 사이트 시뮬레이터(assets/sim.js)가 엔진 라우팅과 같은 답을 내는지 대조한다.
// 어긋나면 사이트에 보이는 숫자와 실제 엔진이 다른 것이므로 실패로 둔다.

import test from "node:test";
import assert from "node:assert/strict";

import { quote, entityFor } from "../../assets/sim.js";
import { resolveRoutes } from "../src/routing.js";
import { quoteFee, ORCHESTRATION_FEE } from "../src/fees.js";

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
