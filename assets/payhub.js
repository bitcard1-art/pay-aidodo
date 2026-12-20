/* AIDODO Pay — 중앙 입출금·플랫폼 연결 허브 (pay.aidodo.kr, 2026-12-20)
   읽기 전용: Pro 초당 0.1원 테스트 포인트(api.aidodo.kr/v1/pro/amateur-meter/*)와
   KAMF 외국인 근로자 송금 복지 사전 신청(api.aidodo.kr/v1/kamf/pay-welfare/health)을
   라이브로 읽어 Pay 입출금 레일과의 연결 상태를 보여 준다.
   GET만 호출한다 — 서버에 아무것도 쓰지 않고, 개인키·토큰을 입력받지 않는다. */

const PRO_API = "https://api.aidodo.kr/v1/pro/amateur-meter";
const KAMF_WELFARE_URL = "https://api.aidodo.kr/v1/kamf/pay-welfare/health";
const WALLET_RE = /^[A-Za-z0-9_-]{6,64}$/;
const WALLET_STORE_KEYS = ["aidodo.pro.meter.wallet.v1", "aidodo-pay-pro-wallet-v1"];
const WALLET_QUERY_KEYS = ["walletId", "proWalletId", "meterWalletId"];
const FETCH_TIMEOUT_MS = 9000;

const T = {
  ko: {
    badgeLoading: "불러오는 중…",
    badgeLive: "LIVE",
    badgeOffline: "오프라인",
    rate: "{sec}원/초 · {min}원/분 · {hour}원/시간",
    rail: "{rail} · 테스트 포인트 전용(실자금 아님)",
    grant: "첫 방문 {grant} · 최대 {max}",
    proStatus: "v{version} · 저장 {mode} · 지갑 {wallets} · 세션 {sessions}",
    walletLine: "테스트 지갑 {id} · 실제 결제 아님",
    walletRail: "{rail} · 테스트 포인트 · 실제 금액 청구·이체 없음",
    walletDemoId: "지갑 ID 없음 — 데모 상태",
    walletDemoBody:
      "이 브라우저에는 Pro 테스트 지갑(walletId)이 없습니다. Pro의 #amMeter에서 대화를 시작하면 테스트 지갑(w_…)이 만들어지고 100.0P가 적립됩니다. 지갑 ID를 아래에 넣거나 주소에 ?walletId=w_… 를 붙이면 그 지갑의 잔액·원장을 여기서 읽어 옵니다.",
    walletNotFound: "지갑 {id} 을(를) 찾을 수 없습니다(404 wallet_not_found). Pro의 #amMeter에서 대화를 시작해 만든 지갑 ID인지 확인하세요.",
    walletErr: "지갑을 읽지 못했습니다({err}). 잠시 뒤 다시 시도해 주세요.",
    walletLoading: "지갑을 불러오는 중…",
    ledgerGrant: "테스트 포인트 적립",
    ledgerUsage: "아마추어 대화 {s}초 사용",
    ledgerUsagePlain: "아마추어 대화 사용",
    ledgerEmpty: "아직 적립·차감 내역이 없습니다.",
    walletInvalid: "지갑 ID 형식이 아닙니다 — 영문·숫자·-·_ 6~64자(w_…).",
    metaLive: "LIVE · api.aidodo.kr 응답 · 기준 {time} UTC",
    metaOffline: "연결하지 못했습니다({err}). 잠시 뒤 다시 불러와 주세요.",
    kamfKinds: "사장님 사전 신청 · 근로자 관심 접수",
    kamfKindOwner: "사장님 사전 신청",
    kamfKindWorker: "근로자 관심 접수",
    kamfEntities: "소상공인 · 중소기업",
    kamfEntitySmb: "소상공인",
    kamfEntitySme: "중소기업",
    kamfScales: "규모 {scales}단계 · 국적 {nats}종",
    kamfStoreOn: "CS 상담 원장 · TRACE 원장 연결됨",
    kamfStoreOff: "저장소 확인 필요",
    kamfStatus: "v{version} · 시간당 {rate}건 제한",
    kamfNote: "비수탁 — AIDODO는 자금을 보관·송금하지 않으며, 파트너 제휴는 법인 설립 후 예정입니다.",
  },
  en: {
    badgeLoading: "Loading…",
    badgeLive: "LIVE",
    badgeOffline: "Offline",
    rate: "{sec} KRW/s · {min} KRW/min · {hour} KRW/h",
    rail: "{rail} · test points only (not real money)",
    grant: "First visit {grant} · max {max}",
    proStatus: "v{version} · store {mode} · wallets {wallets} · sessions {sessions}",
    walletLine: "Test wallet {id} · not a real payment",
    walletRail: "{rail} · test points · no real charge or transfer",
    walletDemoId: "No wallet ID — demo state",
    walletDemoBody:
      "This browser has no Pro test wallet (walletId). Starting a conversation in Pro's #amMeter creates a test wallet (w_…) with 100.0P. Enter the wallet ID below or add ?walletId=w_… to the address to read that wallet's balance and ledger here.",
    walletNotFound: "Wallet {id} was not found (404 wallet_not_found). Check that the ID was created by starting a conversation in Pro's #amMeter.",
    walletErr: "Could not read the wallet ({err}). Please try again shortly.",
    walletLoading: "Loading wallet…",
    ledgerGrant: "Test points granted",
    ledgerUsage: "Amateur chat used {s} s",
    ledgerUsagePlain: "Amateur chat usage",
    ledgerEmpty: "No grants or charges yet.",
    walletInvalid: "Not a wallet ID format — 6–64 letters, digits, - or _ (w_…).",
    metaLive: "LIVE · api.aidodo.kr response · as of {time} UTC",
    metaOffline: "Could not connect ({err}). Please reload shortly.",
    kamfKinds: "Owner pre-application · Worker interest",
    kamfKindOwner: "Owner pre-application",
    kamfKindWorker: "Worker interest",
    kamfEntities: "Small business · SME",
    kamfEntitySmb: "Small business",
    kamfEntitySme: "SME",
    kamfScales: "{scales} size bands · {nats} nationalities",
    kamfStoreOn: "CS consultation log · TRACE log connected",
    kamfStoreOff: "Storage check needed",
    kamfStatus: "v{version} · {rate} requests/hour limit",
    kamfNote: "Non-custodial — AIDODO does not hold or remit funds; partner agreements are scheduled after entity incorporation.",
  },
};

