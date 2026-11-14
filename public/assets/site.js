// Progressive enhancement only: every page works without this script.
(function () {
  'use strict';
  var doc = document.documentElement;
  doc.classList.add('js');

  // Always open a page at the top (unless a #section is linked); stop browsers restoring an old scroll position.
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  function toTop() { if (!location.hash) window.scrollTo({ top: 0, left: 0, behavior: 'instant' }); }
  toTop();
  window.addEventListener('pageshow', toTop);
  window.addEventListener('load', toTop);

  // Old WordPress links (nassereddine.nl/?page_id=58 etc.) -> new pages.
  var OLD = { '58': '/bio/', '56': '/nieuws/', '54': '/agenda/', '51': '/cd/', '49': '/fotos/', '47': '/video/', '44': '/contact/', '9': '/' };
  var m = /[?&]page_id=(\d+)/.exec(location.search);
  if (m && OLD[m[1]] && location.pathname === '/') { location.replace(OLD[m[1]]); return; }

  // Anonymous visit totals (same approach as enterimagine.com): no cookies, no storage, no identifiers.
  // On open: page key, screen type and whether this page starts a visit (previous page not on this site).
  // When hidden or closed: the seconds the page was visible. Nothing is sent with Do Not Track / Global Privacy Control.
  (function countVisit() {
    try {
      var nav = navigator, page = document.body && document.body.getAttribute('data-stat');
      if (!page || !nav.sendBeacon || nav.globalPrivacyControl || nav.doNotTrack === '1' || window.doNotTrack === '1') return;
      var w = Math.min(screen.width || innerWidth, screen.height || innerHeight);
      var device = w < 600 ? 'phone' : w < 1000 ? 'tablet' : 'computer';
      var send = function (o) { try { nav.sendBeacon('/api/hit', new Blob([JSON.stringify(o)], { type: 'text/plain' })); } catch (e) { /* never breaks a page */ } };
      var start = document.visibilityState === 'visible' ? Date.now() : 0;
      var flush = function () { if (!start) return; var s = Math.round((Date.now() - start) / 1000); start = 0; if (s >= 1) send({ p: page, d: device, e: 'time', s: Math.min(s, 14400) }); };
      document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); else start = Date.now(); });
      window.addEventListener('pagehide', flush);
      var entry = 1;
      try {
        var n = performance.getEntriesByType('navigation')[0];
        if (n && (n.type === 'reload' || n.type === 'back_forward')) entry = 0;
        else if (document.referrer && new URL(document.referrer).origin === location.origin) entry = 0;
      } catch (e) { /* keep entry = 1 */ }
      setTimeout(function () { send({ p: page, d: device, e: 'open', v: entry }); }, 400);
    } catch (e) { /* counting never breaks a page */ }
  })();

  function ready(fn) { if (document.readyState !== 'loading') fn(); else document.addEventListener('DOMContentLoaded', fn); }

  ready(function () {
    // Mobile menu
    var toggle = document.querySelector('.menu-toggle');
    var nav = document.getElementById('site-nav');
    if (toggle && nav) {
      toggle.hidden = false;
      toggle.addEventListener('click', function () {
        var open = nav.classList.toggle('open');
        toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
      });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && nav.classList.contains('open')) { nav.classList.remove('open'); toggle.setAttribute('aria-expanded', 'false'); toggle.focus(); }
      });
    }

    // Agenda: move concerts that have passed since the last build into "past".
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var upcoming = document.querySelector('[data-concerts=upcoming]');
    var past = document.querySelector('[data-concerts=past]');
    if (upcoming) {
      Array.prototype.slice.call(upcoming.querySelectorAll('[data-date]')).forEach(function (li) {
        var d = new Date(li.getAttribute('data-date') + 'T23:59:59');
        if (d < today) {
          if (past) { past.insertBefore(li, past.firstChild); ['.cta', '.thumb'].forEach(function (q) { var n = li.querySelector(q); if (n) n.remove(); }); }
          else li.remove();
        }
      });
      var limit = parseInt(upcoming.getAttribute('data-limit') || '0', 10);
      if (limit) Array.prototype.slice.call(upcoming.children).forEach(function (li, i) { if (i >= limit) li.remove(); });
      var empty = document.querySelector('[data-empty-note]');
      if (empty) empty.hidden = upcoming.children.length > 0;
    }

    // Agenda view toggle (tiles / list)
    var vt = document.querySelector('.view-toggle');
    if (vt && upcoming) {
      vt.hidden = false;
      vt.addEventListener('click', function (e) {
        var b = e.target.closest('[data-view]'); if (!b) return;
        var tiles = b.getAttribute('data-view') === 'tiles';
        upcoming.classList.toggle('tiles', tiles);
        Array.prototype.forEach.call(vt.querySelectorAll('[data-view]'), function (x) { x.setAttribute('aria-pressed', x === b ? 'true' : 'false'); });
      });
    }

    // Videos: load the YouTube player only after a click (privacy-friendly).
    Array.prototype.slice.call(document.querySelectorAll('[data-video]')).forEach(function (btn) {
      btn.addEventListener('click', function () {
        var id = btn.getAttribute('data-video');
        var f = document.createElement('iframe');
        f.src = 'https://www.youtube-nocookie.com/embed/' + encodeURIComponent(id) + '?autoplay=1&rel=0';
        f.title = btn.getAttribute('data-title') || 'YouTube video';
        f.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
        f.setAttribute('allowfullscreen', '');
        f.referrerPolicy = 'strict-origin-when-cross-origin';
        btn.parentNode.replaceChild(f, btn);
      });
    });
  });
})();
