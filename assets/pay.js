/* AIDODO Pay — language toggle, fee simulator and inquiry form.
   Korean is the source text in the HTML; window.PAY_EN holds the English text.
   Loaded as an ES module; the simulator maths live in ./sim.js (shared with engine tests). */

import { quote, ORCHESTRATION_PCT } from "./sim.js";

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
  return (
    "$" +
    n.toLocaleString("en-US", {
      minimumFractionDigits: Number.isInteger(n) ? 0 : 2,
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
    ? tr("simSavingPctTpl", "기존 대비 −{p}%").replace("{p}", r.savingsPct.toFixed(1))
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

/* ---------- inquiry form ---------- */
const ENDPOINT = window.AIDODO_PAY_ENDPOINT || "https://b2b-aidodo-api.onrender.com/api/rfq";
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
  fallbackLink.href = `mailto:bitcard1@gmail.com?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  fallbackEl.hidden = false;
}

function collect() {
  const cat = document.getElementById("f_category");
  return {
    company: document.getElementById("f_company").value.trim(),
    name: document.getElementById("f_name").value.trim(),
    email: document.getElementById("f_email").value.trim(),
    market: document.getElementById("f_market").value.trim(),
    category: cat && cat.selectedIndex > 0 ? cat.options[cat.selectedIndex].text : "",
    quantity: document.getElementById("f_qty").value.trim(),
    message: document.getElementById("f_message").value.trim(),
    trap: document.getElementById("f_hp").value.trim(),
  };
}

if (form) {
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
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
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
          showErr(tr("errRate", "접수가 많아 잠시 제한되었습니다. 잠시 후 다시 시도하시거나 bitcard1@gmail.com 으로 보내 주세요."));
          showMailFallback(d);
        } else if (r.status === 400) {
          const fields = (r.body && r.body.fields) || {};
          if (fields.email) showErr(tr("errEmail", "이메일 주소를 확인해 주세요."));
          else if (fields.company) showErr(tr("errRequired", "회사명과 이메일을 입력해 주세요."));
          else showErr(tr("formErr", "접수에 실패했습니다. 잠시 후 다시 시도하시거나 bitcard1@gmail.com 으로 보내 주세요."));
        } else {
          showErr(tr("formErr", "접수에 실패했습니다. 잠시 후 다시 시도하시거나 bitcard1@gmail.com 으로 보내 주세요."));
          showMailFallback(d);
        }
      })
      .catch(() => {
        showErr(tr("errNetwork", "네트워크 응답이 없습니다. 다시 시도하시거나 bitcard1@gmail.com 으로 보내 주세요."));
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
