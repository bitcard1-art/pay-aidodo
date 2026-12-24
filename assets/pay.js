/* AIDODO Pay — language toggle, fee simulator and inquiry form.
   Korean is the source text in the HTML; window.PAY_EN holds the English text.
   Loaded as an ES module; the simulator maths live in ./sim.js (shared with engine tests). */

import { quote, ORCHESTRATION_PCT } from "./sim.js";
import { microQuote, MICRO } from "./micro.js";

const DICTS = {
  en: window.PAY_EN || {},
  ja: window.PAY_JA || {},
  zh: window.PAY_ZH || {},
  vi: window.PAY_VI || {},
};
const LANGS = ["ko", "en", "ja", "zh", "vi"];
const HLANG_ATTR = { ko: "ko", en: "en", ja: "ja", zh: "zh-Hans", vi: "vi" };
function normalizeLang(v) {
  const l = String(v || "").toLowerCase();
  if (l === "ja" || l === "jp") return "ja";
  if (l === "zh" || l.indexOf("zh-") === 0) return "zh";
  if (l === "vi" || l === "vn") return "vi";
  if (l === "en") return "en";
  return "ko";
}

/* ---------- capture Korean source ---------- */
const nodes = Array.from(document.querySelectorAll("[data-i18n]"));
const KO = {};
nodes.forEach((el) => {
  KO[el.getAttribute("data-i18n")] = el.innerHTML;
});

const attrNodes = Array.from(document.querySelectorAll("[data-i18n-ph]"));
const PH_KO = {};
attrNodes.forEach((el) => {
  PH_KO[el.getAttribute("data-i18n-ph")] = el.getAttribute("placeholder") || "";
});

const altNodes = Array.from(document.querySelectorAll("[data-i18n-alt]"));
const ALT_KO = {};
altNodes.forEach((el) => {
  ALT_KO[el.getAttribute("data-i18n-alt")] = el.getAttribute("alt") || "";
});

const ariaNodes = Array.from(document.querySelectorAll("[data-i18n-aria]"));
const ARIA_KO = {};
ariaNodes.forEach((el) => {
  ARIA_KO[el.getAttribute("data-i18n-aria")] = el.getAttribute("aria-label") || "";
});

const titleNodes = Array.from(document.querySelectorAll("[data-i18n-title]"));
const TITLE_KO = {};
titleNodes.forEach((el) => {
  TITLE_KO[el.getAttribute("data-i18n-title")] = el.getAttribute("title") || "";
});

const labelNodes = Array.from(document.querySelectorAll("[data-i18n-label]"));
const LABEL_KO = {};
labelNodes.forEach((el) => {
  LABEL_KO[el.getAttribute("data-i18n-label")] = el.getAttribute("data-label") || "";
});

const koTitle = document.title;
const descEl = document.querySelector('meta[name="description"]');
const koDesc = descEl ? descEl.getAttribute("content") : "";

let current = "ko";

function tr(key, ko) {
  if (current !== "ko") {
    const d = DICTS[current];
    if (d && typeof d[key] === "string") return d[key];
  }
  return ko;
}

function applyLang(lang) {
  current = normalizeLang(lang);
  const D = current === "ko" ? null : DICTS[current] || {};
  const dict = current === "ko" ? KO : D;
  nodes.forEach((el) => {
    const k = el.getAttribute("data-i18n");
    const v = Object.prototype.hasOwnProperty.call(dict, k) ? dict[k] : KO[k];
    if (typeof v === "string") el.innerHTML = v;
  });
  attrNodes.forEach((el) => {
    const k = el.getAttribute("data-i18n-ph");
    const v = current !== "ko" && typeof dict[k] === "string" ? dict[k] : PH_KO[k];
    if (typeof v === "string") el.setAttribute("placeholder", v);
  });
  altNodes.forEach((el) => {
    const k = el.getAttribute("data-i18n-alt");
    const v = current !== "ko" && typeof dict[k] === "string" ? dict[k] : ALT_KO[k];
    if (typeof v === "string") el.setAttribute("alt", v);
  });
  ariaNodes.forEach((el) => {
    const k = el.getAttribute("data-i18n-aria");
    const v = current !== "ko" && typeof dict[k] === "string" ? dict[k] : ARIA_KO[k];
    if (typeof v === "string") el.setAttribute("aria-label", v);
  });
  titleNodes.forEach((el) => {
    const k = el.getAttribute("data-i18n-title");
    const v = current !== "ko" && typeof dict[k] === "string" ? dict[k] : TITLE_KO[k];
    if (typeof v === "string") el.setAttribute("title", v);
  });
  labelNodes.forEach((el) => {
    const k = el.getAttribute("data-i18n-label");
    const v = current !== "ko" && typeof dict[k] === "string" ? dict[k] : LABEL_KO[k];
    if (typeof v === "string") el.setAttribute("data-label", v);
  });
  document.documentElement.setAttribute("lang", HLANG_ATTR[current] || current);
  document.title = current !== "ko" && dict.metaTitle ? dict.metaTitle : koTitle;
  if (descEl) descEl.setAttribute("content", current !== "ko" && dict.metaDesc ? dict.metaDesc : koDesc);
  const langSel = document.querySelector("[data-lang-select]");
  if (langSel) langSel.value = current;
  const langCode = document.querySelector("[data-lang-code]");
  if (langCode) langCode.textContent = current.toUpperCase();
  try {
    localStorage.setItem("aidodo-pay-lang", current);
  } catch (e) {}
  try {
    const u = new URL(location.href);
    if (current === "ko") u.searchParams.delete("lang");
    else u.searchParams.set("lang", current);
    history.replaceState(null, "", u.toString());
  } catch (e) {}
  renderSim();
  renderMicro();
}

