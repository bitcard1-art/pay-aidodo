// PPR 가드레일 — 사람 승인선과 일일 한도.
//
// 원칙:
//   1) 환불·수동 정산 확정은 AI 가 혼자 실행하지 않는다. 항상 awaiting_approval.
//   2) 일일 한도를 넘는 결제 인텐트는 held_for_review 로 보류한다.
//   3) 승인은 정해진 역할(owner · finance_manager · admin)만 할 수 있다.

import { LEGAL_GUARD_CODES } from "./legal.js";

export const DEFAULT_POLICY = Object.freeze({
  refundsRequireApproval: true,
  manualSettlementRequiresApproval: true,
  approverRoles: ["owner", "finance_manager", "admin"],
  dailyLimits: {
    KRW: 50_000_000, // 5천만 원
    USD: 10_000_000, // $100,000 (센트)
    USDC: 10_000_000,
    USDT: 10_000_000,
  },
  // 한도 초과 시 차단하지 않고 보류(사람이 확인 후 승인).
  onLimitExceeded: "hold",
});

export function resolvePolicy(overrides = {}) {
  const merged = {
    ...DEFAULT_POLICY,
    ...overrides,
    approverRoles: Array.isArray(overrides.approverRoles)
      ? overrides.approverRoles.slice()
      : DEFAULT_POLICY.approverRoles.slice(),
    dailyLimits: { ...DEFAULT_POLICY.dailyLimits, ...(overrides.dailyLimits || {}) },
  };
  return merged;
}

export function requiresHumanApproval(actionType, policy = DEFAULT_POLICY) {
  if (actionType === "refund") return policy.refundsRequireApproval !== false;
  if (actionType === "manual_settlement") return policy.manualSettlementRequiresApproval !== false;
  return false;
}

export function canApprove(role, policy = DEFAULT_POLICY) {
  return policy.approverRoles.includes(String(role || ""));
}

export function dailyLimitFor(policy, currency) {
  const limit = policy.dailyLimits[String(currency || "").toUpperCase()];
  return Number.isInteger(limit) ? limit : 0;
}

/**
 * @returns {{ok: boolean, code?: string, limitMinor: number, usedMinor: number, remainingMinor: number}}
 */
export function checkDailyLimit({ policy, currency, amountMinor, usedMinor = 0 }) {
  const limitMinor = dailyLimitFor(policy, currency);
  const remainingBefore = limitMinor - usedMinor;
  const ok = amountMinor <= remainingBefore;
  return {
    ok,
    code: ok ? undefined : LEGAL_GUARD_CODES.DAILY_LIMIT_EXCEEDED,
    limitMinor,
    usedMinor,
    remainingMinor: remainingBefore,
  };
}
