// 수금 금고(Treasury) × 13개 도메인 지출 버킷(Operating) 분리 테스트 (2026-12-20)
//  · 13개 도메인(aidodo·axc·cloud·bpo·b2b·pro·showcase·kamf·pay·geo·trade·cs) 각각의 일일 한도·
//    개별 긴급정지·누적 지출이 서로 섞이지 않는다.
//  · 한 플랫폼을 정지해도 나머지 11개와 수금 금고는 그대로 안전하다.
//  · 수금 금고는 Safe 2-of-3 입금 전용 — 에이전트 출금은 0원 불가, PQC 로테이션.
//  · 글로벌 급여·송금은 비수탁 오케스트레이션(인가 파트너 레일) 메타로만 표현한다.
import test from "node:test";
import assert from "node:assert/strict";
import {
  AIDODO_PLATFORMS,
  AIDODO_PLATFORM_KEYS,
  PLATFORM_GUARD_CODES,
  DEFAULT_PLATFORM_BUDGETS,
  TREASURY_MODEL,
  TREASURY_CODES,
  REMITTANCE_PARTNER_RAIL,
  normalizePlatformKey,
  normalizeTreasury,
  emptyPlatformBudgets,
  normalizePlatformBudgets,
  freezePlatform,
  resetPlatformSpending,
  evaluatePlatformSpend,
  evaluateAndRecordPlatform,
  summarizePlatformBudgets,
  evaluateTreasuryAction,
} from "../src/agentGuardrails.js";

const AT = "2026-12-20T07:00:00.000Z";
const EXPECTED_KEYS = ["aidodo", "axc", "cloud", "bpo", "b2b", "pro", "showcase", "kamf", "pay", "geo", "trade", "job", "cs"];

test("treasury: 13개 도메인 키와 기본 지출 버킷(일일 한도·개별 긴급정지·누적 지출)이 있다", () => {
  assert.deepEqual([...AIDODO_PLATFORM_KEYS], EXPECTED_KEYS);
  assert.equal(AIDODO_PLATFORMS.length, 13);
  for (const p of AIDODO_PLATFORMS) {
    assert.ok(p.host.endsWith("aidodo.kr"), `${p.key} 호스트`);
  }
  const b = emptyPlatformBudgets(AT);
  assert.equal(Object.keys(b.platformBudgets).length, 13);
  for (const key of EXPECTED_KEYS) {
    const bk = b.platformBudgets[key];
    assert.equal(bk.dailyLimitUsd, DEFAULT_PLATFORM_BUDGETS.dailyLimitUsd);
    assert.equal(bk.monthlyLimitUsd, DEFAULT_PLATFORM_BUDGETS.monthlyLimitUsd);
    assert.equal(bk.freeze, false);
    assert.equal(bk.spentTodayUsd, 0);
    assert.equal(bk.spentThisMonthUsd, 0);
    assert.equal(bk.txToday, 0);
    assert.equal(bk.txMonth, 0);
  }
  // 수금 금고 메타가 같은 상태에 붙어 있다
  assert.equal(b.treasury.provider, "Safe");
  assert.equal(b.treasury.threshold, "2-of-3");
  assert.equal(b.treasury.depositOnly, true);
  assert.equal(b.treasury.agentWithdrawAllowed, false);
  assert.equal(b.treasury.agentWithdrawLimitUsd, 0);
  assert.equal(b.treasury.pqcRotation, true);
});

