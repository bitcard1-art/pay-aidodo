// 스마트 라우팅.
//
// 입력: 결제자(payer) 관할, 수취인(payee) 관할, 통화, 결제수단 선호, 정산 엔티티(KR·HK).
// 출력: 주 경로(primary) + 대체 경로 + 차단된 경로(blocked) + 적용된 가드 + 선택된 엔티티.
//
// 최우선 규칙:
//   1) "payer 또는 payee 가 KR 이면 crypto 레일은 후보에조차 올리지 않는다."
//      선호(methodPreference)가 stablecoin 이어도 예외가 없다.
//   2) 국내 수취인(payee KR)은 정산 엔티티가 한국 법인으로 고정된다.
//   3) 그 밖의 해외 거래는 홍콩 법인(글로벌 허브)이 Stripe HK·Airwallex·Statrys 로 정산한다.

import { RAILS, railOf } from "./fees.js";
import {
  LEGAL_GUARD_CODES,
  LEGAL_GUARDS,
  STABLECOIN_ALLOWED_JURISDICTIONS,
  isCryptoRail,
  LegalGuardError,
} from "./legal.js";
import { resolveEntity } from "./entities.js";

const PREFERENCES = new Set(["auto", "tax_invoice", "transfer", "card", "wire", "stablecoin", "partner_fiat"]);

/** 선호 결제수단 → 엔티티별 레일. */
const PREFERENCE_TO_RAIL = {
  tax_invoice: { KR: "kr_tax_invoice", HK: "airwallex_usd" },
  transfer: { KR: "krw_transfer", HK: "airwallex_usd" },
  card: { KR: "kr_pg_card", HK: "stripe_hk_card" },
  wire: { KR: "usd_wire_tt", HK: "usd_wire_tt" },
  stablecoin: { KR: "stablecoin_partner", HK: "stripe_hk_stablecoin" },
  partner_fiat: { KR: "partner_fiat_kr", HK: "partner_fiat_global" },
};

export function normalizeRegion(value) {
  const s = String(value || "").trim().toUpperCase();
  if (!s) return "UNKNOWN";
  if (s === "KOREA" || s === "KR" || s === "KOR" || s === "SOUTH KOREA" || s === "대한민국" || s === "한국") {
    return "KR";
  }
  if (/^[A-Z]{2}$/.test(s)) return s;
  return "UNKNOWN";
}

export function isKorea(ctx = {}) {
  return (
    normalizeRegion(ctx.payerRegion) === "KR" ||
    normalizeRegion(ctx.payeeRegion) === "KR" ||
    normalizeRegion(ctx.payeeJurisdiction) === "KR"
  );
}

/** 이 거래에서 스테이블코인 직접 수취가 법적으로 가능한지. */
export function stablecoinEligibility(ctx = {}) {
  if (isKorea(ctx)) {
    return { allowed: false, guard: LEGAL_GUARD_CODES.KR_DIRECT_CRYPTO_BLOCKED };
  }
  const jurisdiction = normalizeRegion(ctx.payeeJurisdiction || ctx.payeeRegion);
  const verified = ctx.stablecoinJurisdictionVerified === true;
  if (!verified && !STABLECOIN_ALLOWED_JURISDICTIONS.includes(jurisdiction)) {
    return { allowed: false, guard: LEGAL_GUARD_CODES.STABLECOIN_JURISDICTION_REVIEW, jurisdiction };
  }
  return { allowed: true, guard: null, jurisdiction };
}

function railAccepts(rail, ctx) {
  const payer = normalizeRegion(ctx.payerRegion);
  const payee = normalizeRegion(ctx.payeeRegion || ctx.payeeJurisdiction);
  const payerOk = rail.payerRegions.includes("*") || rail.payerRegions.includes(payer);
  const payeeOk = rail.payeeRegions.includes("*") || rail.payeeRegions.includes(payee);
  return payerOk && payeeOk;
}

/**
 * 후보 레일 목록(선호 반영 전 기본 순서).
 * 엔티티는 라우터가 정한다: payee KR → KR 고정, 그 밖 → 요청값(기본 HK).
 */
export function candidateRailIds(ctx = {}) {
  const payer = normalizeRegion(ctx.payerRegion);
  const payee = normalizeRegion(ctx.payeeRegion || ctx.payeeJurisdiction);
  const entity = resolveEntity({ entity: ctx.entity, payeeRegion: payee });
  const stable = stablecoinEligibility({ ...ctx, payerRegion: payer, payeeRegion: payee });
  let ids;

  if (payee === "KR") {
    ids = payer === "KR"
      ? ["kr_tax_invoice", "krw_transfer", "kr_pg_card"]
      : ["partner_fiat_kr", "usd_wire_tt", "usd_card"];
  } else if (entity.id === "HK") {
    // 홍콩 법인(글로벌 허브): 달러 수취(Statrys·Airwallex), Stripe HK 카드·USDC → USD/HKD.
    // auto 는 가장 값싼 법정화폐 수취(Statrys)를 먼저 쓰고, 스테이블코인은 선호·허용 관할에서만 고른다.
    ids = stable.allowed
      ? ["statrys_usd", "airwallex_usd", "stripe_hk_stablecoin", "stripe_hk_card", "partner_fiat_global", "usd_wire_tt"]
      : ["statrys_usd", "airwallex_usd", "stripe_hk_card", "partner_fiat_global", "usd_wire_tt"];
  } else {
    // 한국 법인이 해외 법인에 지급/수취: 법정화폐만.
    ids = ["partner_fiat_global", "usd_wire_tt", "usd_card"];
  }

  return ids.filter((id) => railAccepts(railOf(id), { payerRegion: payer, payeeRegion: payee }));
}