const $ = (id) => document.getElementById(id);
const root = $("payhub");

function currentLang() {
  return (document.documentElement.getAttribute("lang") || "ko").toLowerCase().startsWith("en") ? "en" : "ko";
}

function t(key, vars) {
  const pack = T[currentLang()] || T.ko;
  let s = typeof pack[key] === "string" ? pack[key] : T.ko[key];
  if (typeof s !== "string") return "";
  if (vars) {
    for (const [k, v] of Object.entries(vars)) s = s.split("{" + k + "}").join(String(v));
  }
  return s;
}

function esc(s) {
  return String(s == null ? "" : s)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtNum(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return "—";
  return v.toLocaleString("en-US", { maximumFractionDigits: 2 });
}

function fmtP(tenths) {
  const v = Number(tenths);
  if (!Number.isFinite(v)) return "—";
  return (Math.round(v) / 10).toLocaleString("en-US", { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + "P";
}

function fmtWhen(iso) {
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    const p = (n) => (n < 10 ? "0" : "") + n;
    return d.getMonth() + 1 + "/" + d.getDate() + " " + p(d.getHours()) + ":" + p(d.getMinutes());
  } catch (e) {
    return "";
  }
}

function fmtTimeUtc(d) {
  try {
    return d.toISOString().slice(11, 19);
  } catch (e) {
    return "";
  }
}

function errText(err) {
  if (!err) return "network";
  if (err.name === "AbortError") return "timeout";
  return String(err.message || err).slice(0, 80);
}

function validWalletId(id) {
  return typeof id === "string" && WALLET_RE.test(id.trim());
}

const state = {
  pro: { state: "loading", config: null, health: null, error: "", at: null },
  kamf: { state: "loading", health: null, error: "", at: null },
  wallet: { state: "idle", id: "", data: null, error: "" },
};

async function fetchJson(url) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      cache: "no-store",
      headers: { Accept: "application/json" },
    });
    const data = await res.json().catch(() => null);
    if (!res.ok) {
      const err = new Error((data && data.error) || "HTTP " + res.status);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    if (!data || typeof data !== "object") throw new Error("invalid json");
    return data;
  } finally {
    clearTimeout(timer);
  }
}