const langSelect = document.querySelector("[data-lang-select]");
if (langSelect) langSelect.addEventListener("change", () => applyLang(langSelect.value));

/* ---------- reveal on scroll ---------- */
(() => {
  const items = document.querySelectorAll(".reveal");
  if (!items.length) return;
  if (!("IntersectionObserver" in window)) {
    items.forEach((el) => el.classList.add("in"));
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          e.target.classList.add("in");
          io.unobserve(e.target);
        }
      });
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.05 }
  );
  items.forEach((el) => io.observe(el));
})();

/* ---------- fee simulator ---------- */
const simAmount = document.getElementById("simAmount");
const simRange = document.getElementById("simRange");
const simPayer = document.getElementById("simPayer");
const simPayee = document.getElementById("simPayee");
const simMethod = document.getElementById("simMethod");
const simCriterion = document.getElementById("simCriterion");
const out = {
  entity: document.getElementById("simEntity"),
  rail: document.getElementById("simRail"),
  meta: document.getElementById("simMeta"),
  reason: document.getElementById("simReason"),
  basis: document.getElementById("simBasis"),
  orchPayout: document.getElementById("simOrchPayout"),
  netPayout: document.getElementById("simNetPayout"),
  netMeta: document.getElementById("simNetMeta"),
  partnerFee: document.getElementById("simPartnerFee"),
  orchFee: document.getElementById("simOrchFee"),
  fee: document.getElementById("simFee"),
  feeRate: document.getElementById("simFeeRate"),
  legacy: document.getElementById("simLegacy"),
  saving: document.getElementById("simSaving"),
  savingPct: document.getElementById("simSavingPct"),
  payout: document.getElementById("simPayout"),
  payoutMeta: document.getElementById("simPayoutMeta"),
  block: document.getElementById("simBlock"),
  alts: document.getElementById("simAlts"),
};

function usd(value) {
  const n = Number(value) || 0;
  const a = Math.abs(n);
  return (
    (n < 0 ? "-$" : "$") +
    a.toLocaleString("en-US", {
      minimumFractionDigits: Number.isInteger(a) ? 0 : 2,
      maximumFractionDigits: 2,
    })
  );
}

function clampAmount(raw) {
  let n = Math.round((Number(raw) || 0) / 500) * 500;
  if (n < 1000) n = 1000;
  if (n > 500000) n = 500000;
  return n;
}

/** 파트너 코드 → 화면에 보여 줄 이름. */
function partnerName(code) {
  const map = {
    triplea: "Triple-A",
    stripe_hk: tr("partnerGlobalReview", "글로벌 파트너(검토)"),
    stripe: "Stripe",
    wire_bank: tr("partnerWireBank", "외국환은행"),
    statrys: "Statrys",
    airwallex: "Airwallex",
    domestic_bank: tr("partnerDomesticBank", "국내 은행"),
    kr_pg: tr("partnerKrPg", "국내 PG"),
  };
  return map[code] || code;
}

/** 추천 이유 한 줄 — 기준 문장 + 이 경로의 정산 조건(통화·속도·고정비·환전). */
function reasonHtml(r) {
  const cur = r.settlementCurrency;
  const curLabel = cur === "KRW" ? tr("simCurKrw", "원화(KRW)") : cur === "USDC" ? "USDC" : tr("simCurUsd", "달러(USD)");
  const clause = {
    balanced: tr("simReasonBalanced", "<b>균형 추천(D+1·원화)</b> — 속도와 비용을 함께 보는 기본 기준으로 골랐습니다."),
    cheapest: tr("simReasonCheapest", "<b>최저 비용 우선</b> — 이 거래에서 총비용이 가장 낮습니다({fee})."),
    fastest: tr("simReasonFastest", "<b>빠른 정산 우선</b> — 후보 중 입금이 가장 빠릅니다."),
    krw: tr("simReasonKrw", "<b>원화 수취 우선</b> — 원화 계좌로 직접 입금되어 별도 환전이 필요 없습니다."),
    krwFallback: tr("simReasonKrwFallback", "<b>원화 수취</b> — 이 관할 조합에는 원화 입금 경로가 없어 기본 추천으로 계산했습니다."),
    manual: tr("simReasonManual", "<b>직접 선택</b> — 결제수단 선호에 따라 고른 경로입니다."),
  }[r.reasonKey] || "";
  const parts = [
    tpl(tr("simReasonCurTpl", "{c} 정산 · {e}"), { c: curLabel, e: current === "ko" ? r.settlementEta : r.settlementEtaEn }),
    r.fixedUsd > 0
      ? tpl(tr("simReasonFixedTpl", "고정 {f}"), { f: usd(r.fixedUsd) })
      : tr("simReasonNoFixed", "고정 수수료 없음"),
    cur === "KRW"
      ? tr("simReasonFxNone", "별도 환전 없음(스프레드 별도)")
      : tr("simReasonFxSeparate", "원화 전환 시 환전 스프레드·중개은행 수수료 별도"),
  ];
  const head = r.reasonKey === "cheapest" ? tpl(clause, { fee: usd(r.totalFeeUsd) }) : clause;
  return `${head} <span class="d">${parts.join(" · ")}</span>`;
}