/** 선호 결제수단을 반영해 후보를 정렬한다. */
export function orderByPreference(ids, methodPreference = "auto", ctx = {}) {
  const pref = String(methodPreference || "auto").toLowerCase();
  if (!PREFERENCES.has(pref) || pref === "auto") return ids.slice();
  const entity = resolveEntity({ entity: ctx.entity, payeeRegion: normalizeRegion(ctx.payeeRegion) });
  const wanted = (PREFERENCE_TO_RAIL[pref] || {})[entity.id] || null;
  if (!wanted) return ids.slice();
  const first = ids.filter((id) => id === wanted);
  return first.concat(ids.filter((id) => id !== wanted));
}

/**
 * 라우팅 결정.
 * @returns {{
 *   primary: object|null, alternatives: object[], blocked: object[],
 *   guards: object[], requestedRail: string|null, cryptoEligible: boolean,
 *   entity: object, regions: {payerRegion: string, payeeRegion: string}
 * }}
 */
export function resolveRoutes(ctx = {}) {
  const payerRegion = normalizeRegion(ctx.payerRegion);
  const payeeRegion = normalizeRegion(ctx.payeeRegion || ctx.payeeJurisdiction);
  const methodPreference = String(ctx.methodPreference || "auto").toLowerCase();
  const entity = resolveEntity({ entity: ctx.entity, payeeRegion });
  const guardCtx = { ...ctx, payerRegion, payeeRegion };
  const stable = stablecoinEligibility(guardCtx);
  const ids = orderByPreference(candidateRailIds(guardCtx), methodPreference, { ...guardCtx, entity: entity.id });
  const rails = ids.map(railOf);
  const chosenIds = rails.map((r) => r.id);

  const blocked = [];
  const guards = [];
  const requestedRail = (PREFERENCE_TO_RAIL[methodPreference] || {})[entity.id] || null;

  if (requestedRail) {
    const requested = RAILS[requestedRail];
    if (isCryptoRail(requested) && !chosenIds.includes(requested.id)) {
      const guard = stable.guard || LEGAL_GUARD_CODES.STABLECOIN_JURISDICTION_REVIEW;
      blocked.push({
        railId: requested.id,
        guard,
        messageKo: LEGAL_GUARDS[guard].detailKo,
        messageEn: LEGAL_GUARDS[guard].detailEn,
      });
      guards.push(LEGAL_GUARDS[guard]);
    } else if (!chosenIds.includes(requested.id)) {
      blocked.push({
        railId: requested.id,
        guard: "RAIL_NOT_AVAILABLE_FOR_JURISDICTION",
        messageKo: "선호한 결제수단이 이 거래의 관할 조합에서 제공되지 않아 대체 경로로 라우팅했습니다.",
        messageEn: "The preferred method is not available for this jurisdiction pair; an alternative route is used.",
      });
    }
  }

  if (!isKorea(guardCtx) && !stable.allowed && methodPreference === "stablecoin") {
    if (!guards.some((g) => g.code === stable.guard)) guards.push(LEGAL_GUARDS[stable.guard]);
  }

  return {
    primary: rails[0] || null,
    alternatives: rails.slice(1),
    blocked,
    guards,
    requestedRail,
    cryptoEligible: stable.allowed,
    entity: { id: entity.id, nameKo: entity.nameKo, nameEn: entity.nameEn, roleKo: entity.roleKo, roleEn: entity.roleEn },
    regions: { payerRegion, payeeRegion },
  };
}

/**
 * 특정 레일을 실제로 열어도 되는지 확인. 열 수 없으면 LegalGuardError.
 * createPaymentIntent 와 파트너 어댑터 호출 직전에 모두 사용한다.
 */
export function assertRailAllowed(railId, ctx = {}) {
  const rail = railOf(railId);
  if (!isCryptoRail(rail)) return true;
  if (String(rail.entity || "").toUpperCase() === "KR") {
    throw new LegalGuardError(LEGAL_GUARD_CODES.KR_DIRECT_CRYPTO_BLOCKED, ctx);
  }
  const stable = stablecoinEligibility(ctx);
  if (!stable.allowed) throw new LegalGuardError(stable.guard, ctx);
  return true;
}
