/* AIDODO Pay — 좌측 테마 레일(모바일·데스크톱 공통 ☰ 서랍) · 스크롤 위치 활성 메뉴. 2026-12-17
   레일은 모든 화면에서 기본 접힘이다 — ☰ 를 누를 때만 열리고,
   바깥(veil)·✕·ESC·메뉴 클릭으로 닫힌다. 외부 라이브러리 없음. */
(function () {
  "use strict";

  var body = document.body;
  var rail = document.getElementById("payRail");
  if (!rail) return;
  if (body.className.indexOf("has-rail") < 0) body.className = (body.className + " has-rail").trim();

  var toggles = Array.prototype.slice.call(document.querySelectorAll("[data-rail-open]"));
  var closers = Array.prototype.slice.call(document.querySelectorAll("[data-rail-close]"));
  var veil = document.getElementById("payRailVeil");

  function isOpen() { return body.classList.contains("rail-open"); }
  function sync() {
    toggles.forEach(function (b) { b.setAttribute("aria-expanded", isOpen() ? "true" : "false"); });
    if (veil) veil.hidden = !isOpen();
  }
  function openRail() {
    body.classList.add("rail-open");
    sync();
    var first = rail.querySelector('.rail-a[aria-current="true"]') || rail.querySelector(".rail-a");
    if (first) { try { first.focus({ preventScroll: true }); } catch (e) {} }
  }
  function closeRail() { body.classList.remove("rail-open"); sync(); }

  toggles.forEach(function (b) {
    b.addEventListener("click", function () { isOpen() ? closeRail() : openRail(); });
  });
  closers.forEach(function (b) { b.addEventListener("click", closeRail); });
  document.addEventListener("keydown", function (e) { if (e.key === "Escape" && isOpen()) closeRail(); });
  /* 서랍에서 메뉴를 누르면 닫는다 — 같은 페이지 안 앵커도 포함 */
  rail.addEventListener("click", function (e) {
    var a = e.target && e.target.closest ? e.target.closest("a") : null;
    if (a) closeRail();
  });
  /* 화면 폭이 바뀌면 열린 서랍을 닫아 둔다(레이아웃이 바뀌는 중에 남아 있지 않도록) */
  var rsz = 0;
  window.addEventListener("resize", function () {
    clearTimeout(rsz);
    rsz = setTimeout(function () { if (isOpen()) closeRail(); }, 180);
  });
  sync();

  /* ---------- 스크롤 활성 메뉴 ---------- */
  var items = Array.prototype.slice.call(rail.querySelectorAll("a[data-rail-spy]")).map(function (a) {
    var id = (a.getAttribute("href") || "").replace(/^#/, "");
    var el = id ? document.getElementById(id) : null;
    return el ? { a: a, el: el } : null;
  }).filter(Boolean);
  if (!items.length) return;

  /* 2026-12-24 — 일부 섹션이 하단 접힘(details) 안으로 이동했다. 닫힌 details 안의 항목은
     높이가 0이라 스크롤 활성 계산에서 빼고, 열리면 그때 다시 계산한다. */
  function visibleItems() {
    return items.filter(function (it) {
      return it.el.getClientRects().length > 0;
    }).sort(function (x, y) {
      return x.el.getBoundingClientRect().top - y.el.getBoundingClientRect().top;
    });
  }

  var ticking = false;
  var lastActive = null;
  function paint() {
    ticking = false;
    var list = visibleItems();
    if (!list.length) {
      items.forEach(function (it) { it.a.removeAttribute("aria-current"); });
      return;
    }
    var y = window.scrollY + 120, cur = null;
    list.forEach(function (it) {
      if (it.el.getBoundingClientRect().top + window.scrollY <= y) cur = it;
    });
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) cur = list[list.length - 1];
    items.forEach(function (it) {
      if (it === cur) it.a.setAttribute("aria-current", "true");
      else it.a.removeAttribute("aria-current");
    });
    if (cur && cur !== lastActive && window.getComputedStyle(rail).visibility !== "hidden") {
      try { cur.a.scrollIntoView({ block: "nearest" }); } catch (e) {}
    }
    lastActive = cur;
  }
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(paint); } }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  document.querySelectorAll("details").forEach(function (d) {
    d.addEventListener("toggle", onScroll);
  });
  paint();
  window.addEventListener("load", paint);
  /* 언어를 바꾸면 글자 길이가 달라져 섹션 위치가 조금 움직인다 */
  var langSel = document.querySelector("[data-lang-select]");
  if (langSel) langSel.addEventListener("change", function () { setTimeout(paint, 140); });
  new MutationObserver(function () { setTimeout(paint, 140); })
    .observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
})();