/** 비교 기준 차이와 예상 절감 범위 안내. */
function basisHtml(r) {
  if (!r.legacyApplicable) {
    return tr(
      "simBasisDom",
      "<b>국내 거래입니다.</b> 해외 카드·송금(3.5~4.5%)과 비교하지 않고, 같은 국내 수단끼리 비용을 계산했습니다. AIDODO 이용료 0.5%는 자금에서 차감하지 않고 월말 인보이스로 별도 청구합니다."
    );
  }
  const low = Math.min(r.savings.lowUsd, r.savings.highUsd);
  const high = Math.max(r.savings.lowUsd, r.savings.highUsd);
  return tpl(
    tr(
      "simBasisTpl",
      "<b>비교 기준이 다릅니다.</b> 기존 카드·송금 <span class=\"num\">{l}</span>에는 카드 수수료와 <b>환전 스프레드·VATM</b>이 포함되어 있고, AIDODO <span class=\"num\">{f}</span>는 인허가 파트너 원가와 이용료만 담아 <b>환전 스프레드·중개은행 수수료는 별도</b>입니다. 그래서 절감액은 <b>예상 범위 <span class=\"num\">{s}</span></b>로 표시합니다(중간값 {m})."
    ),
    {
      l: `${usd(r.legacy.lowUsd)} ~ ${usd(r.legacy.highUsd)}`,
      f: usd(r.totalFeeUsd),
      s: `${usd(low)} ~ ${usd(high)}`,
      m: usd(r.savings.midUsd),
    }
  );
}

function blockMessage(code) {
  if (code === "KR_DIRECT_CRYPTO_BLOCKED") {
    return tr(
      "simBlockKr",
      "국내 수취인·국내 지급인이 당사자인 거래는 스테이블코인 직접 수취를 제공하지 않습니다. 법정화폐 경로로 계산했습니다."
    );
  }
  if (code === "STABLECOIN_JURISDICTION_REVIEW") {
    return tr(
      "simBlockJur",
      "이 수취 관할은 스테이블코인 지급결제 허용이 확인되지 않아 법정화폐 경로로 계산했습니다."
    );
  }
  return tr("simBlockRail", "선택한 결제수단이 이 관할 조합에 없어 대체 경로로 계산했습니다.");
}

function renderSim() {
  if (!out.rail) return;
  const amount = clampAmount(simAmount ? simAmount.value : 50000);
  const r = quote({
    amount,
    payerRegion: simPayer ? simPayer.value : "US",
    payeeRegion: simPayee ? simPayee.value : "KR",
    methodPreference: simMethod ? simMethod.value : "auto",
    criterion: simCriterion ? simCriterion.value : "balanced",
  });

  out.entity.textContent = r.entity === "KR" ? tr("simEntityKr", "AIDODO 한국 법인 (설립 추진 중)") : tr("simEntityHk", "AIDODO 한국 법인 (해외 수취 레일)");
  out.rail.textContent = current === "ko" ? r.labelKo : r.labelEn;
  out.meta.textContent = `${tr("simPartner", "파트너")} ${partnerName(r.partner)} · ${current === "ko" ? r.settlementEta : r.settlementEtaEn} · ${r.settlementCurrency}`;
  out.partnerFee.textContent = `${usd(r.partnerFeeUsd)} · ${r.ratePct}%${r.fixedUsd > 0 ? ` + ${usd(r.fixedUsd)}` : ""}`;
  out.orchFee.textContent = `${usd(r.orchestrationFeeUsd)} · ${r.orchestrationPct}%`;
  out.fee.textContent = usd(r.totalFeeUsd);
  out.feeRate.textContent =
    tr("simRateTpl", "요율 {p}% (파트너 {a}% + AIDODO {b}%)")
      .replace("{p}", r.allInRatePct)
      .replace("{a}", r.ratePct)
      .replace("{b}", ORCHESTRATION_PCT) +
    (r.fixedUsd > 0 ? tpl(tr("simRateFixedTpl", " · 고정 {f} 포함"), { f: usd(r.fixedUsd) }) : "");
  const saveLow = Math.min(r.savings.lowUsd, r.savings.highUsd);
  const saveHigh = Math.max(r.savings.lowUsd, r.savings.highUsd);
  out.legacy.textContent = r.legacyApplicable ? `${usd(r.legacy.lowUsd)} ~ ${usd(r.legacy.highUsd)}` : tr("simNa", "해당 없음");
  out.saving.textContent = r.legacyApplicable ? `${usd(saveLow)} ~ ${usd(saveHigh)}` : "—";
  out.savingPct.textContent = r.legacyApplicable
    ? tpl(
      r.savingsPct >= 0 ? tr("simSavingRangeTpl", "중간값 {m} · 기존 대비 −{p}%") : tr("simSavingRangeCostTpl", "중간값 {m} · 기존 대비 +{p}% (추가 비용)"),
      { m: usd(r.savings.midUsd), p: Math.abs(r.savingsPct).toFixed(1) }
    )
    : tr("simDomestic", "국내 거래는 해외 송금·카드와 비교하지 않습니다.");

  out.reason.innerHTML = reasonHtml(r);
  out.basis.innerHTML = basisHtml(r);

  out.payout.textContent = usd(r.partnerPayoutUsd);
  out.payoutMeta.textContent = tpl(tr("simPayoutMetaTpl2", "파트너가 정산·입금 · 원가 {f} 차감 후 · {c} {e}"), {
    f: usd(r.partnerFeeUsd),
    c: r.settlementCurrency,
    e: current === "ko" ? r.settlementEta : r.settlementEtaEn,
  });
  if (out.orchPayout) out.orchPayout.textContent = `−${usd(r.orchestrationFeeUsd)}`;
  if (out.netPayout) out.netPayout.textContent = usd(r.netAfterOrchestrationUsd);
  if (out.netMeta) {
    out.netMeta.textContent = tpl(tr("simNetMetaTpl", "이용료를 별도 납부한 뒤 남는 금액 · {c} 기준"), {
      c: r.settlementCurrency === "KRW" ? tr("simNetMetaKrw", "원화(USD 환산)") : r.settlementCurrency,
    });
  }

  if (r.blocked) {
    out.block.hidden = false;
    out.block.textContent = blockMessage(r.blocked.code);
  } else {
    out.block.hidden = true;
    out.block.textContent = "";
  }

  out.alts.innerHTML = "";
  if (!r.alternatives.length) {
    const li = document.createElement("li");
    li.textContent = tr("simAltNone", "없음");
    out.alts.appendChild(li);
  } else {
    r.alternatives.forEach((a) => {
      const li = document.createElement("li");
      const allIn = Math.round((a.ratePct + ORCHESTRATION_PCT) * 100) / 100;
      li.textContent = `${current === "ko" ? a.labelKo : a.labelEn} · ${allIn}%`;
      out.alts.appendChild(li);
    });
  }
}

