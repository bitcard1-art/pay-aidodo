// 법적 가드레일의 핵심: 대한민국이 당사자인 거래에서는 스테이블코인 직접 수취를
// 라우팅하지 않는다. 모든 관할 조합 × 선호 × 통화를 돌려 확인한다.

import test from "node:test";
import assert from "node:assert/strict";

import { resolveRoutes, assertRailAllowed, candidateRailIds } from "../src/routing.js";
import { LegalGuardError, LEGAL_GUARD_CODES, isCryptoRail } from "../src/legal.js";
import { RAILS } from "../src/fees.js";
import { makeOrchestrator } from "./helpers.js";

const REGIONS = ["KR", "US", "VN", "UNKNOWN"];
const METHODS = ["auto", "tax_invoice", "transfer", "card", "wire", "stablecoin", "partner_fiat"];
const CURRENCIES = ["KRW", "USD", "USDC"];

test("KR 가 당사자면 모든 조합에서 crypto 레일이 후보에 오르지 않는다", () => {
  let checked = 0;
  for (const payerRegion of REGIONS) {
    for (const payeeRegion of REGIONS) {
      if (payerRegion !== "KR" && payeeRegion !== "KR") continue;
      for (const methodPreference of METHODS) {
        for (const entity of ["KR", "HK", "auto"]) {
          const candidates = candidateRailIds({ payerRegion, payeeRegion, methodPreference, entity });
          for (const id of candidates) {
            assert.equal(RAILS[id].kind, "fiat", `${payerRegion}->${payeeRegion} ${methodPreference} ${entity} 후보에 ${id}`);
          }
          for (const currency of CURRENCIES) {
            const routes = resolveRoutes({ payerRegion, payeeRegion, methodPreference, currency, entity });
            if (routes.primary) {
              assert.equal(routes.primary.kind, "fiat", `${payerRegion}->${payeeRegion} ${methodPreference} ${currency} ${entity}`);
            }
            for (const alt of routes.alternatives) assert.equal(alt.kind, "fiat");
            assert.equal(routes.cryptoEligible, false);
            if (methodPreference === "stablecoin") {
              assert.equal(routes.blocked.length, 1);
              assert.equal(routes.blocked[0].guard, LEGAL_GUARD_CODES.KR_DIRECT_CRYPTO_BLOCKED);
            }
          }
        }
        checked += 1;
      }
    }
  }
  assert.ok(checked >= 40, `조합 ${checked}개를 확인`);
});

test("국내 수취인 + 해외 바이어 + stablecoin 선호 → 원화 법정화폐 정산으로 대체된다", () => {
  const routes = resolveRoutes({
    payerRegion: "US",
    payeeRegion: "KR",
    methodPreference: "stablecoin",
    currency: "USD",
  });
  assert.equal(routes.cryptoEligible, false);
  assert.equal(routes.primary.id, "partner_fiat_kr");
  assert.equal(routes.primary.kind, "fiat");
  assert.equal(routes.blocked[0].railId, "stablecoin_partner");
  assert.equal(routes.blocked[0].guard, "KR_DIRECT_CRYPTO_BLOCKED");
  assert.ok(routes.alternatives.some((r) => r.id === "usd_wire_tt"));
});

test("국내 법인이 해외 법인에 지급할 때도 crypto 레일은 열리지 않는다", () => {
  const routes = resolveRoutes({
    payerRegion: "KR",
    payeeRegion: "US",
    methodPreference: "stablecoin",
    currency: "USD",
  });
  assert.equal(routes.primary.kind, "fiat");
  assert.ok(["statrys_usd", "airwallex_usd", "stripe_hk_card", "partner_fiat_global", "usd_wire_tt"].includes(routes.primary.id));
  assert.equal(routes.blocked[0].guard, "KR_DIRECT_CRYPTO_BLOCKED");
});

test("assertRailAllowed 는 KR 맥락에서 LegalGuardError(KR_DIRECT_CRYPTO_BLOCKED)를 던진다", () => {
  assert.throws(
    () => assertRailAllowed("stablecoin_partner", { payerRegion: "US", payeeRegion: "KR" }),
    (err) => err instanceof LegalGuardError && err.code === "KR_DIRECT_CRYPTO_BLOCKED"
  );
  assert.throws(
    () => assertRailAllowed("stablecoin_partner", { payerRegion: "KR", payeeRegion: "US" }),
    (err) => err instanceof LegalGuardError && err.code === "KR_DIRECT_CRYPTO_BLOCKED"
  );
  assert.equal(assertRailAllowed("stablecoin_partner", { payerRegion: "US", payeeRegion: "US" }), true);
  assert.equal(assertRailAllowed("krw_transfer", { payerRegion: "KR", payeeRegion: "KR" }), true);
});

test("createPaymentIntent: KR 수취인에게 stablecoin 을 요청해도 crypto 인텐트는 만들어지지 않는다", async () => {
  const pay = makeOrchestrator();
  const { ok, intent } = await pay.createPaymentIntent({
    platform: "b2b-aidodo",
    tenantId: "kr-payee",
    amount: 25_000,
    currency: "USD",
    payerRegion: "US",
    payeeRegion: "KR",
    methodPreference: "stablecoin",
  });
  assert.equal(ok, true);
  assert.equal(intent.railKind, "fiat");
  assert.equal(intent.railId, "partner_fiat_kr");
  assert.equal(intent.legalGuard, "KR_DIRECT_CRYPTO_BLOCKED");
  assert.equal(intent.requestedRail, "stablecoin_partner");
  assert.ok(intent.blockedRails.some((b) => b.railId === "stablecoin_partner"));

  const trace = pay.listTrace(intent.id);
  assert.ok(trace.some((e) => e.type === "legal_guard.applied" && e.data.code === "KR_DIRECT_CRYPTO_BLOCKED"));
  assert.ok(trace.every((e) => !String(e.data && e.data.railId ? e.data.railId : "").includes("stablecoin")));

  // 저장된 모든 인텐트 중 crypto 레일은 하나도 없다.
  const all = [...pay.store.intents.values()];
  assert.equal(all.filter((i) => isCryptoRail(RAILS[i.railId])).length, 0);
});

test("KRW 국내 결제는 세금계산서·계좌이체·PG 중 하나로만 라우팅된다", async () => {
  const pay = makeOrchestrator();
  for (const methodPreference of ["auto", "tax_invoice", "transfer", "card"]) {
    const { intent } = await pay.createPaymentIntent({
      platform: "aidodo-pro",
      tenantId: `kr-${methodPreference}`,
      amount: 400_000,
      currency: "KRW",
      payerRegion: "KR",
      payeeRegion: "KR",
      methodPreference,
    });
    assert.ok(["kr_tax_invoice", "krw_transfer", "kr_pg_card"].includes(intent.railId), intent.railId);
    assert.equal(intent.legalGuard, null);
    assert.equal(intent.settlementCurrency, "KRW");
  }
});
