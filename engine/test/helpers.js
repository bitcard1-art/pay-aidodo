import { createOrchestrator } from "../src/orchestrator.js";
import { createAdapterRegistry } from "../src/adapters/index.js";
import { sequentialIdFactory } from "../src/ids.js";
import { TraceChain } from "../src/trace.js";

export const FIXED_NOW = new Date("2026-12-11T15:00:00.000Z");
export const FIXED_TS = Math.floor(FIXED_NOW.getTime() / 1000);
export const WEBHOOK_SECRET = "whsec_test_aidodo_pay";

export function clock(value = FIXED_NOW) {
  return () => new Date(value.getTime());
}

export function makeOrchestrator(overrides = {}) {
  const now = overrides.now || clock();
  return createOrchestrator({
    now,
    idFactory: sequentialIdFactory(1),
    trace: new TraceChain({ now }),
    adapters: createAdapterRegistry({ mode: "sandbox", now }),
    webhookSecret: "whsec_test_aidodo_pay",
    ...overrides,
  });
}
export const KR_INTENT = {
  platform: "aidodo-pro",
  tenantId: "krsys",
  amount: 1_200_000,
  currency: "KRW",
  payerRegion: "KR",
  payeeRegion: "KR",
  methodPreference: "auto",
};

export function usdIntent(extra = {}) {
  return {
    platform: "cloud-aidodo",
    tenantId: "tenant-us",
    amount: 10_000,
    currency: "USD",
    payerRegion: "US",
    payeeRegion: "US",
    methodPreference: "auto",
    ...extra,
  };
}