/* ---------- 지갑 ID 읽기: 주소(?walletId=) · 해시 쿼리 · localStorage ---------- */
function readWalletId() {
  const found = [];
  try {
    const q = new URLSearchParams(location.search || "");
    for (const k of WALLET_QUERY_KEYS) {
      const v = q.get(k);
      if (v) found.push(v.trim());
    }
  } catch (e) {}
  try {
    const h = location.hash || "";
    const qi = h.indexOf("?");
    if (qi >= 0) {
      const q = new URLSearchParams(h.slice(qi + 1));
      for (const k of WALLET_QUERY_KEYS) {
        const v = q.get(k);
        if (v) found.push(v.trim());
      }
    }
  } catch (e) {}
  for (const key of WALLET_STORE_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      const o = JSON.parse(raw);
      if (o && o.walletId) found.push(String(o.walletId).trim());
    } catch (e) {}
  }
  for (const id of found) if (validWalletId(id)) return id;
  return "";
}

function rememberWalletId(id) {
  try {
    localStorage.setItem(WALLET_STORE_KEYS[1], JSON.stringify({ walletId: id }));
  } catch (e) {}
}

/* ---------- Pro 초당 0.1원 테스트 포인트 (config · health · wallet) ---------- */
async function loadPro() {
  state.pro.state = "loading";
  state.pro.error = "";
  renderPro();
  const lang = currentLang();
  const [cfgR, hcR] = await Promise.allSettled([
    fetchJson(PRO_API + "/config?lang=" + encodeURIComponent(lang)),
    fetchJson(PRO_API + "/health"),
  ]);
  let ok = false;
  let err = "";
  if (cfgR.status === "fulfilled" && cfgR.value && cfgR.value.ok) {
    state.pro.config = cfgR.value;
    ok = true;
  } else {
    err = errText(cfgR.status === "rejected" ? cfgR.reason : new Error("config"));
  }
  if (hcR.status === "fulfilled" && hcR.value && hcR.value.ok) {
    state.pro.health = hcR.value;
    ok = true;
  } else if (!err) {
    err = errText(hcR.status === "rejected" ? hcR.reason : new Error("health"));
  }
  state.pro.state = ok ? "live" : "error";
  state.pro.error = ok ? "" : err;
  state.pro.at = new Date();
  renderPro();
}

async function loadWallet(id) {
  const wid = String(id || "").trim();
  if (!validWalletId(wid)) return;
  state.wallet = { state: "loading", id: wid, data: null, error: "" };
  renderWallet();
  try {
    const data = await fetchJson(PRO_API + "/wallet/" + encodeURIComponent(wid));
    if (!data || !data.ok || !data.wallet) throw new Error("invalid wallet");
    state.wallet = { state: "wallet", id: wid, data: data.wallet, error: "" };
  } catch (err) {
    if (err && err.status === 404) state.wallet = { state: "notfound", id: wid, data: null, error: "wallet_not_found" };
    else state.wallet = { state: "error", id: wid, data: null, error: errText(err) };
  }
  renderWallet();
}

/* ---------- KAMF 외국인 근로자 송금 복지 (pay-welfare/health) ---------- */
async function loadKamf() {
  state.kamf.state = "loading";
  state.kamf.error = "";
  renderKamf();
  try {
    const data = await fetchJson(KAMF_WELFARE_URL);
    if (!data || data.ok !== true) throw new Error("invalid health");
    state.kamf = { state: "live", health: data, error: "", at: new Date() };
  } catch (err) {
    state.kamf = { state: "error", health: null, error: errText(err), at: new Date() };
  }
  renderKamf();
}

/* ---------- 렌더 ---------- */
function setText(id, text) {
  const el = $(id);
  if (el) el.textContent = text;
}

function setBadge(id, st) {
  const el = $(id);
  if (!el) return;
  el.dataset.state = st === "live" ? "live" : st === "loading" ? "loading" : "error";
  el.textContent = st === "live" ? t("badgeLive") : st === "loading" ? t("badgeLoading") : t("badgeOffline");
}

