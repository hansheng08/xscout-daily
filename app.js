/* XScout 夜航星圖 — 原生 JS（無框架）
   1) 捲動進場（IntersectionObserver，data-rv="rise|fade|write|grow"）
   2) 統計數字計數（data-count）
   3) 今日 3 大必看：每 7 秒自動切換，使用者點過任一按鈕即停止
   4) 17 個觀察帳號：0fr → 1fr 展開（一次展開一個，與方向 9 相同）
   5) 錨點平滑捲動＋把焦點移到目標（鍵盤使用者）
   prefers-reduced-motion: reduce 時：不做進場、不計數、不自動輪播、不平滑捲動。 */
(function () {
  'use strict';
  var mq = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
  var reduced = function () { return !!(mq && mq.matches); };
  document.documentElement.classList.add('js');

  /* ---------- 1 + 2：捲動進場與計數 ---------- */
  var io = null;
  function countUp(el) {
    var end = parseInt(el.getAttribute('data-count'), 10);
    if (isNaN(end)) return;
    var t0 = performance.now();
    (function step(now) {
      var p = Math.min(1, (now - t0) / 1100);
      el.textContent = String(Math.round(end * (1 - Math.pow(1 - p, 3))));
      if (p !== 1) requestAnimationFrame(step);
    })(t0);
  }
  function revealAll() {
    document.querySelectorAll('.rv-wait').forEach(function (el) { el.classList.remove('rv-wait'); });
    document.querySelectorAll('[data-count]').forEach(function (el) { el.textContent = el.getAttribute('data-count'); });
  }
  function startReveal() {
    if (reduced() || io || !('IntersectionObserver' in window)) { revealAll(); return; }
    var targets = document.querySelectorAll('[data-rv],[data-count]');
    targets.forEach(function (el) { if (el.hasAttribute('data-rv')) el.classList.add('rv-wait'); });
    io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (!e.isIntersecting) return;
        var el = e.target;
        var c = el.getAttribute('data-rv');
        el.classList.remove('rv-wait');
        if (c) el.classList.add(c);
        if (el.hasAttribute('data-count')) countUp(el);
        io.unobserve(el);
      });
    }, { threshold: 0 });
    targets.forEach(function (el) { io.observe(el); });
  }
  function stopReveal() {
    if (io) { io.disconnect(); io = null; }
    revealAll();
  }

  /* ---------- 3：今日 3 大必看 ---------- */
  var carouselTimer = null;
  function initCarousel() {
    var root = document.querySelector('[data-carousel]');
    if (!root) return;
    var items = Array.prototype.map.call(root.querySelectorAll('[data-pick-item]'), function (n) {
      return { n: n.getAttribute('data-n'), title: n.getAttribute('data-title'), dek: n.getAttribute('data-dek'), by: n.getAttribute('data-by'), href: n.getAttribute('data-href') };
    });
    if (!items.length) return;
    var body = root.querySelector('.pick-body');
    var btns = Array.prototype.slice.call(root.querySelectorAll('.pick-ctrl button'));
    var idx = 0, touched = false;
    function show(i, animate) {
      idx = (i + items.length) % items.length;
      var it = items[idx];
      body.querySelector('[data-f="n"]').textContent = it.n;
      body.querySelector('[data-f="title"]').textContent = it.title;
      body.querySelector('[data-f="dek"]').textContent = it.dek;
      body.querySelector('[data-f="by"]').textContent = it.by;
      body.querySelector('[data-f="link"]').setAttribute('href', it.href);
      btns.forEach(function (b, k) { b.setAttribute('aria-pressed', k === idx ? 'true' : 'false'); });
      if (animate && !reduced()) { body.classList.remove('swap'); void body.offsetWidth; body.classList.add('swap'); }
    }
    function stopAuto() { if (carouselTimer) { clearInterval(carouselTimer); carouselTimer = null; } }
    function startAuto() {
      stopAuto();
      if (touched || reduced()) return;
      carouselTimer = setInterval(function () { if (!touched) show(idx + 1, true); }, 7000);
    }
    btns.forEach(function (b, k) {
      b.addEventListener('click', function () { touched = true; stopAuto(); show(k, true); });
    });
    show(0, false);
    startAuto();
    root._stopAuto = stopAuto; root._startAuto = startAuto;
  }

  /* ---------- 4：帳號展開 ---------- */
  function initAccordion() {
    var btns = Array.prototype.slice.call(document.querySelectorAll('.acct-btn'));
    btns.forEach(function (b) {
      b.addEventListener('click', function () {
        var open = b.getAttribute('aria-expanded') === 'true';
        btns.forEach(function (o) {
          o.setAttribute('aria-expanded', 'false');
          var s = o.querySelector('.sign'); if (s) s.textContent = '+';
        });
        if (!open) {
          b.setAttribute('aria-expanded', 'true');
          var s2 = b.querySelector('.sign'); if (s2) s2.textContent = '−';
        }
      });
    });
  }

  /* ---------- 5：錨點跳轉 ---------- */
  function initAnchors() {
    document.addEventListener('click', function (ev) {
      var a = ev.target.closest ? ev.target.closest('a[href^="#"]') : null;
      if (!a) return;
      var id = a.getAttribute('href').slice(1);
      if (!id) return;
      var t = document.getElementById(id);
      if (!t) return;
      ev.preventDefault();
      t.scrollIntoView({ behavior: reduced() ? 'auto' : 'smooth', block: 'start' });
      if (!t.hasAttribute('tabindex')) t.setAttribute('tabindex', '-1');
      t.focus({ preventScroll: true });
      if (history.replaceState) history.replaceState(null, '', '#' + id);
    });
  }

  function boot() {
    startReveal();
    initCarousel();
    initAccordion();
    initAnchors();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

  if (mq && mq.addEventListener) {
    mq.addEventListener('change', function () {
      var c = document.querySelector('[data-carousel]');
      if (reduced()) { stopReveal(); if (c && c._stopAuto) c._stopAuto(); }
      else { if (c && c._startAuto) c._startAuto(); }
    });
  }
  /* ---------- 6：PWA Service Worker ---------- */
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(function () { /* 註冊失敗不影響閱讀 */ });
    });
  }
})();