test("treasury: normalizePlatformBudgets — 13개 키 보장·음수/누락 보정·알 수 없는 키 무시·UTC 일/월 롤", () => {
  const norm = normalizePlatformBudgets(
    {
      platformBudgets: {
        pay: { dailyLimitUsd: 1.25, monthlyLimitUsd: 10, freeze: true, spentTodayUsd: 0.4, spentThisMonthUsd: 1.5, txToday: 2, txMonth: 4, dayKey: "2026-12-20", monthKey: "2026-12" },
        kamf: { dailyLimitUsd: -5, monthlyLimitUsd: "abc" },
        bogus: { dailyLimitUsd: 99 },
      },
    },
    AT
  );
  assert.equal(Object.keys(norm.platformBudgets).length, 13);
  assert.equal(norm.platformBudgets.pay.dailyLimitUsd, 1.25);
  assert.equal(norm.platformBudgets.pay.freeze, true);
  assert.equal(norm.platformBudgets.pay.spentTodayUsd, 0.4);
  assert.equal(norm.platformBudgets.kamf.dailyLimitUsd, 0, "음수 한도는 0으로 보정");
  assert.equal(norm.platformBudgets.kamf.monthlyLimitUsd, DEFAULT_PLATFORM_BUDGETS.monthlyLimitUsd);
  assert.equal(norm.platformBudgets.bogus, undefined, "알 수 없는 키는 버린다");

  // 날짜가 바뀌면 일일 누적만 0으로, 월이 바뀌면 월간도 0으로
  const seeded = normalizePlatformBudgets({ platformBudgets: { pay: { spentTodayUsd: 0.4, spentThisMonthUsd: 1.5, txToday: 2, txMonth: 4, dayKey: "2026-12-20", monthKey: "2026-12" } } }, AT);
  const nextDay = normalizePlatformBudgets(seeded, "2026-12-21T00:00:01.000Z");
  assert.equal(nextDay.platformBudgets.pay.spentTodayUsd, 0);
  assert.equal(nextDay.platformBudgets.pay.txToday, 0);
  assert.equal(nextDay.platformBudgets.pay.spentThisMonthUsd, 1.5);
  const nextMonth = normalizePlatformBudgets(seeded, "2027-01-01T00:00:00.000Z");
  assert.equal(nextMonth.platformBudgets.pay.spentTodayUsd, 0);
  assert.equal(nextMonth.platformBudgets.pay.spentThisMonthUsd, 0);
  assert.equal(nextMonth.platformBudgets.pay.txMonth, 0);

  // 호스트 별칭을 플랫폼 키로 받는다
  assert.equal(normalizePlatformKey("pay.aidodo.kr"), "pay");
  assert.equal(normalizePlatformKey("https://kamf.aidodo.kr/?mode=owner"), "kamf");
  assert.equal(normalizePlatformKey("CLOUD"), "cloud");
  assert.equal(normalizePlatformKey("nope"), "");
});

test("treasury: 한 플랫폼(pay)을 정지해도 나머지 11개 버킷과 수금 금고는 그대로다", () => {
  const start = emptyPlatformBudgets(AT);
  const frozen = freezePlatform(start, "pay", true, AT);
  assert.equal(frozen.platformBudgets.pay.freeze, true);
  assert.equal(start.platformBudgets.pay.freeze, false, "원본 상태는 바뀌지 않는다(순수 함수)");

  const blocked = evaluatePlatformSpend(frozen, "pay", { amountUsd: 0.1 }, AT);
  assert.equal(blocked.allowed, false);
  assert.equal(blocked.code, PLATFORM_GUARD_CODES.PLATFORM_FREEZE);
  assert.equal(blocked.treasury.untouched, true);
  assert.equal(blocked.treasury.depositOnly, true);
  assert.equal(blocked.treasury.agentWithdrawAllowed, false);

  // 나머지 11개는 전부 통과하고 그 플랫폼 버킷에만 합산된다
  for (const key of EXPECTED_KEYS.filter((k) => k !== "pay")) {
    const out = evaluateAndRecordPlatform(frozen, key, { amountUsd: 0.1 }, AT);
    assert.equal(out.result.allowed, true, `${key} 는 정지를 풀지 않아도 통과해야 한다`);
    assert.equal(out.result.code, PLATFORM_GUARD_CODES.ALLOWED);
    assert.equal(out.budgets.platformBudgets[key].spentTodayUsd, 0.1);
    assert.equal(out.budgets.platformBudgets.pay.spentTodayUsd, 0, "pay 버킷은 그대로 0");
    assert.equal(out.budgets.platformBudgets.pay.freeze, true);
    assert.deepEqual(out.budgets.treasury, frozen.treasury, "수금 금고 메타는 어느 판정에서도 바뀌지 않는다");
  }

  const sum = summarizePlatformBudgets(frozen, AT);
  assert.equal(sum.total, 13);
  assert.equal(sum.frozenCount, 1);
  assert.equal(sum.activeCount, 12);
  assert.deepEqual(sum.frozen, ["pay"]);
  assert.equal(sum.active.length, 12);
  assert.equal(sum.treasuryUnaffected, true);
  assert.equal(sum.treasury.threshold, "2-of-3");

  // 정지를 풀면 다시 통과한다
  const released = freezePlatform(frozen, "pay", false, AT);
  assert.equal(evaluatePlatformSpend(released, "pay", { amountUsd: 0.1 }, AT).allowed, true);
});

