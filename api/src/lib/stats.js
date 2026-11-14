// Pure logic for the anonymous visit totals of liamnassereddine.com (testable without Azure).
// Only whitelisted values are stored: a page key, a screen type and counts per day and per hour.
// Nothing identifies a visitor: no cookies, no IP addresses, no identifiers.
export const PAGE_IDS = ['home', 'bio', 'news', 'agenda', 'album', 'photos', 'videos', 'contact', 'privacy'];
export const LANGS = ['nl', 'en'];
export const DEVICES = ['phone', 'tablet', 'computer'];
export const MAX_SECONDS = 4 * 3600;

// A page key is "<lang>:<page id>", e.g. "nl:agenda" or "en:bio".
export function validPage(p) {
  const [lang, id, extra] = String(p || '').split(':');
  return extra === undefined && LANGS.includes(lang) && PAGE_IDS.includes(id);
}

// Turns a beacon body into a clean record, or null when anything is off.
export function clean(body) {
  if (!body || typeof body !== 'object') return null;
  const p = String(body.p || ''), d = String(body.d || '');
  if (!validPage(p) || !DEVICES.includes(d)) return null;
  if (body.e === 'open') return { page: p, device: d, kind: 'open', visit: body.v === 1 };
  if (body.e === 'time') {
    const s = Math.round(Number(body.s));
    if (!Number.isFinite(s) || s < 1 || s > MAX_SECONDS) return null;
    return { page: p, device: d, kind: 'time', seconds: s };
  }
  return null;
}

const amsterdam = (now, opts) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Amsterdam', ...opts }).format(new Date(now));
// Day and hour in Amsterdam time, from the server clock (nothing comes from the visitor).
export function dayKey(now) { return amsterdam(now, { year: 'numeric', month: '2-digit', day: '2-digit' }); }
export function hourKey(now) { return 'hour|' + String(parseInt(amsterdam(now, { hour: '2-digit', hourCycle: 'h23' }), 10) % 24).padStart(2, '0'); }
export function rowKey(r) { return `page|${r.page}|${r.device}`; }

// Adds one record to an existing totals entity (or a fresh one).
export function apply(entity, r) {
  const e = { views: 0, visits: 0, timed: 0, seconds: 0 };
  for (const k of Object.keys(e)) e[k] = Number(entity?.[k]) || 0;
  if (r.kind === 'open') { e.views += 1; if (r.visit) e.visits += 1; }
  else { e.timed += 1; e.seconds += r.seconds; }
  return e;
}

// Sums table rows (PartitionKey = Amsterdam day) into the shape the dashboard shows.
export function summarize(rows, days, now) {
  const from = dayKey(now - (days - 1) * 86400000);
  const blank = () => ({ views: 0, visits: 0, seconds: 0, timed: 0 });
  const out = { days, from, to: dayKey(now), total: blank(), byPage: {}, byLang: {}, byDevice: {}, byDay: {}, byHour: {} };
  const add = (bucket, key, r) => { const b = bucket[key] || (bucket[key] = blank()); for (const k of ['views', 'visits', 'seconds', 'timed']) b[k] += Number(r[k]) || 0; };
  for (const r of rows) {
    const pk = r.PartitionKey ?? r.partitionKey, rk = String(r.RowKey ?? r.rowKey);
    if (!pk || pk < from) continue;
    if (rk.startsWith('hour|')) { add(out.byHour, rk.slice(5), r); continue; }
    const [, page, device] = rk.split('|');
    if (!validPage(page)) continue;
    const [lang, id] = page.split(':');
    for (const k of ['views', 'visits', 'seconds', 'timed']) out.total[k] += Number(r[k]) || 0;
    add(out.byPage, id, r); add(out.byLang, lang, r); add(out.byDevice, device, r); add(out.byDay, pk, r);
  }
  return out;
}