function renderPro() {
  const st = state.pro.state;
  const card = $("hubPro");
  if (card) card.dataset.state = st;
  setBadge("hubProBadge", st);
  const cfg = state.pro.config;
  const hc = state.pro.health;
  const m = cfg && (cfg.metering || cfg);

  if (cfg && m && Number.isFinite(Number(m.rateKrwPerSec))) {
    setText(
      "hubProRate",
      t("rate", {
        sec: fmtNum(m.rateKrwPerSec),
        min: fmtNum(m.rateKrwPerMin),
        hour: fmtNum(m.rateKrwPerHour),
      })
    );
  } else {
    setText("hubProRate", "—");
  }

  if (cfg) {
    const rail = (cfg.metering && cfg.metering.settlementRail) || cfg.settlementRail || "—";
    setText("hubProRail", rail === "—" ? "—" : t("rail", { rail }));
  } else {
    setText("hubProRail", "—");
  }

  if (cfg && cfg.initialGrant) {
    const grant = cfg.initialGrant.text || fmtP(cfg.initialGrant.tenths);
    const max = cfg.maxBalance ? fmtP(cfg.maxBalance.tenths) : "—";
    setText("hubProGrant", t("grant", { grant, max }));
  } else {
    setText("hubProGrant", "—");
  }

  if (hc) {
    setText(
      "hubProStatus",
      t("proStatus", {
        version: hc.version || "—",
        mode: hc.mode || "—",
        wallets: hc.wallets != null ? hc.wallets : "—",
        sessions: hc.sessions != null ? hc.sessions : "—",
      })
    );
  } else {
    setText("hubProStatus", "—");
  }

  const meta = $("hubProMeta");
  if (meta) {
    if (st === "live") {
      meta.classList.remove("is-err");
      meta.textContent = t("metaLive", { time: fmtTimeUtc(state.pro.at || new Date()) });
    } else if (st === "error") {
      meta.classList.add("is-err");
      meta.textContent = t("metaOffline", { err: state.pro.error || "network" });
    } else {
      meta.classList.remove("is-err");
      meta.textContent = t("badgeLoading");
    }
  }
}

function renderWallet() {
  const box = $("hubProWalletBox");
  const bal = $("hubProWalletBal");
  const idEl = $("hubProWalletId");
  const tx = $("hubProWalletText");
  const led = $("hubProLedger");
  if (!box) return;
  const w = state.wallet;

  if (w.state === "wallet" && w.data) {
    const d = w.data;
    box.dataset.state = "wallet";
    if (bal) bal.textContent = d.balanceText || "—";
    if (idEl) idEl.textContent = t("walletLine", { id: d.walletId || w.id });
    if (tx) tx.textContent = t("walletRail", { rail: d.settlementRail || "x402_test_points" });
    if (led) {
      const rows = Array.isArray(d.ledger) ? d.ledger.slice(0, 4) : [];
      if (!rows.length) {
        led.innerHTML = '<li class="hub-ledger-empty">' + esc(t("ledgerEmpty")) + "</li>";
      } else {
        led.innerHTML = rows
          .map((e) => {
            const isUsage = e.type === "usage";
            const label = isUsage
              ? e.seconds != null
                ? t("ledgerUsage", { s: e.seconds })
                : t("ledgerUsagePlain")
              : t("ledgerGrant");
            return (
              '<li class="' + (isUsage ? "is-usage" : "is-grant") + '"><span>' +
              esc(label) + " · " + esc(fmtWhen(e.at)) +
              "</span><b>" + esc(e.amountText || "") + " → " + esc(e.balanceAfterText || "") + "</b></li>"
            );
          })
          .join("");
      }
    }
    return;
  }

  if (led) led.innerHTML = "";
  if (w.state === "loading") {
    box.dataset.state = "loading";
    if (bal) bal.textContent = "…";
    if (idEl) idEl.textContent = w.id;
    if (tx) tx.textContent = t("walletLoading");
    return;
  }
  if (w.state === "notfound") {
    box.dataset.state = "notfound";
    if (bal) bal.textContent = "—";
    if (idEl) idEl.textContent = w.id;
    if (tx) tx.textContent = t("walletNotFound", { id: w.id });
    return;
  }
  if (w.state === "error") {
    box.dataset.state = "error";
    if (bal) bal.textContent = "—";
    if (idEl) idEl.textContent = w.id;
    if (tx) tx.textContent = t("walletErr", { err: w.error || "network" });
    return;
  }
  /* 데모 — 이 브라우저에 walletId 없음 */
  box.dataset.state = "demo";
  if (bal) bal.textContent = "—";
  if (idEl) idEl.textContent = t("walletDemoId");
  if (tx) tx.textContent = t("walletDemoBody");
}