test("treasury: 플랫폼별 일일 한도 — 통과한 결제만 그 버킷에 합산하고 초과분은 차단한다", () => {
  let budgets = normalizePlatformBudgets({ platformBudgets: { kamf: { dailyLimitUsd: 0.25, monthlyLimitUsd: 5 } } }, AT);
  const amt = { amountUsd: 0.1 };
  let out = evaluateAndRecordPlatform(budgets, "kamf", amt, AT);
  assert.equal(out.result.allowed, true);
  budgets = out.budgets;
  out = evaluateAndRecordPlatform(budgets, "kamf", amt, AT);
  assert.equal(out.result.allowed, true);
  budgets = out.budgets;
  assert.equal(budgets.platformBudgets.kamf.spentTodayUsd, 0.2);
  assert.equal(budgets.platformBudgets.kamf.txToday, 2);
  const before = JSON.stringify(budgets);
  out = evaluateAndRecordPlatform(budgets, "kamf", amt, AT);
  assert.equal(out.result.allowed, false);
  assert.equal(out.result.code, PLATFORM_GUARD_CODES.PLATFORM_DAILY_LIMIT_EXCEEDED);
  assert.equal(out.result.spend.remainingDailyUsd, 0.05);
  assert.equal(JSON.stringify(out.budgets), before, "차단된 결제는 어느 버킷도 바꾸지 않는다");
  // 다른 플랫폼은 영향 없음
  assert.equal(budgets.platformBudgets.axc.spentTodayUsd, 0);
  assert.equal(evaluatePlatformSpend(budgets, "axc", amt, AT).allowed, true);
});

test("treasury: 플랫폼별 월간 한도·금액 형식·알 수 없는 플랫폼", () => {
  const budgets = normalizePlatformBudgets({ platformBudgets: { cloud: { dailyLimitUsd: 5, monthlyLimitUsd: 0.15 } } }, AT);
  const first = evaluateAndRecordPlatform(budgets, "cloud", { amountUsd: 0.1 }, AT);
  assert.equal(first.result.allowed, true);
  const second = evaluateAndRecordPlatform(first.budgets, "cloud", { amountUsd: 0.1 }, AT);
  assert.equal(second.result.allowed, false);
  assert.equal(second.result.code, PLATFORM_GUARD_CODES.PLATFORM_MONTHLY_LIMIT_EXCEEDED);

  assert.equal(evaluatePlatformSpend(budgets, "no-such-platform", { amountUsd: 0.1 }, AT).code, PLATFORM_GUARD_CODES.PLATFORM_UNKNOWN);
  assert.equal(evaluatePlatformSpend(budgets, "cloud", { amountUsd: 0 }, AT).code, "INVALID_AMOUNT");
  assert.equal(evaluatePlatformSpend(budgets, "cloud", { amountUsd: -1 }, AT).code, "INVALID_AMOUNT");
  assert.equal(evaluatePlatformSpend(budgets, "cloud.aidodo.kr", { amountUsd: 0.05 }, AT).allowed, true, "호스트 별칭 허용");
});

test("treasury: resetPlatformSpending 은 누적 지출만 0으로 되돌리고 한도·정지·수금 금고는 유지한다", () => {
  let b = freezePlatform(emptyPlatformBudgets(AT), "cs", true, AT);
  b = evaluateAndRecordPlatform(b, "geo", { amountUsd: 0.1 }, AT).budgets;
  assert.equal(b.platformBudgets.geo.spentTodayUsd, 0.1);
  const r = resetPlatformSpending(b, AT);
  assert.equal(r.platformBudgets.geo.spentTodayUsd, 0);
  assert.equal(r.platformBudgets.geo.txToday, 0);
  assert.equal(r.platformBudgets.geo.dailyLimitUsd, b.platformBudgets.geo.dailyLimitUsd);
  assert.equal(r.platformBudgets.cs.freeze, true, "정지 상태는 유지");
  assert.deepEqual(r.treasury, b.treasury);
});

test("treasury: 수금 금고 메타는 어떤 입력이 와도 완화되지 않는다 (Safe 2-of-3 입금 전용·에이전트 출금 한도 0·PQC 로테이션)", () => {
  const t = normalizeTreasury({
    provider: "EOA",
    threshold: "1-of-1",
    depositOnly: false,
    agentWithdrawAllowed: true,
    agentWithdrawLimitUsd: 999,
    custody: true,
    privateKeyStored: true,
    receiveOnly: false,
    pqcRotation: false,
    pqcRotationDays: 9999,
  });
  assert.equal(t.provider, "Safe");
  assert.equal(t.threshold, "2-of-3");
  assert.equal(t.depositOnly, true);
  assert.equal(t.agentWithdrawAllowed, false);
  assert.equal(t.agentWithdrawLimitUsd, 0);
  assert.equal(t.custody, false);
  assert.equal(t.privateKeyStored, false);
  assert.equal(t.receiveOnly, true);
  assert.equal(t.pqcRotation, true);
  assert.equal(t.pqcRotationDays, 90, "로테이션 주기는 7~90일로 클램프");
  assert.equal(normalizeTreasury({ pqcRotationDays: 1 }).pqcRotationDays, 7);
  assert.equal(TREASURY_MODEL.threshold, "2-of-3");
  assert.equal(TREASURY_MODEL.agentWithdrawLimitUsd, 0);
  assert.deepEqual([...TREASURY_MODEL.pqcSchemes], ["ML-DSA-65", "FALCON-512"]);
});

