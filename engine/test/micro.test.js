// 사이트 초소액 계산기(assets/micro.js)가 엔진 요금표(MICROPAYMENT)와 같은 답을 내는지 대조한다.
// 어긋나면 사이트에 보이는 숫자와 실제 레일 비용이 다른 것이므로 실패로 둔다.

import test from "node:test";
import assert from "node:assert/strict";

import { microQuote, MICRO } from "../../assets/micro.js";
import { MICROPAYMENT, ORCHESTRATION_FEE } from "../src/fees.js";

test("초소액 상수는 엔진 표를 그대로 읽는다 (단일 기준)", () => {
  assert.deepEqual(MICRO.x402, MICROPAYMENT.x402);
  assert.deepEqual(MICRO.gateway, MICROPAYMENT.gateway);
  assert.deepEqual(MICRO.card, MICROPAYMENT.card);
  assert.equal(MICRO.orchestration.ratePct, ORCHESTRATION_FEE.ratePct);
  assert.equal(MICRO.entity, "HK"); // crypto 레일은 홍콩 법인 소유
});

test("x402 — 월 1,000건까지 무료, 이후 건당 $0.001", () => {
  const free = microQuote({ unitUsd: 0.02, callsPerMonth: 1000, rail: "x402" });
  assert.equal(free.x402.freeCalls, 1000);
  assert.equal(free.x402.billableCalls, 0);
  assert.equal(free.railFeeUsd, 0);

  const edge = microQuote({ unitUsd: 0.02, callsPerMonth: 1000, rail: "x402" });
  assert.equal(edge.railFeeUsd, 0);

  const over = microQuote({ unitUsd: 0.02, callsPerMonth: 1001, rail: "x402" });
  assert.equal(over.x402.billableCalls, 1);
  assert.equal(over.railFeeUsd, 0.001);

  const big = microQuote({ unitUsd: 0.02, callsPerMonth: 200000, rail: "x402" });
  assert.equal(big.x402.freeCalls, 1000);
  assert.equal(big.x402.billableCalls, 199000);
  assert.equal(big.railFeeUsd, 199); // 199,000 × $0.001
});

test("카드(2.9% + $0.30)로는 2센트 결제가 성립하지 않는다", () => {
  const q = microQuote({ unitUsd: 0.02, callsPerMonth: 200000, rail: "card" });
  assert.equal(q.card.perTxUsd, 0.30058); // 0.02 × 2.9% + 0.30
  assert.equal(q.card.feeUsd, 60116); // 200,000 × 0.30058
  assert.equal(q.card.viable, false);
  assert.ok(q.card.netUsd < 0, `${q.card.netUsd}`);

  // 손익분기 단가 ≈ $0.309 → $0.31 부터 카드도 정산액이 남는다.
  assert.equal(q.cardMinUnitUsd, 0.309);
  assert.equal(microQuote({ unitUsd: 0.3, callsPerMonth: 10000, rail: "card" }).card.viable, false);
  assert.equal(microQuote({ unitUsd: 0.31, callsPerMonth: 10000, rail: "card" }).card.viable, true);
});

test("같은 조건에서 x402·Nanopayments 가 카드보다 훨씬 싸다", () => {
  const x = microQuote({ unitUsd: 0.02, callsPerMonth: 200000, rail: "x402" });
  const n = microQuote({ unitUsd: 0.02, callsPerMonth: 200000, rail: "gateway" });
  assert.equal(x.grossUsd, 4000);
  assert.equal(x.railFeeUsd, 199);
  assert.equal(n.railFeeUsd, 0); // 가스비·건당 수수료 0
  assert.ok(n.savingsUsd > x.savingsUsd);
  assert.ok(x.savingsPct > 99);
});

test("AIDODO 정산 이용료는 월 합계의 0.5%, 최소 월 $1", () => {
  const small = microQuote({ unitUsd: 0.001, callsPerMonth: 1000, rail: "x402" });
  assert.equal(small.grossUsd, 1); // $0.001 × 1,000
  assert.equal(small.orchFeeUsd, 1); // 0.5% = $0.005 → 최소 $1
  assert.equal(small.totalFeeUsd, 1);
  assert.equal(small.netUsd, 0);

  const mid = microQuote({ unitUsd: 0.02, callsPerMonth: 200000, rail: "x402" });
  assert.equal(mid.orchFeeUsd, 20); // $4,000 × 0.5%
  assert.equal(mid.netUsd, 3781); // 4,000 − 199 − 20
});

test("국내 사업자는 초소액 USDC 직접 수취가 막히고 선불 충전·월말 정산으로 분기한다", () => {
  const kr = microQuote({ unitUsd: 0.02, callsPerMonth: 200000, rail: "x402", payeeEntity: "KR" });
  assert.equal(kr.blocked.code, "KR_DIRECT_CRYPTO_BLOCKED");
  assert.equal(kr.effectiveRail, "kr_prepaid");
  assert.equal(kr.entity, "KR");
  assert.equal(kr.railFeeUsd, 0);
  assert.equal(kr.netUsd, 3980); // 4,000 − 20

  // 국내에서 카드는 정식 PG(2.2%)로 계산한다.
  const krCard = microQuote({ unitUsd: 0.02, callsPerMonth: 200000, rail: "card", payeeEntity: "KR" });
  assert.equal(krCard.blocked, null);
  assert.equal(krCard.card.ratePct, 2.2);
  assert.equal(krCard.card.fixedUsd, 0);

  // 홍콩 법인은 차단 없이 해외 레일을 쓴다.
  const hk = microQuote({ unitUsd: 0.02, callsPerMonth: 200000, rail: "x402", payeeEntity: "HK" });
  assert.equal(hk.blocked, null);
  assert.equal(hk.entity, "HK");
});

test("입력 범위를 벗어나면 시뮬레이터 범위로 자른다", () => {
  const low = microQuote({ unitUsd: 0.0005, callsPerMonth: 10, rail: "x402" });
  assert.equal(low.unitUsd, 0.001);
  assert.equal(low.calls, 1000);

  const high = microQuote({ unitUsd: 50, callsPerMonth: 5_000_000, rail: "x402" });
  assert.equal(high.unitUsd, 1);
  assert.equal(high.calls, 1000000);
});

test("Nanopayments 최소 단위는 $0.000001 — x402 최소($0.001)보다 작다", () => {
  assert.equal(MICROPAYMENT.gateway.minUnitUsd, 0.000001);
  assert.equal(MICROPAYMENT.gateway.gasUsd, 0);
  assert.equal(MICROPAYMENT.gateway.feePerTxUsd, 0);
  assert.equal(MICROPAYMENT.x402.minUnitUsd, 0.001);
  assert.equal(MICROPAYMENT.x402.feePerTxUsd, 0.001);
  assert.ok(MICROPAYMENT.gateway.minUnitUsd < MICROPAYMENT.x402.minUnitUsd);
});
