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
    var L = lang();
    var head = L === "ko" ? "피클 연동<i>Pickle</i>" : L === "ja" ? "Pickle 連携<i>AI</i>" : L === "zh" ? "Pickle 連結<i>AI</i>" : L === "vi" ? "Kết nối Pickle<i>AI</i>" : "Pickle link<i>AI</i>";
    el.innerHTML = head;
    var btn = el.closest("[data-pickle-open]");
    if (btn) {
      var aria = L === "ko" ? "피클 연동 · 내 AI 비서 연결" : L === "ja" ? "Pickle 連携 · 私の AI 秘書を接続" : L === "zh" ? "Pickle 連結 · 連接我的 AI 助理" : L === "vi" ? "Kết nối Pickle · trợ lý AI của tôi" : "Pickle link · connect my AI assistant";
      btn.setAttribute("aria-label", aria);
      btn.setAttribute("title", aria);
    }
  }
  function lang() {
    var l = (document.documentElement.getAttribute("lang") || "ko").toLowerCase();
    if (l.indexOf("en") === 0) return "en";
    if (l.indexOf("ja") === 0) return "ja";
    if (l.indexOf("zh") === 0) return "zh";
    if (l.indexOf("vi") === 0) return "vi";
    return "ko";
  }
  var L5 = {"복사됐어요! 피클 채팅창에 그대로 붙여넣어 주세요.": ["コピーしました！Pickle のチャットにそのまま貼り付けてください。", "已複製！請直接貼到 Pickle 聊天視窗。", "Đã sao chép! Hãy dán vào cửa sổ chat Pickle."], "복사가 막혔어요. 고급 안쪽 상자에서 길게 눌러 복사해 주세요.": ["コピーがブロックされました。詳細内のボックスを長押ししてコピーしてください。", "複製被封鎖了。請在進階欄位的文字框長按複製。", "Sao chép bị chặn. Hãy nhấn giữ văn bản trong ô nâng cao để sao chép."], "✓ 복사됨!": ["✓ コピー済み!", "✓ 已複製！", "✓ Đã sao chép!"], "복사 실패 — 직접 복사": ["コピー失敗 — 手動でコピー", "複製失敗 — 請手動複製", "Sao chép thất bại — tự sao chép"], "만료 없는 전 사이트 통합 토큰을 발급했습니다.": ["無期限の全サイト統合トークンを発行しました。", "已發行無期限的全站整合權杖。", "Đã cấp token tích hợp toàn trang không hết hạn."], "서버에 닿지 않았습니다. 연결을 확인하고 다시 시도해 주세요.": ["サーバーに届きませんでした。接続を確認して再度お試しください。", "無法連線到伺服器。請確認網路後再試。", "Không kết nối được máy chủ. Hãy kiểm tra mạng và thử lại."], "연결을 준비하지 못했습니다. 버튼을 한 번 더 눌러 주세요.": ["連携を準備できませんでした。ボタをもう一度押してください。", "無法準備連線。請再按一次按鈕。", "Không chuẩn bị được liên kết. Hãy nhấn nút thêm lần nữa."], "토큰을 폐기했습니다. 피클은 더 이상 이 계정으로 실행할 수 없습니다.": ["トークンを破棄しました。Pickle はもうこのアカウントで実行できません。", "已撤銷權杖。Pickle 無法再以此帳號執行。", "Đã thu hồi token. Pickle không thể thao tác bằng tài khoản này nữa."], "서버에 닿지 않았습니다.": ["サーバーに届きませんでした。", "無法連線到伺服器。", "Không kết nối được máy chủ."], "연결 확인 중": ["連携を確認中", "正在確認連線", "Đang kiểm tra liên kết"], "로그인 한 번이면 연결됩니다": ["ログイン1回で連携できます", "登入一次即可連線", "Đăng nhập một lần là kết nối được"], "● 연결 준비 완료": ["● 連携準備完了", "● 連線已就緒", "● Sẵn sàng kết nối"], "준비하지 못했어요 — 버튼을 한 번 더 눌러 주세요": ["準備できませんでした — ボタをもう一度押してください", "尚未準備好 — 請再按一次按鈕", "Chưa chuẩn bị xong — hãy nhấn nút thêm lần nữa"], "연결 준비 중…": ["連携を準備中…", "正在準備連線…", "Đang chuẩn bị kết nối…"], "버튼을 누르면 연결됩니다": ["ボタンを押すと連携されます", "按下按鈕即可連線", "Nhấn nút để kết nối"], "내 피클(또는 다른 AI 비서)이 이 결제·정산 데스크를 내 계정으로 씁니다 — 정산 명세서·수익 배분·수수료 내역 조회, 인보이스·결제 진행 확인. 지급 승인은 사람 몫입니다.": ["私の Pickle（または他の AI 秘書）がこの決済・精算デスクを私のアカウントで使います — 精算明細書・収益配分・手数料内訳の照会、請求書・決済進行の確認。支払承認は人の役目です。", "我的 Pickle（或其他 AI 助理）會以此帳號使用這個付款・結算工作台 — 查詢結算明細、收益分配、手續費明細，確認發票與付款進度。付款核准仍由人決定。", "Pickle của tôi (hoặc trợ lý AI khác) dùng bàn thanh toán · quyết toán này bằng tài khoản của tôi — xem bảng quyết toán, chia doanh thu, chi tiết phí, trạng thái hóa đơn và thanh toán. Người phê duyệt chi trả."], "내 AI 비서가 정산·결제 내역을 읽고 정리합니다. 실제 지급·결제 승인은 내가 합니다.": ["私の AI 秘書が精算・決済の内訳を読み整理します。実際の支払・決済承認は私が行います。", "我的 AI 助理會讀取並整理結算・付款明細。實際付款核准由我決定。", "Trợ lý AI của tôi đọc và sắp xếp dữ liệu quyết toán · thanh toán. Tôi phê duyệt khoản chi thực tế."], "기본 연동": ["基本連携", "內建連線", "Tích hợp sẵn"], "AIDODO 통합회원 ": ["AIDODO 統合会員 ", "AIDODO 整合會員 ", "Thành viên AIDODO "], "피클 연결 한 줄 복사 (붙여넣기만 하세요)": ["Pickle 連携の1行をコピー（貼り付けるだけ）", "複製 Pickle 連線一行（貼上即可）", "Sao chép dòng kết nối Pickle (chỉ cần dán)"], "로그인하고 1초 만에 피클 연결하기": ["ログインして1秒で Pickle を連携", "登入後 1 秒完成 Pickle 連線", "Đăng nhập và kết nối Pickle trong 1 giây"], "한 번 누르면 한 줄이 복사됩니다 — 피클 채팅창에 붙여넣기만 하세요.": ["1回押すと1行がコピーされます — Pickle のチャットに貼り付けるだけです。", "按一次即複製一行 — 直接貼到 Pickle 聊天視窗即可。", "Nhấn một lần là sao chép dòng lệnh — chỉ cần dán vào chat Pickle."], "누르면 로그인 화면으로 넘어갑니다 — 돌아오면 연결 한 줄이 바로 준비됩니다.": ["押すとログイン画面へ移動します — 戻ると連携の1行がすぐ準備されます。", "按下會前往登入畫面 — 回來後連線一行就準備好了。", "Nhấn sẽ đến trang đăng nhập — quay lại là dòng kết nối sẵn sàng."], "비밀번호는 결제·정산 데스크가 보관하지 않습니다. 로그인은 cloud.aidodo.kr 에서 한 번만 합니다.": ["パスワードは決済・精算デスクが保管しません。ログインは cloud.aidodo.kr で一度だけ行います。", "付款・結算工作台不保存密碼。登入只在 cloud.aidodo.kr 進行一次。", "Bàn thanh toán · quyết toán không lưu mật khẩu. Chỉ đăng nhập một lần tại cloud.aidodo.kr."], "고급 — 연결 키 재발급 · 폐기 · 연동 테스트": ["詳細 — 連携キーの再発行 · 破棄 · 連携テスト", "進階 — 重新發行連線金鑰 · 撤銷 · 連線測試", "Nâng cao — cấp lại · thu hồi · kiểm tra khóa kết nối"], "연결 한 줄 — 복사해서 피클에 붙여넣기": ["連携の1行 — コピーして Pickle に貼り付け", "連線一行 — 複製後貼到 Pickle", "Dòng kết nối — sao chép và dán vào Pickle"], "로그인하면 연결 키를 발급해 이 한 줄에 넣어 드립니다.": ["ログインすると連携キーを発行し、この1行に入れます。", "登入後會發行連線金鑰並放入這一行。", "Đăng nhập sẽ cấp khóa kết nối và đưa vào dòng này."], "연결 한 줄 복사": ["連携1行をコピー", "複製連線一行", "Sao chép dòng kết nối"], "다시 발급": ["再発行", "重新發行", "Cấp lại"], "연결 키 발급": ["連携キーを発行", "發行連線金鑰", "Cấp khóa kết nối"], "폐기": ["破棄", "撤銷", "Thu hồi"], "확인 중…": ["確認中…", "確認中…", "Đang kiểm tra…"], "연동 테스트 · 내 정산 명세서 조회": ["連携テスト · 私の精算明細書を照会", "連線測試 · 查詢我的結算明細", "Kiểm tra liên kết · đọc bảng quyết toán của tôi"], "만료 없는 키 하나로 AIDODO 전 사이트(캄프·쇼케이스·PRO·B2B·BPO·영업)가 연결됩니다. 결제·지급·계약 권한은 이 키에 넣지 않습니다 — 서버가 finance·contract 범위를 발급 단계에서 거부합니다.": ["無期限のキー1つで AIDODO 全サイト（KAMF・Showcase・PRO・B2B・BPO・営業）が連携されます。決済・支払・契約の権限はこのキーに含めません — サーバーが finance・contract スコープを発行段階で拒否します。", "以一個無期限金鑰即可連接 AIDODO 所有網站（KAMF・Showcase・PRO・B2B・BPO・業務）。付款・撥款・合約權限不放入此金鑰 — 伺服器在發行階段即拒絕 finance・contract 範圍。", "Một khóa không hết hạn kết nối mọi site AIDODO (KAMF · Showcase · PRO · B2B · BPO · kinh doanh). Không đưa quyền thanh toán · chi trả · hợp đồng vào khóa này — máy chủ từ chối phạm vi finance · contract ngay khi cấp."], "연동 확인 실패": ["連携確認失敗", "連線確認失敗", "Kiểm tra liên kết thất bại"], "연동 완료": ["連携完了", "連線完成", "Đã kết nối"], "이렇게 말해 보세요": ["こう話してみてください", "可以這樣說", "Hãy thử nói như sau"], "“이번 달 정산 명세서랑 수수료 내역 정리해 줘”": ["「今月の精算明細書と手数料内訳を整理して」", "「幫我整理這個月的結算明細和手續費明細」", "“Tóm tắt bảng quyết toán và chi tiết phí tháng này”"], "“인보이스 하나를 국내·해외 수취 경로로 나눠 비교해 줘”": ["「請求書1件を国内・海外受取ルートに分けて比較して」", "「把一張發票分成韓國・海外收款路徑比較給我」", "“So sánh một hóa đơn qua tuyến Hàn Quốc và thu nước ngoài”"], "“지급 대기 건 중 내 승인이 필요한 것만 모아 줘”": ["「支払待ちのうち私の承認が必要なものだけ集めて」", "「只列出待撥款中需要我核准的項目」", "“Chỉ liệt kê khoản chờ chi cần tôi phê duyệt”"], "함께 쓰는 AI": ["併用する AI", "一起使用的 AI", "Trợ lý AI khác"], "연결 상태를 확인하는 중…": ["連携状態を確認中…", "正在確認連線狀態…", "Đang kiểm tra trạng thái kết nối…"]};
  var TPL = {"ja": {"sessionExpiredIssue": "ログインが切れました（HTTP {s}）。統合ログイン後に再発行してください。", "issueFailed": "発行に失敗しました（HTTP {s}）", "sessionExpiredTest": "ログインが切れました（HTTP {s}）。統合ログイン後に再度お試しください。", "readFailed": "精算内訳を読み取れませんでした（HTTP {s}）", "linkConfirmed": "連携確認 — 私の精算明細書 {s} 件を読みました。", "totals": "累計供給価額 {gross} · 手数料 {fee} · 受取分 {net}", "appliedRate": "適用料率 — {s}%（サイト既定値）", "accountReady": "精算口座 — {bank} {masked}{st}", "accountVerified": " · 確認済み", "accountPending": " · 確認待ち", "accountNone": "精算口座 — まだ登録されていません（支払保留状態）", "mcpEndpoint": "MCP アドレス — {s}", "readOnlyNote": "読み取りのみ確認しました。支払確定・返金・契約はこのキーで実行されず、私の承認（管理者承認線）でのみ確定します。", "pasteMCP": "同じ1行をそのまま貼り付ければOKです — MCP {s}"}, "zh": {"sessionExpiredIssue": "登入已失效（HTTP {s}）。請整合登入後重新發行。", "issueFailed": "發行失敗（HTTP {s}）", "sessionExpiredTest": "登入已失效（HTTP {s}）。請整合登入後再試。", "readFailed": "無法讀取結算明細（HTTP {s}）", "linkConfirmed": "連線確認 — 已讀取我的結算明細 {s} 筆。", "totals": "累計供給額 {gross} · 手續費 {fee} · 實收 {net}", "appliedRate": "適用費率 — {s}%（站點預設值）", "accountReady": "結算帳戶 — {bank} {masked}{st}", "accountVerified": " · 已確認", "accountPending": " · 待確認", "accountNone": "結算帳戶 — 尚未登記（暫緩撥款）", "mcpEndpoint": "MCP 位址 — {s}", "readOnlyNote": "僅確認讀取。撥款確認・退款・合約不會以此金鑰執行，只會經我的核准（管理員核准線）確認。", "pasteMCP": "貼上同一行即可 — MCP {s}"}, "vi": {"sessionExpiredIssue": "Phiên đăng nhập đã hết (HTTP {s}). Hãy đăng nhập tích hợp rồi cấp lại.", "issueFailed": "Cấp thất bại (HTTP {s})", "sessionExpiredTest": "Phiên đăng nhập đã hết (HTTP {s}). Hãy đăng nhập tích hợp rồi thử lại.", "readFailed": "Không đọc được dữ liệu quyết toán (HTTP {s})", "linkConfirmed": "Đã xác nhận liên kết — đã đọc {s} bảng quyết toán của tôi.", "totals": "Tổng giá trị cung ứng {gross} · phí {fee} · thực nhận {net}", "appliedRate": "Tỷ lệ áp dụng — {s}% (mặc định của site)", "accountReady": "Tài khoản quyết toán — {bank} {masked}{st}", "accountVerified": " · đã xác minh", "accountPending": " · chờ xác minh", "accountNone": "Tài khoản quyết toán — chưa đăng ký (tạm giữ chi trả)", "mcpEndpoint": "Địa chỉ MCP — {s}", "readOnlyNote": "Chỉ kiểm tra quyền đọc. Xác nhận chi trả · hoàn tiền · hợp đồng không chạy bằng khóa này, chỉ do tôi phê duyệt (tuyến phê duyệt quản trị).", "pasteMCP": "Dán nguyên dòng này là được — MCP {s}"}};
  TPL.en = {"sessionExpiredIssue": "Your session ended (HTTP {s}). Sign in again, then issue the key.", "issueFailed": "Issue failed (HTTP {s})", "sessionExpiredTest": "Your session ended (HTTP {s}). Sign in again and retry.", "readFailed": "Could not read the settlement records (HTTP {s})", "linkConfirmed": "Link confirmed \u2014 read {s} settlement statement(s) on my account.", "totals": "Gross {gross} \u00b7 fee {fee} \u00b7 net to me {net}", "appliedRate": "Applied rate \u2014 {s}% (site default)", "accountReady": "Settlement account \u2014 {bank} {masked}{st}", "accountVerified": " \u00b7 verified", "accountPending": " \u00b7 pending", "accountNone": "Settlement account \u2014 not registered yet (payouts held)", "mcpEndpoint": "MCP endpoint \u2014 {s}", "readOnlyNote": "Read-only check. Payout confirmation, refunds and contracts never run on this key \u2014 only my approval (admin approval line) confirms them.", "pasteMCP": "Paste the same one line \u2014 MCP {s}"};
  function T(ko, en) {
    var l = lang();
    if (l === "ko") return ko;
    if (l === "en") return en;
    var row = L5[ko];
    return row ? { ja: row[0], zh: row[1], vi: row[2] }[l] || en : en;
  }
  function TX(key, vars) {
    var l = lang();
    var pack = l === "ko" ? null : TPL[l];
    var s = pack && pack[key] ? pack[key] : (TPL.en && TPL.en[key]) || key;
    if (vars) for (var k in vars) s = s.split("{" + k + "}").join(String(vars[k]));
    return s;
  }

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
          state.err = TX("sessionExpiredIssue", { s: r.status });
        } else {
          var tail = String((d && (d.message || d.error)) || "").slice(0, 90);
          state.err = TX("issueFailed", { s: r.status }) +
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
          out.lines.push(TX("sessionExpiredTest", { s: res.status }));
          return;
        }
        if (!d || d.ok !== true) {
          out.state = "err";
          out.lines.push(TX("readFailed", { s: res.status }));
          return;
        }
        out.ok = true;
        var s = d.summary || {};
        var count = Number(d.count) || 0;
        out.lines.push(TX("linkConfirmed", { s: count }));
        out.lines.push(TX("totals", { gross: won(s.gross), fee: won(s.fee), net: won(s.net) }));
        var rates = d.rates || {};
        if (rates.feeRate != null) {
          out.lines.push(TX("appliedRate", { s: Math.round(Number(rates.feeRate) * 1000) / 10 }));
        }
        var ready = d.readiness || {};
        if (ready.account && ready.account.registered) {
          out.lines.push(TX("accountReady", { bank: ready.account.bankName || "", masked: ready.account.masked || "", st: ready.account.verified ? TX("accountVerified") : TX("accountPending") }));
        } else {
          out.lines.push(TX("accountNone"));
        }
        out.lines.push(TX("mcpEndpoint", { s: MCP }));
        out.note = TX("readOnlyNote");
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
        '<span class="pk-name"><b>' + (lang() === "ko" ? "피클 <span>Pickle</span>" : "Pickle") + '</b><span>' +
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
          say(T("“인보이스 하나를 국내·해외 수취 경로로 나눠 비교해 줘”", "\"Compare one invoice on the Korean and overseas collection rails\"")) +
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
      '<p class="pk-others-note">' + TX("pasteMCP", { s: MCP }) + '</p>' +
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