function syncAmount(from) {
  const value = clampAmount(from === "range" ? simRange.value : simAmount.value);
  if (simAmount) simAmount.value = String(value);
  if (simRange) simRange.value = String(value);
  renderSim();
}

if (simAmount && simRange) {
  ["input", "change"].forEach((ev) => {
    simAmount.addEventListener(ev, () => syncAmount("input"));
    simRange.addEventListener(ev, () => syncAmount("range"));
    simPayer.addEventListener(ev, renderSim);
    simPayee.addEventListener(ev, renderSim);
    simMethod.addEventListener(ev, renderSim);
    if (simCriterion) simCriterion.addEventListener(ev, renderSim);
  });

  document.querySelectorAll("[data-preset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const preset = btn.getAttribute("data-preset");
      if (preset === "kr-in") {
        simAmount.value = "50000";
        simRange.value = "50000";
        simPayer.value = "US";
        simPayee.value = "KR";
        simMethod.value = "auto";
      } else {
        simAmount.value = "100000";
        simRange.value = "100000";
        simPayer.value = "DE";
        simPayee.value = "US";
        simMethod.value = "stablecoin";
      }
      renderSim();
    });
  });
}

/* ---------- AI micropayment calculator (x402 · Circle Nanopayments) ---------- */
const mx = {
  unit: document.getElementById("mxUnit"),
  unitRange: document.getElementById("mxUnitRange"),
  calls: document.getElementById("mxCalls"),
  callsRange: document.getElementById("mxCallsRange"),
  rail: document.getElementById("mxRail"),
  entity: document.getElementById("mxEntity"),
  badge: document.getElementById("mxEntityBadge"),
  railOut: document.getElementById("mxRailOut"),
  meta: document.getElementById("mxMeta"),
  block: document.getElementById("mxBlock"),
  gross: document.getElementById("mxGross"),
  grossSub: document.getElementById("mxGrossSub"),
  railFee: document.getElementById("mxRailFee"),
  railFeeS: document.getElementById("mxRailFeeS"),
  orch: document.getElementById("mxOrchFee"),
  card: document.getElementById("mxCard"),
  cardS: document.getElementById("mxCardS"),
  x402: document.getElementById("mxX402"),
  x402S: document.getElementById("mxX402S"),
  nano: document.getElementById("mxNano"),
  nanoS: document.getElementById("mxNanoS"),
  net: document.getElementById("mxNet"),
  netMeta: document.getElementById("mxNetMeta"),
  save: document.getElementById("mxSave"),
  saveK: document.getElementById("mxSaveK"),
  saveS: document.getElementById("mxSaveS"),
  min: document.getElementById("mxMin"),
};

const MX_SIM = MICRO.simulator;

/** 센트 미만은 소수 6자리까지, 큰 금액은 정수로 보여 준다. */
function money(value) {
  const n = Number(value) || 0;
  const a = Math.abs(n);
  let min = 0;
  let max = 0;
  if (a >= 100) {
    min = 0;
    max = 0;
  } else if (a >= 1) {
    min = Number.isInteger(a) ? 0 : 2;
    max = 2;
  } else if (a > 0) {
    min = 2;
    max = 6;
  }
  /* 부호는 '$' 앞에 한 번만 — 음수는 -$0.98 (예전에는 $-0.98) */
  return (n < 0 ? "-$" : "$") + a.toLocaleString("en-US", { minimumFractionDigits: min, maximumFractionDigits: max });
}