function labelKinds(health) {
  const kinds = Array.isArray(health && health.kinds) ? health.kinds : [];
  if (!kinds.length) return t("kamfKinds");
  const map = { owner_apply: "kamfKindOwner", worker_interest: "kamfKindWorker" };
  return kinds.map((k) => (map[k] ? t(map[k]) : String(k))).join(" · ");
}

function labelEntities(health) {
  const ents = Array.isArray(health && health.entities) ? health.entities : [];
  if (!ents.length) return t("kamfEntities");
  const map = { smb: "kamfEntitySmb", sme: "kamfEntitySme" };
  return ents.map((k) => (map[k] ? t(map[k]) : String(k))).join(" · ");
}

function renderKamf() {
  const st = state.kamf.state;
  const card = $("hubKamf");
  if (card) card.dataset.state = st;
  setBadge("hubKamfBadge", st);
  const hc = state.kamf.health;

  if (hc) {
    setText("hubKamfKinds", labelKinds(hc));
    setText("hubKamfEntities", labelEntities(hc));
    const scales = Array.isArray(hc.scales) ? hc.scales.length : 0;
    const nats = Array.isArray(hc.nationalities) ? hc.nationalities.length : 0;
    setText("hubKamfScales", scales || nats ? t("kamfScales", { scales: scales || "—", nats: nats || "—" }) : "—");
    const storage = hc.storage || {};
    setText("hubKamfStorage", storage.cs_consultations && storage.trace ? t("kamfStoreOn") : t("kamfStoreOff"));
    setText(
      "hubKamfStatus",
      t("kamfStatus", { version: hc.apiVersion || "—", rate: hc.rateLimitPerHour != null ? hc.rateLimitPerHour : "—" })
    );
  } else {
    for (const id of ["hubKamfKinds", "hubKamfEntities", "hubKamfScales", "hubKamfStorage", "hubKamfStatus"]) {
      setText(id, "—");
    }
  }

  const note = $("hubKamfNote");
  if (note) {
    const koNote = currentLang() === "ko" && hc && typeof hc.note === "string" && hc.note.trim();
    note.textContent = koNote || t("kamfNote");
  }

  const meta = $("hubKamfMeta");
  if (meta) {
    if (st === "live") {
      meta.classList.remove("is-err");
      meta.textContent = t("metaLive", { time: fmtTimeUtc(state.kamf.at || new Date()) });
    } else if (st === "error") {
      meta.classList.add("is-err");
      meta.textContent = t("metaOffline", { err: state.kamf.error || "network" });
    } else {
      meta.classList.remove("is-err");
      meta.textContent = t("badgeLoading");
    }
  }
}

function renderAll() {
  renderPro();
  renderWallet();
  renderKamf();
}

function showWalletMsg(msg) {
  const el = $("hubWalletMsg");
  if (!el) return;
  if (!msg) {
    el.hidden = true;
    el.textContent = "";
    return;
  }
  el.hidden = false;
  el.textContent = msg;
}

function onWalletSubmit(ev) {
  ev.preventDefault();
  const inp = $("hubWalletInput");
  const id = inp ? inp.value.trim() : "";
  if (!validWalletId(id)) {
    showWalletMsg(t("walletInvalid"));
    return;
  }
  showWalletMsg("");
  rememberWalletId(id);
  loadWallet(id);
}

function bind() {
  const form = $("hubWalletForm");
  if (form) form.addEventListener("submit", onWalletSubmit);
  const proRetry = $("hubProRetry");
  if (proRetry) {
    proRetry.addEventListener("click", () => {
      const jobs = [loadPro()];
      if (state.wallet.id) jobs.push(loadWallet(state.wallet.id));
      Promise.allSettled(jobs);
    });
  }
  const kamfRetry = $("hubKamfRetry");
  if (kamfRetry) kamfRetry.addEventListener("click", () => loadKamf());
  /* 언어 전환(pay.js 가 html lang 을 바꾼다) → 동적 텍스트 다시 그리기 */
  try {
    new MutationObserver(() => renderAll()).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["lang"],
    });
  } catch (e) {}
}

async function init() {
  const id = readWalletId();
  if (id) {
    state.wallet = { state: "loading", id, data: null, error: "" };
    const inp = $("hubWalletInput");
    if (inp) inp.value = id;
  }
  bind();
  renderAll();
  const jobs = [loadPro(), loadKamf()];
  if (id) jobs.push(loadWallet(id));
  await Promise.allSettled(jobs);
  renderAll();
}

if (root) init();
