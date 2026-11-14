// Owner dashboard for the anonymous visit totals. Loaded only on /beheer/ (owner role required).
(function () {
  'use strict';
  var NAMES = { home: 'Home', bio: 'Bio', news: 'Nieuws', agenda: 'Agenda', album: 'CD', photos: "Foto's", videos: "Video's", contact: 'Contact', privacy: 'Privacy' };
  var DEV = { phone: 'Telefoon', tablet: 'Tablet', computer: 'Computer' };
  var out = document.getElementById('stats');
  var esc = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); };
  var dur = function (s) { s = Math.round(s || 0); if (s < 60) return s + ' s'; var m = Math.floor(s / 60); if (m < 60) return m + ' min ' + (s % 60) + ' s'; return Math.floor(m / 60) + ' u ' + (m % 60) + ' min'; };
  var avg = function (b) { return b.timed ? b.seconds / b.timed : 0; };
  function table(title, bucket, names) {
    var keys = Object.keys(bucket).sort(function (a, b) { return bucket[b].views - bucket[a].views; });
    if (!keys.length) return '';
    return '<h2>' + esc(title) + '</h2><table class="stats-table"><thead><tr><th scope="col">Naam</th><th scope="col">Paginaweergaven</th><th scope="col">Bezoeken gestart</th><th scope="col">Gem. tijd</th></tr></thead><tbody>' +
      keys.map(function (k) { var b = bucket[k]; return '<tr><th scope="row">' + esc((names && names[k]) || k) + '</th><td>' + b.views + '</td><td>' + b.visits + '</td><td>' + dur(avg(b)) + '</td></tr>'; }).join('') + '</tbody></table>';
  }
  function bars(title, keys, val, label) {
    var max = Math.max.apply(null, [1].concat(keys.map(val)));
    return '<h2>' + esc(title) + '</h2><div class="stats-bars">' + keys.map(function (k) { return '<div class="stats-bar" title="' + esc(label(k) + ': ' + val(k)) + '"><span style="height:' + Math.max(2, Math.round(val(k) / max * 100)) + 'px"></span><i>' + esc(k.slice(-2)) + '</i></div>'; }).join('') + '</div>';
  }
  function load(days) {
    out.innerHTML = '<p class="note">Laden…</p>';
    Array.prototype.forEach.call(document.querySelectorAll('[data-days]'), function (b) { b.setAttribute('aria-pressed', String(+b.getAttribute('data-days') === days)); });
    fetch('/api/beheer/stats?days=' + days, { cache: 'no-store' }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok, j: j }; }); }).then(function (res) {
      if (!res.ok) { out.innerHTML = '<p class="note">' + esc(res.j.error || 'Niet beschikbaar.') + '</p>'; return; }
      var s = res.j, t = s.total, dayKeys = [];
      for (var d = new Date(s.from + 'T12:00:00Z'); d.toISOString().slice(0, 10) <= s.to; d.setUTCDate(d.getUTCDate() + 1)) dayKeys.push(d.toISOString().slice(0, 10));
      var hours = []; for (var h = 0; h < 24; h++) hours.push(String(h).padStart(2, '0'));
      out.innerHTML = '<p class="note">' + esc(s.from) + ' t/m ' + esc(s.to) + ' (Amsterdamse tijd)</p>' +
        '<div class="stats-tiles"><div><b>' + t.visits + '</b><span>bezoeken</span></div><div><b>' + t.views + '</b><span>paginaweergaven</span></div><div><b>' + (t.visits ? (t.views / t.visits).toFixed(1) : '–') + '</b><span>pagina’s per bezoek</span></div><div><b>' + dur(avg(t)) + '</b><span>gem. tijd per pagina</span></div><div><b>' + dur(t.seconds) + '</b><span>totale tijd</span></div></div>' +
        bars('Bezoeken per dag', dayKeys, function (k) { return (s.byDay[k] || {}).visits || 0; }, function (k) { return k; }) +
        bars('Paginaweergaven per uur', hours, function (k) { return (s.byHour[k] || {}).views || 0; }, function (k) { return k + ':00'; }) +
        table("Pagina's", s.byPage, NAMES) + table('Taal', s.byLang, { nl: 'Nederlands', en: 'Engels' }) + table('Apparaat', s.byDevice, DEV);
    }).catch(function () { out.innerHTML = '<p class="note">Niet beschikbaar.</p>'; });
  }
  Array.prototype.forEach.call(document.querySelectorAll('[data-days]'), function (b) { b.addEventListener('click', function () { load(+b.getAttribute('data-days')); }); });
  load(7);
})();