function count(n) {
  return (Math.round(Number(n) || 0)).toLocaleString("en-US");
}

/** 건당 수수료: 센트 미만은 6자리, 그 위는 5자리에서 남는 0을 지운다. */
function perTx(n) {
  const v = Number(n) || 0;
  const s = v < 0.01 ? v.toFixed(6) : v.toFixed(5);
  return s.replace(/0+$/, "").replace(/\.$/, "");
}

function tpl(str, map) {
  return Object.keys(map).reduce((s, k) => s.split("{" + k + "}").join(map[k]), str);
}

function clampMicroUnit(raw) {
  const n = Math.round((Number(raw) || 0) * 1000) / 1000;
  return Math.min(MX_SIM.unitMaxUsd, Math.max(MX_SIM.unitMinUsd, n));
}

function clampMicroCalls(raw) {
  const n = Math.round((Number(raw) || 0) / MX_SIM.callsStep) * MX_SIM.callsStep;
  return Math.min(MX_SIM.callsMax, Math.max(MX_SIM.callsMin, n));
}

function renderMicro() {
  if (!mx.railOut) return;
  const r = microQuote({
    unitUsd: mx.unit ? mx.unit.value : 0.02,
    callsPerMonth: mx.calls ? mx.calls.value : 200000,
    rail: mx.rail ? mx.rail.value : "x402",
    payeeEntity: mx.entity ? mx.entity.value : "HK",
  });

  mx.badge.textContent = r.entity === "HK" ? tr("mxEntityHkBadge", "AIDODO 한국 법인 · 해외 수취 레일 (시범)") : tr("mxEntityKrBadge", "AIDODO 한국 법인 · 선불 충전");
  mx.railOut.textContent = current === "ko" ? r.railLabelKo : r.railLabelEn;
  mx.meta.textContent = current === "ko" ? r.railMetaKo : r.railMetaEn;

  if (r.blocked) {
    mx.block.hidden = false;
    mx.block.textContent = tr(
      "mxBlockKr",
      "국내 수취인은 초소액 USDC를 직접 받을 수 없습니다. 선불 충전 크레딧에서 차감하고 월말 0.5%로 정산합니다."
    );
  } else {
    mx.block.hidden = true;
    mx.block.textContent = "";
  }

  mx.gross.textContent = money(r.grossUsd);
  mx.grossSub.textContent = tpl(tr("mxGrossSubTpl", "{u} × {c}건 호출"), { u: money(r.unitUsd), c: count(r.calls) });
  mx.railFee.textContent = money(r.railFeeUsd);

  if (r.effectiveRail === "x402") {
    mx.railFeeS.textContent = r.x402.billableCalls
      ? tpl(tr("mxRailPaidTpl", "{b}건 과금 × ${p} · 가스비 facilitator 부담"), { b: count(r.x402.billableCalls), p: MICRO.x402.feePerTxUsd })
      : tpl(tr("mxRailFreeTpl", "이번 달 {f}건 무료 · 이후 건당 ${p}"), { f: count(r.x402.freeCalls), p: MICRO.x402.feePerTxUsd });
  } else if (r.effectiveRail === "gateway") {
    mx.railFeeS.textContent = tr("mxRailZero", "건당 $0 · 가스비 $0 (배치 정산)");
  } else if (r.effectiveRail === "card") {
    mx.railFeeS.textContent = tpl(tr("mxCardPerTxTpl", "건당 ${p} — {v}"), {
      p: perTx(r.card.perTxUsd),
      v: r.card.viable ? tr("mxCardViable", "성립") : tr("mxCardNotViable", "이 단가에서는 성립하지 않음"),
    });
  } else {
    mx.railFeeS.textContent = tr("mxRailPrepaid", "건당 $0 · 선불 충전 잔액에서 차감");
  }

  mx.orch.textContent = money(r.orchFeeUsd);
  mx.card.textContent = money(r.card.feeUsd);
  mx.cardS.textContent = tpl(tr("mxCardPerTxTpl", "건당 ${p} — {v}"), {
    p: perTx(r.card.perTxUsd),
    v: r.card.viable ? tr("mxCardViable", "성립") : tr("mxCardNotViable", "이 단가에서는 성립하지 않음"),
  });
  mx.x402.textContent = money(r.x402.feeUsd);
  mx.x402S.textContent = tpl(tr("mxX402SubTpl", "{f}건 무료 + {b}건 × ${p}"), {
    f: count(r.x402.freeCalls),
    b: count(r.x402.billableCalls),
    p: MICRO.x402.feePerTxUsd,
  });
  mx.nano.textContent = money(r.nano.feeUsd);
  mx.nanoS.textContent = tr("mxNanoSub", "건당 $0 · 가스비 $0 · 배치 정산");

  mx.net.textContent = money(r.netUsd);
  const feeShare = r.grossUsd > 0 ? ((r.totalFeeUsd / r.grossUsd) * 100).toFixed(1) : "0.0";
  mx.netMeta.textContent = tpl(tr("mxNetMetaTpl", "매출의 {p}%가 비용"), { p: feeShare });
  /* 절감액이 음수면 '추가 비용'으로 표기하고 퍼센트 부호를 한 번만 쓴다 */
  const overCard = r.savingsUsd < 0;
  if (mx.saveK) mx.saveK.textContent = overCard ? tr("mxSaveKCost", "카드 대비 추가 비용") : tr("mxSaveK", "카드 대비 절감액");
  mx.save.textContent = money(r.savingsUsd);
  mx.saveS.textContent = overCard
    ? tpl(tr("mxSaveSubCostTpl", "카드 수수료 대비 +{r}% (추가 비용)"), { r: Math.abs(r.savingsPct).toFixed(1) })
    : tpl(tr("mxSaveSubTpl", "카드 수수료 대비 −{r}%"), { r: Math.abs(r.savingsPct).toFixed(1) });
  mx.min.textContent = money(r.cardMinUnitUsd);
}

