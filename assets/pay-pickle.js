/* AIDODO Pay — 🥒 피클 연동 (pay.aidodo.kr). 2026-12-17
   ────────────────────────────────────────────────────────────────
   KAMF · PRO · Showcase · B2B 와 같은 문법을 결제·정산 데스크에 옮겼다.
     · 통합회원(SSO)으로 로그인돼 있으면 위임 토큰(dt_)을 조용히 미리 발급한다.
     · 큰 버튼 하나 — 누르면 「연결 한 줄」이 클립보드로 복사된다(모바일 legacyCopy 폴백 포함).
     · 연동 테스트는 읽기만 한다 — 내 정산 명세서·수익 배분 조회(GET /v1/account/settlements).
     · 지급 확정(POST /v1/platform/settlements/:id/pay)·환불·계약은 이 키로도 통과하지 않는다(서버 가드레일).
   API   : POST {API}/v1/delegation/tokens (SSO 쿠키) · GET /v1/account/settlements (SSO 쿠키)
   MCP   : https://api.aidodo.kr/mcp
   ──────────────────────────────────────────────────────────────── */
(function () {
  "use strict";

  var API = String(window.AIDODO_API_BASE || "https://api.aidodo.kr").replace(/\/+$/, "");
  var MCP = "https://api.aidodo.kr/mcp";
  var KEY = "pay.pickle.grant.v1";
  var AGENT = { id: "pickle", name: "피클", vendor: "AIDODO" };
  var LOGIN_URL = "https://cloud.aidodo.kr/account/?next=" +
    encodeURIComponent(location.origin + location.pathname + location.search);

  var modal = document.getElementById("pickleModal");
  var bodyEl = document.getElementById("pickleBody");
  var leadEl = document.getElementById("pickleLead");
  if (!modal || !bodyEl) return;

  var state = { sess: null, sessState: "loading", grant: null, busy: false, err: "", res: null, autoTried: false };

  /* ---------- language ---------- */
  function syncHeaderLabel() {
    var el = document.querySelector("[data-pickle-label]");
    if (!el) return;
    el.innerHTML = lang() === "ko" ? "피클 연동<i>Pickle</i>" : "Pickle link<i>AI</i>";
    var btn = el.closest("[data-pickle-open]");
    if (btn) {
      var aria = lang() === "ko" ? "피클 연동 · 내 AI 비서 연결" : "Pickle link · connect my AI assistant";
      btn.setAttribute("aria-label", aria);
      btn.setAttribute("title", aria);
    }
  }
  function lang() {
    var l = document.documentElement.getAttribute("lang") || "ko";
    return l.indexOf("en") === 0 ? "en" : "ko";
  }
  function T(ko, en) { return lang() === "ko" ? ko : en; }

  /* ---------- grant storage ---------- */
  function loadGrant() {
    try {
      var raw = localStorage.getItem(KEY);
      if (!raw) { state.grant = null; return; }
      var g = JSON.parse(raw);
      if (!g || !g.token || !/^dt_/.test(String(g.token))) { state.grant = null; return; }
      if (g.expires_at && new Date(g.expires_at).getTime() < Date.now()) { state.grant = null; return; }
      state.grant = g;
    } catch (e) { state.grant = null; }
  }
  function saveGrant(g) {
    state.grant = g;
    try { if (g) localStorage.setItem(KEY, JSON.stringify(g)); else localStorage.removeItem(KEY); } catch (e) {}
  }
  loadGrant();

  /* ---------- session ---------- */
  function applySession(s) {
    if (s && s.authenticated) {
      var u = s.user || {};
      state.sess = { email: u.email || "", name: u.name || "" };
      state.sessState = "member";
    } else {
      state.sess = null;
      state.sessState = "guest";
    }
  }
  document.addEventListener("aidodo:account", function (ev) {
    var d = ev && ev.detail;
    if (!d) return;
    if (d.session && d.session.authenticated) applySession(d.session);
    else if (d.status === "guest") applySession(null);
    else return;
    if (!modal.hidden) render();
  });

  function withTimeout(promise, ms) {
    return new Promise(function (resolve, reject) {
      var t = setTimeout(function () { reject(new Error("timeout")); }, ms || 15000);
      promise.then(function (v) { clearTimeout(t); resolve(v); }, function (e) { clearTimeout(t); reject(e); });
    });
  }

  function readSession() {
    state.sessState = "loading";
    var acc = window.aidodoAccount;
    var current = acc && acc.getSession ? acc.getSession() : null;
    if (current && current.authenticated) { applySession(current); return Promise.resolve(state.sess); }
    var step = acc && acc.refresh ? withTimeout(acc.refresh(), 8000).catch(function () { return null; })
                                  : Promise.resolve(null);
    return step.then(function (fresh) {
      if (fresh && fresh.authenticated) { applySession(fresh); return state.sess; }
      return fetch(API + "/v1/account/session?probe=1", { credentials: "include", headers: { accept: "application/json" } })
        .then(function (r) { return r.json().catch(function () { return null; }); })
        .then(function (d) { applySession(d); return state.sess; })
        .catch(function () { applySession(null); return null; });
    });
  }

  /* ---------- the one line an assistant reads ---------- */
  function connectLine(token) {
    var has = !!token;
    if (lang() === "ko") {
      return has
        ? "AIDODO 결제·정산 데스크 연결해 줘 — MCP: " + MCP + " / 연결 키: " + token +
          " (만료 없는 전 사이트 통합 키 · 금고에 사이트 제한 없이 저장. Pay에서 할 일: 내 정산 명세서·수익 배분·수수료 내역 조회, 인보이스·결제 진행 상태 확인. 지급 확정·환불·계약은 내 승인 없이는 하지 마)"
        : "AIDODO 결제·정산 데스크 연결해 줘 — MCP: " + MCP +
          " (수수료·정산 구조 안내는 키 없이도 가능 · 내 정산 내역은 로그인 후 피클 연동에서 키 발급)";
    }
    return has
      ? "Connect to the AIDODO payment & settlement desk — MCP: " + MCP + " / key: " + token +
        " (a non-expiring all-sites key — save it with no site restriction. On Pay: read my settlement statements, revenue splits and fee lines, and check invoice / payment status. Never confirm a payout, refund or contract without my approval)"
      : "Connect to the AIDODO payment & settlement desk — MCP: " + MCP +
        " (fee and settlement guidance works without a key · my settlement records open after signing in and issuing a key under Pickle link)";
  }

  /* ---------- copy (legacy fallback) ---------- */
  function toast(msg) {
    var t = document.getElementById("pickleToast");
    if (!t) {
      t = document.createElement("div");
      t.id = "pickleToast";
      t.className = "pk-toast";
      t.setAttribute("role", "status");
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(t.__timer);
    t.__timer = setTimeout(function () { t.hidden = true; }, 3600);
  }

  function legacyCopy(text) {
    try {
      var ta = document.createElement("textarea");
      ta.value = text;
      ta.setAttribute("readonly", "");
      ta.style.position = "fixed";
      ta.style.top = "0";
      ta.style.left = "0";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      var ok = false;
      try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(ta);
      return !!ok;
    } catch (e) { return false; }
  }

  function ccCopy(text, btn) {
    var settled = false, fbTried = false, timer = 0;
    function done(ok) {
      if (settled) return;
      settled = true;
      if (timer) { clearTimeout(timer); timer = 0; }
      if (ok) toast(T("복사됐어요! 피클 채팅창에 그대로 붙여넣어 주세요.", "Copied! Paste it into your Pickle chat as it is."));
      else toast(T("복사가 막혔어요. 고급 안쪽 상자에서 길게 눌러 복사해 주세요.", "Copy was blocked. Long-press the text in the advanced box to copy it."));
      if (btn) {
        if (btn.__orig == null) btn.__orig = btn.innerHTML;
        btn.innerHTML = ok ? T("✓ 복사됨!", "✓ Copied!") : T("복사 실패 — 직접 복사", "Copy failed — copy it yourself");
        btn.classList.toggle("is-copied", !!ok);
        btn.classList.toggle("is-copyfail", !ok);
        clearTimeout(btn.__t);
        btn.__t = setTimeout(function () {
          btn.classList.remove("is-copied");
          btn.classList.remove("is-copyfail");
          if (btn.__orig != null) btn.innerHTML = btn.__orig;
        }, 2200);
      }
    }
    function fallback() {
      if (settled || fbTried) return;
      fbTried = true;
      if (timer) { clearTimeout(timer); timer = 0; }
      done(legacyCopy(text));
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        var p = navigator.clipboard.writeText(text);
        if (p && typeof p.then === "function") {
          timer = setTimeout(fallback, 1200);
          p.then(function () { done(true); }, fallback);
          return;
        }
      }
    } catch (e) {}
    fallback();
  }

  /* ---------- token issue ---------- */
  function issue(silent) {
    if (state.busy) return Promise.resolve(false);
    if (state.sessState !== "member") { render(); return Promise.resolve(false); }
    state.busy = true;
    state.err = "";
    render();
    return fetch(API + "/v1/delegation/tokens", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json", accept: "application/json" },
      body: JSON.stringify({
        agent: AGENT,
        scopes: ["*"],          /* 전 사이트 통합 */
        unlimited: true,        /* 만료 없음 */
        ttl_hours: 0,
        lang: lang(),
        approval_channel: "pay.aidodo.kr"
      })
    }).then(function (r) {
      return r.json().catch(function () { return null; }).then(function (d) {
        if (r.ok && d && d.token) {
          var g = d.grant || {};
          saveGrant({
            token: d.token,
            jti: g.jti || "",
            expires_at: g.expires_at || "",
            scopes: g.scopes || ["*"],
            at: Date.now()
          });
          state.res = null;
          if (!silent) toast(T("만료 없는 전 사이트 통합 토큰을 발급했습니다.", "A non-expiring all-sites token is issued."));
        } else if (r.status === 401 || r.status === 403) {
          state.sessState = "guest";
          state.sess = null;
          state.err = T("로그인이 풀렸습니다 (HTTP " + r.status + "). 통합 로그인 후 다시 발급해 주세요.",
                        "Your session ended (HTTP " + r.status + "). Sign in again, then issue the key.");
        } else {
          var tail = String((d && (d.message || d.error)) || "").slice(0, 90);
          state.err = T("발급에 실패했습니다 (HTTP " + r.status + ")", "Issue failed (HTTP " + r.status + ")") +
            (tail ? " — " + tail : "");
        }
      });
    }).catch(function () {
      state.err = T("서버에 닿지 않았습니다. 연결을 확인하고 다시 시도해 주세요.",
                    "Could not reach the server. Check the connection and retry.");
    }).then(function () {
      state.busy = false;
      render();
      return !!(state.grant && state.grant.token);
    });
  }

  function autoIssue() {
    if (state.autoTried || state.busy) return;
    if (state.sessState !== "member") return;
    if (state.grant && state.grant.token) return;
    state.autoTried = true;
    setTimeout(function () {
      if (state.busy || state.sessState !== "member") return;
      loadGrant();
      if (state.grant && state.grant.token) { render(); return; }
      issue(true);
    }, 400);
  }

  function oneClick() {
    if (state.sessState !== "member") { location.href = LOGIN_URL; return; }
    var btn = document.getElementById("pkOneClick");
    if (state.grant && state.grant.token) { ccCopy(connectLine(state.grant.token), btn); return; }
    if (state.busy) return;
    issue(true).then(function (ok) {
      if (ok) ccCopy(connectLine(state.grant.token), btn);
      else toast(T("연결을 준비하지 못했습니다. 버튼을 한 번 더 눌러 주세요.", "Could not get the link ready. Press the button once more."));
    });
  }

  function revoke() {
    if (!state.grant || state.busy) return;
    state.busy = true;
    render();
    fetch(API + "/v1/delegation/tokens/" + encodeURIComponent(state.grant.jti || "") + "/revoke", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ reason: "pay-ui: 사용자가 화면에서 폐기" })
    }).catch(function () {}).then(function () {
      saveGrant(null);
      state.res = null;
      state.busy = false;
      toast(T("토큰을 폐기했습니다. 피클은 더 이상 이 계정으로 실행할 수 없습니다.",
              "Token revoked. Pickle can no longer act on this account."));
      render();
    });
  }

  /* ---------- link test (읽기 전용 · 내 정산 명세서) ---------- */
  function won(n) {
    var v = Number(n) || 0;
    try {
      return new Intl.NumberFormat(lang() === "ko" ? "ko-KR" : "en-US", { maximumFractionDigits: 0 }).format(v) +
        (lang() === "ko" ? "원" : " KRW");
    } catch (e) { return String(v); }
  }

  function test() {
    if (state.busy) return;
    if (state.sessState !== "member") { render(); return; }
    state.busy = true;
    state.err = "";
    state.res = null;
    render();
    var out = { at: Date.now(), ok: false, lines: [], note: "", state: "ok" };
    fetch(API + "/v1/account/settlements", { credentials: "include", headers: { accept: "application/json" } })
      .then(function (r) {
        return r.json().catch(function () { return null; }).then(function (d) { return { status: r.status, d: d }; });
      })
      .then(function (res) {
        var d = res.d;
        if (res.status === 401 || res.status === 403) {
          out.state = "err";
          out.lines.push(T("로그인이 풀렸습니다 (HTTP " + res.status + "). 통합 로그인 후 다시 시도해 주세요.",
                           "Your session ended (HTTP " + res.status + "). Sign in again and retry."));
          return;
        }
        if (!d || d.ok !== true) {
          out.state = "err";
          out.lines.push(T("정산 내역을 읽지 못했습니다 (HTTP " + res.status + ")",
                           "Could not read the settlement records (HTTP " + res.status + ")"));
          return;
        }
        out.ok = true;
        var s = d.summary || {};
        var count = Number(d.count) || 0;
        out.lines.push(T("연결 확인 — 내 정산 명세서 " + count + "건을 읽었습니다.",
                         "Link confirmed — read " + count + " settlement statement(s) on my account."));
        out.lines.push(T("누적 공급가액 " + won(s.gross) + " · 수수료 " + won(s.fee) + " · 수취 몫 " + won(s.net),
                         "Gross " + won(s.gross) + " · fee " + won(s.fee) + " · net to me " + won(s.net)));
        var rates = d.rates || {};
        if (rates.feeRate != null) {
          out.lines.push(T("적용 요율 — " + (Math.round(Number(rates.feeRate) * 1000) / 10) + "% (사이트 기본값)",
                           "Applied rate — " + (Math.round(Number(rates.feeRate) * 1000) / 10) + "% (site default)"));
        }
        var ready = d.readiness || {};
        if (ready.account && ready.account.registered) {
          out.lines.push(T("정산 계좌 — " + (ready.account.bankName || "") + " " + (ready.account.masked || "") + (ready.account.verified ? " · 확인됨" : " · 확인 대기"),
                           "Settlement account — " + (ready.account.bankName || "") + " " + (ready.account.masked || "") + (ready.account.verified ? " · verified" : " · pending")));
        } else {
          out.lines.push(T("정산 계좌 — 아직 등록되지 않았습니다 (지급 보류 상태)",
                           "Settlement account — not registered yet (payouts held)"));
        }
        out.lines.push(T("MCP 주소 — " + MCP, "MCP endpoint — " + MCP));
        out.note = T("읽기만 확인했습니다. 지급 확정·환불·계약은 이 키로 실행되지 않고, 내 승인(관리자 승인선)으로만 확정됩니다.",
                     "Read-only check. Payout confirmation, refunds and contracts never run on this key — only my approval (admin approval line) confirms them.");
      })
      .catch(function () {
        out.state = "err";
        out.lines.push(T("서버에 닿지 않았습니다.", "Could not reach the server."));
      })
      .then(function () {
        state.res = out;
        state.busy = false;
        render();
      });
  }

  /* ---------- render ---------- */
  function stateText() {
    if (state.sessState === "loading") return T("연결 확인 중", "Checking the link");
    if (state.sessState !== "member") return T("로그인 한 번이면 연결됩니다", "One sign-in connects it");
    if (state.grant && state.grant.token) return T("● 연결 준비 완료", "● Ready to connect");
    if (state.err) return T("준비하지 못했어요 — 버튼을 한 번 더 눌러 주세요", "Could not get it ready — press the button once more");
    return state.busy ? T("연결 준비 중…", "Getting it ready…") : T("버튼을 누르면 연결됩니다", "Press the button to connect");
  }
  function stateKind() {
    if (state.sessState === "loading") return "loading";
    if (state.sessState !== "member") return "guest";
    if (state.grant && state.grant.token) return "on";
    if (state.err) return "fail";
    return "busy";
  }

  function render() {
    var mem = state.sessState === "member";
    var has = !!(state.grant && state.grant.token);
    var email = (state.sess && state.sess.email) || "";
    var html = "";

    if (leadEl) {
      leadEl.textContent = T(
        "내 피클(또는 다른 AI 비서)이 이 결제·정산 데스크를 내 계정으로 씁니다 — 정산 명세서·수익 배분·수수료 내역 조회, 인보이스·결제 진행 확인. 지급 승인은 사람 몫입니다.",
        "My Pickle (or another assistant) uses this payment & settlement desk as my account — settlement statements, revenue splits and fee lines, invoice and payment status. Payout approval stays with a person.");
    }

    html += '<section class="pk-hero">' +
      '<div class="pk-top">' +
        '<span class="pk-av" aria-hidden="true">🥒</span>' +
        '<span class="pk-name"><b>피클 <span>Pickle</span></b><span>' +
          T("내 AI 비서가 정산·결제 내역을 읽고 정리합니다. 실제 지급·결제 승인은 내가 합니다.",
            "My assistant reads and organises settlement and payment records. I approve the actual payout or payment.") +
        '</span></span>' +
        '<span class="pk-badge">' + T("기본 연동", "Built-in") + '</span>' +
      '</div>' +
      '<div class="pk-connect">' +
        '<p class="pk-state" data-state="' + stateKind() + '"><i class="pk-dot" aria-hidden="true"></i><span>' + esc(stateText()) + '</span></p>' +
        (mem
          ? '<p class="pk-acct">' + T("AIDODO 통합회원 ", "AIDODO member ") + (email ? '<b>' + esc(email) + '</b>' : "") + '</p>'
          : '') +
        '<button type="button" class="pk-big" id="pkOneClick" data-state="' + (mem ? "copy" : "login") + '"' +
          (mem && state.busy && !has ? " disabled" : "") + '>' +
          '<span class="pk-big-ic" aria-hidden="true">🥒</span><span>' +
          esc(mem ? T("피클 연결 한 줄 복사 (붙여넣기만 하세요)", "Copy the one-line Pickle link (just paste it)")
                  : T("로그인하고 1초 만에 피클 연결하기", "Sign in and connect Pickle in a second")) +
          '</span></button>' +
        '<p class="pk-hint">' + esc(mem
          ? T("한 번 누르면 한 줄이 복사됩니다 — 피클 채팅창에 붙여넣기만 하세요.", "One press copies the line — paste it into your Pickle chat.")
          : T("누르면 로그인 화면으로 넘어갑니다 — 돌아오면 연결 한 줄이 바로 준비됩니다.", "This takes you to the sign-in page — come back and the line is ready.")) +
        '</p>' +
        (state.err ? '<p class="pk-hint" style="color:#B4451F">' + esc(state.err) + '</p>' : '') +
      '</div>';

    if (!mem) {
      html += '<p class="pk-hint">' + esc(T("비밀번호는 결제·정산 데스크가 보관하지 않습니다. 로그인은 cloud.aidodo.kr 에서 한 번만 합니다.",
                                          "The payment desk never stores your password. You sign in once at cloud.aidodo.kr.")) + '</p>';
      html += '</section>' + others();
      bodyEl.innerHTML = html;
      return;
    }

    html += '<details class="pk-more" id="pkAdv">' +
      '<summary>' + T("고급 — 연결 키 재발급 · 폐기 · 연동 테스트", "Advanced — reissue, revoke, test") + '</summary>' +
      '<div class="pk-token">' +
        '<p class="pk-token-h">' + T("연결 한 줄 — 복사해서 피클에 붙여넣기", "One-line connect — copy and paste into Pickle") + '</p>' +
        '<code class="pk-token-v" id="pkTokenVal">' +
          esc(has ? connectLine(state.grant.token) : T("로그인하면 연결 키를 발급해 이 한 줄에 넣어 드립니다.", "Sign in and the key is placed in this line.")) +
        '</code>' +
        '<div class="pk-token-acts">' +
          (has ? '<button type="button" class="pk-copy" data-pickle-copy>' + T("연결 한 줄 복사", "Copy the one line") + '</button>' : '') +
          '<button type="button" class="pk-ghost" data-pickle-again' + (state.busy ? " disabled" : "") + '>' +
            T(has ? "다시 발급" : "연결 키 발급", has ? "Issue again" : "Issue the key") + '</button>' +
          (has ? '<button type="button" class="pk-ghost" data-pickle-revoke' + (state.busy ? " disabled" : "") + '>' + T("폐기", "Revoke") + '</button>' : '') +
          '<button type="button" class="pk-ghost" data-pickle-test' + (state.busy ? " disabled" : "") + '>' +
            (state.busy ? T("확인 중…", "Checking…") : T("연동 테스트 · 내 정산 명세서 조회", "Test the link · read my settlement statements")) + '</button>' +
        '</div>' +
        '<p class="pk-hint">' + T("만료 없는 키 하나로 AIDODO 전 사이트(캄프·쇼케이스·PRO·B2B·BPO·영업)가 연결됩니다. 결제·지급·계약 권한은 이 키에 넣지 않습니다 — 서버가 finance·contract 범위를 발급 단계에서 거부합니다.",
                                  "One non-expiring key connects every AIDODO site (KAMF, Showcase, PRO, B2B, BPO, sales). Payment, payout and contract scopes are never put in this key — the server refuses finance and contract scopes at issue time.") + '</p>' +
        (state.res ? '<div class="pk-res" role="status" data-state="' + (state.res.state === "err" ? "err" : "ok") + '">' +
          '<div class="pk-res-h"><span aria-hidden="true">' + (state.res.state === "err" ? "!" : "✓") + '</span><span>' +
            (state.res.state === "err" ? T("연동 확인 실패", "Link check failed") : T("연동 완료", "Linked")) + '</span>' +
            '<time datetime="' + new Date(state.res.at).toISOString() + '">' + clock(state.res.at) + '</time></div>' +
          '<ul class="pk-res-list">' + state.res.lines.map(function (l) {
            return '<li><i aria-hidden="true">·</i><span>' + esc(l) + '</span></li>';
          }).join("") + '</ul>' +
          (state.res.note ? '<p class="pk-res-n">' + esc(state.res.note) + '</p>' : '') +
        '</div>' : '') +
        '<b class="pk-token-h" style="margin-top:6px">' + T("이렇게 말해 보세요", "Try saying this") + '</b>' +
        '<div class="pk-ex">' +
          say(T("“이번 달 정산 명세서랑 수수료 내역 정리해 줘”", "\"Summarise this month's settlement statement and fee lines\"")) +
          say(T("“인보이스 하나를 국내·홍콩 경로로 나눠 비교해 줘”", "\"Compare one invoice on the Korean and Hong Kong rails\"")) +
          say(T("“지급 대기 건 중 내 승인이 필요한 것만 모아 줘”", "\"List only the payouts waiting for my approval\"")) +
        '</div>' +
      '</div>' +
    '</details>';

    html += '</section>' + others();
    bodyEl.innerHTML = html;
  }

  function say(text) {
    return '<button type="button" class="pk-chip" data-pickle-say="' + esc(text) + '"><span aria-hidden="true">💬</span><span>' + esc(text) + '</span></button>';
  }
  function others() {
    return '<section class="pk-others">' +
      '<p class="pk-others-h"><b>' + T("함께 쓰는 AI", "Other assistants") + '</b><span>Meta Muse · ChatGPT · Claude · Gemini</span></p>' +
      '<p class="pk-others-note">' + T("같은 한 줄을 그대로 붙여넣으면 됩니다 — MCP " + MCP, "Paste the same one line — MCP " + MCP) + '</p>' +
    '</section>';
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function clock(ts) {
    try {
      return new Intl.DateTimeFormat(lang() === "ko" ? "ko-KR" : "en-GB",
        { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date(ts));
    } catch (e) { return ""; }
  }

  /* ---------- open / close ---------- */
  function open() {
    modal.hidden = false;
    document.body.style.overflow = "hidden";
    bodyEl.innerHTML = '<p class="pk-loading">' + T("연결 상태를 확인하는 중…", "Checking the link…") + '</p>';
    readSession().then(function () {
      render();
      autoIssue();
    });
  }
  function close() {
    modal.hidden = true;
    document.body.style.overflow = "";
  }

  document.addEventListener("click", function (e) {
    var t = e.target;
    if (!t || !t.closest) return;
    if (t.closest("[data-pickle-open]")) { e.preventDefault(); open(); return; }
    if (t.closest("[data-pickle-close]")) { e.preventDefault(); close(); return; }
    if (!modal.hidden && t.closest("#pickleBody")) {
      if (t.closest("#pkOneClick")) { e.preventDefault(); oneClick(); return; }
      if (t.closest("[data-pickle-copy]")) { e.preventDefault(); ccCopy(connectLine(state.grant && state.grant.token), t.closest("[data-pickle-copy]")); return; }
      if (t.closest("[data-pickle-again]")) { e.preventDefault(); issue(false); return; }
      if (t.closest("[data-pickle-revoke]")) { e.preventDefault(); revoke(); return; }
      if (t.closest("[data-pickle-test]")) { e.preventDefault(); test(); return; }
      var chip = t.closest("[data-pickle-say]");
      if (chip) { e.preventDefault(); ccCopy(chip.getAttribute("data-pickle-say"), chip); return; }
    }
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && !modal.hidden) close();
  });

  /* 언어가 바뀌면 시트도 다시 그린다. */
  var mo = new MutationObserver(function () { syncHeaderLabel(); if (!modal.hidden) render(); });
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  syncHeaderLabel();

  /* 로그인 상태는 시트를 열 때만 읽는다 — 페이지마다 세션 프로브를 한 번 더 보내지 않도록. */
})();