test("treasury: 수금 금고는 입금만 받고 에이전트 출금은 0원도 차단한다", () => {
  const dep = evaluateTreasuryAction({}, { type: "deposit", actor: "customer", amountUsd: 120, at: AT });
  assert.equal(dep.allowed, true);
  assert.equal(dep.code, TREASURY_CODES.TREASURY_DEPOSIT_ACCEPTED);
  for (const amountUsd of [0.000001, 0.1, 1000000]) {
    const out = evaluateTreasuryAction({}, { type: "withdraw", actor: "agent", amountUsd, at: AT });
    assert.equal(out.allowed, false, `agent withdraw ${amountUsd}`);
    assert.equal(out.code, TREASURY_CODES.TREASURY_AGENT_WITHDRAWAL_BLOCKED);
    assert.equal(out.treasury.agentWithdrawLimitUsd, 0);
  }
  // AI 별칭도 막는다
  assert.equal(evaluateTreasuryAction({}, { type: "withdraw", actor: "ai", amountUsd: 1, at: AT }).code, TREASURY_CODES.TREASURY_AGENT_WITHDRAWAL_BLOCKED);
  // 사람도 자동 출금은 없다 — Safe 2-of-3 멀티시그 승인 필요
  const human = evaluateTreasuryAction({}, { type: "withdraw", actor: "human", amountUsd: 100, at: AT });
  assert.equal(human.allowed, false);
  assert.equal(human.code, TREASURY_CODES.TREASURY_MULTISIG_REQUIRED);
  assert.equal(evaluateTreasuryAction({}, { type: "sweep", actor: "agent" }, AT).code, TREASURY_CODES.TREASURY_ACTION_NOT_ALLOWED);
});

test("remittance: 글로벌 급여·송금 파트너 레일 — 비수탁 오케스트레이션 파라미터와 권장안(SentBe 메인 · Hanpass · GME Remit 보완)", () => {
  assert.equal(REMITTANCE_PARTNER_RAIL.partnerRail, "licensed_remittance_partner");
  assert.equal(REMITTANCE_PARTNER_RAIL.custody, false);
  assert.equal(REMITTANCE_PARTNER_RAIL.status, "법인 설립 후 파트너 제휴 대기");
  // 메인 레일: SentBe (SENDA B2B API · Kala)
  assert.equal(REMITTANCE_PARTNER_RAIL.mainRail.name, "SentBe");
  assert.equal(REMITTANCE_PARTNER_RAIL.mainRail.priority, 1);
  assert.ok(REMITTANCE_PARTNER_RAIL.mainRail.products.includes("SENDA B2B API"));
  assert.ok(REMITTANCE_PARTNER_RAIL.mainRail.products.includes("Kala"));
  assert.ok(REMITTANCE_PARTNER_RAIL.mainRail.coverage.includes("174개국"));
  // 베트남·현장 수령 보완 레일: Hanpass · GME Remit
  const sup = REMITTANCE_PARTNER_RAIL.supplementaryRails;
  assert.equal(sup.length, 2);
  const hanpass = sup.find((r) => r.id === "hanpass");
  const gme = sup.find((r) => r.id === "gme");
  assert.ok(hanpass && hanpass.name === "Hanpass");
  assert.ok(hanpass.coverage.includes("BIDV") && hanpass.coverage.includes("100+") && hanpass.coverage.includes("캐시픽업"));
  assert.ok(gme && gme.name === "GME Remit");
  assert.ok(gme.products.includes("SPS") && gme.products.includes("VAS B2B API"));
  // 원칙: 자금 미보관 · 인가 파트너 수행 · 법인 설립 후 제휴 대기
  assert.ok(REMITTANCE_PARTNER_RAIL.principles.some((p) => p.includes("보관하지 않습니다")));
  assert.ok(REMITTANCE_PARTNER_RAIL.principles.some((p) => p.includes("라이선스 파트너")));
  assert.ok(REMITTANCE_PARTNER_RAIL.principles.some((p) => p.includes("법인 설립 후")));
});