function syncMicro(from) {
  if (from === "unitRange" && mx.unitRange) mx.unit.value = String(clampMicroUnit(mx.unitRange.value));
  else if (mx.unit) mx.unit.value = String(clampMicroUnit(mx.unit.value));
  if (from === "callsRange" && mx.callsRange) mx.calls.value = String(clampMicroCalls(mx.callsRange.value));
  else if (mx.calls) mx.calls.value = String(clampMicroCalls(mx.calls.value));
  if (mx.unit && mx.unitRange) mx.unitRange.value = String(clampMicroUnit(mx.unit.value));
  if (mx.calls && mx.callsRange) mx.callsRange.value = String(clampMicroCalls(mx.calls.value));
  renderMicro();
}

if (mx.unit && mx.calls) {
  ["input", "change"].forEach((ev) => {
    mx.unit.addEventListener(ev, () => syncMicro("unit"));
    mx.calls.addEventListener(ev, () => syncMicro("calls"));
    if (mx.unitRange) mx.unitRange.addEventListener(ev, () => syncMicro("unitRange"));
    if (mx.callsRange) mx.callsRange.addEventListener(ev, () => syncMicro("callsRange"));
    if (mx.rail) mx.rail.addEventListener(ev, renderMicro);
    if (mx.entity) mx.entity.addEventListener(ev, renderMicro);
  });

  document.querySelectorAll("[data-mxpreset]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const preset = btn.getAttribute("data-mxpreset");
      if (preset === "nano") {
        mx.unit.value = "0.001";
        mx.calls.value = "500000";
        mx.rail.value = "gateway";
        mx.entity.value = "HK";
      } else {
        mx.unit.value = "0.02";
        mx.calls.value = "200000";
        mx.rail.value = "x402";
        mx.entity.value = "HK";
      }
      syncMicro("preset");
    });
  });
}

/* ---------- calculator mode tabs ---------- */
const tabB2B = document.getElementById("tabB2B");
const tabMicro = document.getElementById("tabMicro");
const panelB2B = document.getElementById("panelB2B");
const panelMicro = document.getElementById("panelMicro");

function showMode(mode) {
  const microOn = mode === "micro";
  if (tabB2B) tabB2B.setAttribute("aria-selected", microOn ? "false" : "true");
  if (tabMicro) tabMicro.setAttribute("aria-selected", microOn ? "true" : "false");
  if (panelB2B) panelB2B.hidden = microOn;
  if (panelMicro) panelMicro.hidden = !microOn;
  if (microOn) renderMicro();
  else renderSim();
}

if (tabB2B) tabB2B.addEventListener("click", () => showMode("b2b"));
if (tabMicro) tabMicro.addEventListener("click", () => showMode("micro"));

const openMicroBtn = document.getElementById("openMicro");
if (openMicroBtn) {
  openMicroBtn.addEventListener("click", () => {
    showMode("micro");
    const fee = document.getElementById("fee");
    if (fee) fee.scrollIntoView({ behavior: "smooth", block: "start" });
  });
}

/* ---------- inquiry form ---------- */
const ENDPOINT = window.AIDODO_PAY_ENDPOINT || "https://api.aidodo.kr/api/rfq";
const form = document.getElementById("rfqForm");
const errEl = document.getElementById("formErr");
const resultEl = document.getElementById("result");
const refEl = document.getElementById("refNo");
const submitBtn = document.getElementById("submitBtn");
const againBtn = document.getElementById("againBtn");
const fallbackEl = document.getElementById("mailFallback");
const fallbackLink = document.getElementById("mailFallbackLink");
let lastId = null;

function pad(n) {
  return n < 10 ? `0${n}` : String(n);
}

