/* AIDODO Pay — language toggle, fee simulator and inquiry form.
   Korean is the source text in the HTML; window.PAY_EN holds the English text.
   Loaded as an ES module; the simulator maths live in ./sim.js (shared with engine tests). */

import { quote, ORCHESTRATION_PCT } from "./sim.js";
import { microQuote, MICRO } from "./micro.js";

const EN = window.PAY_EN || {};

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

const koTitle = document.title;
const descEl = document.querySelector('meta[name="description"]');
const koDesc = descEl ? descEl.getAttribute("content") : "";

let current = "ko";

function tr(key, ko) {
  if (current === "en" && typeof EN[key] === "string") return EN[key];
  return ko;
}

function applyLang(lang) {
  current = lang === "en" ? "en" : "ko";
  const dict = current === "en" ? EN : KO;
  nodes.forEach((el) => {
    const k = el.getAttribute("data-i18n");
    const v = Object.prototype.hasOwnProperty.call(dict, k) ? dict[k] : KO[k];
    if (typeof v === "string") el.innerHTML = v;
  });
  attrNodes.forEach((el) => {
    const k = el.getAttribute("data-i18n-ph");
    const v = current === "en" && typeof EN[k] === "string" ? EN[k] : PH_KO[k];
    if (typeof v === "string") el.setAttribute("placeholder", v);
  });
  altNodes.forEach((el) => {
    const k = el.getAttribute("data-i18n-alt");
    const v = current === "en" && typeof EN[k] === "string" ? EN[k] : ALT_KO[k];
    if (typeof v === "string") el.setAttribute("alt", v);
  });
  ariaNodes.forEach((el) => {
    const k = el.getAttribute("data-i18n-aria");
    const v = current === "en" && typeof EN[k] === "string" ? EN[k] : ARIA_KO[k];
    if (typeof v === "string") el.setAttribute("aria-label", v);
  });
  document.documentElement.setAttribute("lang", current);
  document.title = current === "en" && EN.metaTitle ? EN.metaTitle : koTitle;
  if (descEl) descEl.setAttribute("content", current === "en" && EN.metaDesc ? EN.metaDesc : koDesc);
  document.querySelectorAll(".lang-btn").forEach((b) => {
    b.setAttribute("aria-pressed", b.getAttribute("data-lang") === current ? "true" : "false");
  });
  try {
    localStorage.setItem("aidodo-pay-lang", current);
  } catch (e) {}
  renderSim();
  renderMicro();
}

document.querySelectorAll(".lang-btn").forEach((b) => {
  b.addEventListener("click", () => applyLang(b.getAttribute("data-lang")));
});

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
const out = {
  entity: document.getElementById("simEntity"),
  rail: document.getElementById("simRail"),
  meta: document.getElementById("simMeta"),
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
  });

  out.entity.textContent = r.entity === "KR" ? tr("simEntityKr", "AIDODO 한국 법인") : tr("simEntityHk", "AIDODO 홍콩 법인");
  out.rail.textContent = current === "en" ? r.labelEn : r.labelKo;
  out.meta.textContent = `${tr("simPartner", "파트너")} ${r.partner} · ${r.settlementEta} · ${r.settlementCurrency}`;
  out.partnerFee.textContent = `${usd(r.partnerFeeUsd)} · ${r.ratePct}%`;
  out.orchFee.textContent = `${usd(r.orchestrationFeeUsd)} · ${r.orchestrationPct}%`;
  out.fee.textContent = usd(r.totalFeeUsd);
  out.feeRate.textContent = tr("simRateTpl", "요율 {p}% (파트너 {a}% + AIDODO {b}%)")
    .replace("{p}", r.allInRatePct)
    .replace("{a}", r.ratePct)
    .replace("{b}", ORCHESTRATION_PCT);
  out.legacy.textContent = r.legacyApplicable ? `${usd(r.legacy.lowUsd)} ~ ${usd(r.legacy.highUsd)}` : tr("simNa", "해당 없음");
  out.saving.textContent = r.legacyApplicable ? usd(r.savings.midUsd) : "—";
  out.savingPct.textContent = r.legacyApplicable
    ? (r.savingsPct >= 0
      ? tr("simSavingPctTpl", "기존 대비 −{p}%").replace("{p}", r.savingsPct.toFixed(1))
      : tr("simSavingPctCostTpl", "기존 대비 +{p}% (추가 비용)").replace("{p}", Math.abs(r.savingsPct).toFixed(1)))
    : tr("simDomestic", "국내 거래는 해외 송금·카드와 비교하지 않습니다.");
  out.payout.textContent = usd(r.payoutUsd);
  out.payoutMeta.textContent = r.legacyApplicable
    ? tr("simPayoutMetaTpl", "{c} 정산 · {e}").replace("{c}", r.settlementCurrency).replace("{e}", r.settlementEta)
    : tr("simPayoutMetaDom", "원화 정산 · 파트너 계좌 입금");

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
      li.textContent = `${current === "en" ? a.labelEn : a.labelKo} · ${allIn}%`;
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

  mx.badge.textContent = r.entity === "HK" ? tr("mxEntityHkBadge", "AIDODO 홍콩 법인") : tr("mxEntityKrBadge", "AIDODO 한국 법인 · 선불 충전");
  mx.railOut.textContent = current === "en" ? r.railLabelEn : r.railLabelKo;
  mx.meta.textContent = current === "en" ? r.railMetaEn : r.railMetaKo;

  if (r.blocked) {
    mx.block.hidden = false;
    mx.block.textContent = tr(
      "mxBlockKr",
      "국내 수취인은 초소액 USDC를 직접 받을 수 없습니다(KR_DIRECT_CRYPTO_BLOCKED). 선불 충전 크레딧에서 차감하고 월말 0.5%로 정산합니다."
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
  fallbackLink.href = `mailto:ydlee@krsys.net?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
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
          showErr(tr("errRate", "접수가 많아 잠시 제한되었습니다. 잠시 후 다시 시도하시거나 ydlee@krsys.net 으로 보내 주세요."));
          showMailFallback(d);
        } else if (r.status === 400) {
          const fields = (r.body && r.body.fields) || {};
          if (fields.email) showErr(tr("errEmail", "이메일 주소를 확인해 주세요."));
          else if (fields.company) showErr(tr("errRequired", "회사명과 이메일을 입력해 주세요."));
          else showErr(tr("formErr", "접수에 실패했습니다. 잠시 후 다시 시도하시거나 ydlee@krsys.net 으로 보내 주세요."));
        } else {
          showErr(tr("formErr", "접수에 실패했습니다. 잠시 후 다시 시도하시거나 ydlee@krsys.net 으로 보내 주세요."));
          showMailFallback(d);
        }
      })
      .catch(() => {
        showErr(tr("errNetwork", "네트워크 응답이 없습니다. 다시 시도하시거나 ydlee@krsys.net 으로 보내 주세요."));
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
  saved = localStorage.getItem("aidodo-pay-lang") || "ko";
} catch (e) {}
applyLang(saved);
renderSim();
renderMicro();