function stamp() {
  const d = new Date();
  const off = -d.getTimezoneOffset() / 60;
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())} (UTC${off >= 0 ? "+" : ""}${off})`;
}

function showErr(msg) {
  if (!errEl) return;
  errEl.textContent = msg;
  errEl.classList.add("show");
}

function clearErr() {
  if (errEl) errEl.classList.remove("show");
}

function showResult(id) {
  lastId = id || null;
  if (refEl) refEl.textContent = id || "—";
  if (form) form.style.display = "none";
  if (resultEl) {
    resultEl.classList.add("show");
    resultEl.scrollIntoView({ block: "center" });
  }
}

function hideMailFallback() {
  if (fallbackEl) fallbackEl.hidden = true;
}

/* 접수 API가 CORS·네트워크로 막힐 때 같은 내용을 메일로 보낼 수 있게 한다. */
function showMailFallback(d) {
  if (!fallbackEl || !fallbackLink) return;
  const subject = `[AIDODO Pay] 도입 문의 — ${d.company || ""}`;
  const body = [
    `회사명: ${d.company}`,
    `담당자: ${d.name}`,
    `이메일: ${d.email}`,
    `업종·거래 형태: ${d.market}`,
    `관심 정산 경로: ${d.category}`,
    `월 거래 건수·금액: ${d.quantity}`,
    "",
    d.message,
    "",
    `보낸 곳: ${location.href}`,
  ].join("\n");
  fallbackLink.href = `mailto:godori@aidodo.kr?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  fallbackEl.hidden = false;
}

function collect() {
  const cat = document.getElementById("f_category");
  const consent = document.getElementById("f_consent");
  return {
    company: document.getElementById("f_company").value.trim(),
    name: document.getElementById("f_name").value.trim(),
    email: document.getElementById("f_email").value.trim(),
    market: document.getElementById("f_market").value.trim(),
    category: cat && cat.selectedIndex > 0 ? cat.options[cat.selectedIndex].text : "",
    quantity: document.getElementById("f_qty").value.trim(),
    message: document.getElementById("f_message").value.trim(),
    consent: Boolean(consent && consent.checked),
    trap: document.getElementById("f_hp").value.trim(),
  };
}

if (form) {
  const consentEl = document.getElementById("f_consent");
  if (consentEl) consentEl.addEventListener("change", function () {
    const lbl = consentEl.closest(".consent");
    if (lbl && consentEl.checked) lbl.classList.remove("is-miss");
  });
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    clearErr();
    hideMailFallback();
    const d = collect();
    if (!d.company || !d.email) {
      showErr(tr("errRequired", "회사명과 이메일을 입력해 주세요."));
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(d.email)) {
      showErr(tr("errEmail", "이메일 주소를 확인해 주세요."));
      return;
    }
    /* 개인정보 수집·이용 동의는 접수 전 필수 */
    const consentBox = document.getElementById("f_consent");
    const consentLabel = consentBox ? consentBox.closest(".consent") : null;
    if (!d.consent) {
      if (consentLabel) consentLabel.classList.add("is-miss");
      showErr(tr("errConsent", "개인정보 수집·이용에 동의해 주세요. 동의 없이는 문의를 접수할 수 없습니다."));
      if (consentBox) consentBox.focus();
      return;
    }
    if (consentLabel) consentLabel.classList.remove("is-miss");

    const payload = {
      company: d.company,
      name: d.name,
      email: d.email,
      market: d.market,
      category: d.category,
      quantity: d.quantity,
      message: d.message,
      vertical: "AIDODO Pay Orchestration",
      role: "SMB",
      source: location.href,
      lang: current,
      at: stamp(),
      company_url: d.trap,
    };

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = tr("sending", "접수 중…");
    }

    fetch(ENDPOINT, {
      method: "POST",
      mode: "cors",
      credentials: "include", /* .aidodo.kr SSO 쿠키 → 로그인 회원 member_id 귀속 */
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Object.assign({ site: "pay" }, payload)),
    })
      .then((res) =>
        res
          .json()
          .catch(() => ({}))
          .then((body) => ({ status: res.status, body }))
      )
      .then((r) => {
        if (r.status === 201 || r.status === 200) {
          showResult(r.body && r.body.id ? r.body.id : null);
        } else if (r.status === 429) {
          showErr(tr("errRate", "접수가 많아 잠시 제한되었습니다. 잠시 후 다시 시도하시거나 godori@aidodo.kr 으로 보내 주세요."));
          showMailFallback(d);
        } else if (r.status === 400) {
          const fields = (r.body && r.body.fields) || {};
          if (fields.email) showErr(tr("errEmail", "이메일 주소를 확인해 주세요."));
          else if (fields.company) showErr(tr("errRequired", "회사명과 이메일을 입력해 주세요."));
          else showErr(tr("formErr", "접수에 실패했습니다. 잠시 후 다시 시도하시거나 godori@aidodo.kr 으로 보내 주세요."));
        } else {
          showErr(tr("formErr", "접수에 실패했습니다. 잠시 후 다시 시도하시거나 godori@aidodo.kr 으로 보내 주세요."));
          showMailFallback(d);
        }
      })
      .catch(() => {
        showErr(tr("errNetwork", "네트워크 응답이 없습니다. 다시 시도하시거나 godori@aidodo.kr 으로 보내 주세요."));
        showMailFallback(d);
      })
      .then(() => {
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.textContent = tr("btnSubmit", "문의 접수하기");
        }
      });
  });
}

if (againBtn) {
  againBtn.addEventListener("click", () => {
    if (resultEl) resultEl.classList.remove("show");
    if (form) {
      form.style.display = "";
      form.reset();
    }
    clearErr();
    hideMailFallback();
    const c = document.getElementById("f_company");
    if (c) c.focus();
  });
}

/* ---------- boot ---------- */
let saved = "ko";
try {
  const q = new URLSearchParams(location.search).get("lang");
  if (q) saved = normalizeLang(q);
  else {
    const ls = localStorage.getItem("aidodo-pay-lang");
    if (ls) saved = normalizeLang(ls);
  }
} catch (e) {}
/* ?lang=ko|en|ja|zh|vi — hreflang 대체 URL이 같은 페이지를 그 언어로 바로 엽니다. */
applyLang(saved);
renderSim();
renderMicro();

/* ---------- 정산 · TRACE — 공개 설정으로 PG 준비 상태를 읽어 표시 ---------- */
const ST_LIVE_BADGE = document.getElementById("stLiveBadge");
const ST_LIVE_TEXT = document.getElementById("stLiveText");
let stStatus = null;

async function loadTracePayStatus() {
  if (!ST_LIVE_BADGE) return;
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch("https://api.aidodo.kr/v1/platform/trace/pay/config", {
      signal: ctrl.signal,
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    clearTimeout(timer);
    if (!res.ok) throw new Error("HTTP " + res.status);
    stStatus = await res.json();
  } catch (err) {
    stStatus = { offline: true };
  }
  renderTracePayStatus();
}

function renderTracePayStatus() {
  if (!ST_LIVE_BADGE || !ST_LIVE_TEXT || !stStatus) return;
  if (stStatus.offline) {
    ST_LIVE_BADGE.className = "badge st-badge-off";
    ST_LIVE_BADGE.textContent = tr("stLiveOffB", "상태 확인 실패");
    ST_LIVE_TEXT.textContent = tr(
      "stLiveOffT",
      "지금은 정산 원장 상태를 읽지 못했습니다. 아래 요율·정산 흐름은 계약 전 기준값입니다."
    );
    return;
  }
  const pg = stStatus.pg || {};
  const rates = Array.isArray(stStatus.rates) ? stStatus.rates : [];
  const payRate = rates.find((r) => r.key === "domestic_pay");
  if (pg.connected) {
    ST_LIVE_BADGE.className = "badge st-badge-ok";
    ST_LIVE_BADGE.textContent = tr("stLiveOnB", "PG 연동 중");
    ST_LIVE_TEXT.textContent = tr(
      "stLiveOnT",
      "결제 확인을 받으면 원장이 결제 대기 → 결제 완료로 넘어가고, 정산 명세서 지급으로 정산 완료가 됩니다."
    );
    return;
  }
  ST_LIVE_BADGE.className = "badge st-badge-warn";
  ST_LIVE_BADGE.textContent = tr("stLiveQueueB", "시범 서비스 · 파트너 계약 전 — 실자금 결제 불가");
  const rateNote = payRate ? " · " + tr("stLiveRate", "국내 정산 이용료") + " " + payRate.ratePct + "%" : "";
  ST_LIVE_TEXT.textContent =
    tr(
      "stLiveQueueT",
      "지금은 시범 서비스 단계로 카드 결제(PG)를 붙이지 않았습니다. 파트너 계약 완료 후 실자금 결제가 가동되며, 그전에는 결제가 일어나지 않고 실행 기록(TRACE)과 정산 예정액만 에스크로로 쌓입니다."
    ) + rateNote;
}

if (langSelect) langSelect.addEventListener("change", () => renderTracePayStatus());
loadTracePayStatus();

/* ---------- 접힘(details) 안 앵커로 이동하면 먼저 펼치고 스크롤 (2026-12-24) ----------
   #plain·#x402·#payhub·#guardrails·#legal·#engine·#settle·#platforms 는
   하단 「AI·개발자용 안내 보기」 안으로 옮겨졌다. 레일·푸터·딥링크로 들어와도 열리게 한다. */
function openDetailsFor(el) {
  if (!el) return false;
  let opened = false;
  let p = el.parentElement;
  while (p) {
    if (p.tagName === "DETAILS" && !p.open) {
      p.open = true;
      opened = true;
    }
    p = p.parentElement;
  }
  return opened;
}
function openHashTarget(hash, scroll) {
  const id = String(hash || location.hash || "").replace(/^#/, "");
  if (!id) return;
  const el = document.getElementById(id);
  if (!el) return;
  const opened = openDetailsFor(el);
  if (scroll && opened) {
    const go = () => {
      try {
        el.scrollIntoView();
      } catch (e) {}
    };
    setTimeout(go, 30);
    setTimeout(go, 650);
  }
}
document.addEventListener("click", (e) => {
  const t = e.target;
  const a = t && t.closest ? t.closest('a[href^="#"]') : null;
  if (!a) return;
  const href = a.getAttribute("href") || "";
  if (href.length < 2) return;
  const el = document.getElementById(href.slice(1));
  if (!el) return;
  if (openDetailsFor(el)) {
    setTimeout(() => {
      try {
        el.scrollIntoView();
      } catch (err) {}
    }, 30);
    setTimeout(() => {
      try {
        el.scrollIntoView();
      } catch (err) {}
    }, 650);
  }
});
window.addEventListener("hashchange", () => openHashTarget(location.hash, true));
if (location.hash) setTimeout(() => openHashTarget(location.hash, true), 80);
