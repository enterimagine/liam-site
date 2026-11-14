// Anonymous visit totals for liamnassereddine.com (Azure Functions v4, Static Web Apps managed API).
// POST /api/hit stores counts only. GET /api/beheer/stats is for the owner only:
// protected by the "owner" route rule in staticwebapp.config.json and checked again here.
// Storage: STATS_STORAGE (connection string); table STATS_TABLE (test and production use different tables).
import { app } from '@azure/functions';
import { createTableClient, odataString } from '../lib/table.js';
import { clean, dayKey, hourKey, rowKey, apply, summarize } from '../lib/stats.js';

const TABLE = () => (/^[A-Za-z][A-Za-z0-9]{2,62}$/.test(process.env.STATS_TABLE || '') ? process.env.STATS_TABLE : 'LiamStats');
let client;
const table = () => client || (client = createTableClient(process.env.STATS_STORAGE));
const noStore = { 'Cache-Control': 'no-store' };

async function readBody(request) {
  try { const t = await request.text(); return t && t.length < 400 ? JSON.parse(t) : null; } catch { return null; }
}

// Adds one record to a totals row. Counts are best effort: a lost count never breaks a page.
async function bump(t, pk, rk, r) {
  for (let i = 0; i < 3; i++) {
    try {
      const cur = await t.get(TABLE(), pk, rk);
      await t.upsert(TABLE(), { PartitionKey: pk, RowKey: rk, ...apply(cur, r) });
      return;
    } catch { /* retry, then give up quietly */ }
  }
}

export function isOwner(request) {
  try {
    const raw = request.headers.get('x-ms-client-principal');
    const p = JSON.parse(Buffer.from(raw || '', 'base64').toString('utf8'));
    return Array.isArray(p.userRoles) && p.userRoles.includes('owner');
  } catch { return false; }
}

app.http('hit', { route: 'hit', methods: ['POST'], authLevel: 'anonymous', handler: async (request, context) => {
  const r = clean(await readBody(request));
  if (r && process.env.STATS_STORAGE) {
    try { const t = table(), now = Date.now(), pk = dayKey(now); await bump(t, pk, rowKey(r), r); await bump(t, pk, hourKey(now), r); }
    catch (e) { context.error('stats: ' + e.message); }
  }
  return { status: 204, headers: noStore };
} });

app.http('owner-stats', { route: 'beheer/stats', methods: ['GET'], authLevel: 'anonymous', handler: async (request, context) => {
  if (!isOwner(request)) return { status: 403, headers: noStore, jsonBody: { error: 'Alleen voor de beheerder.' } };
  if (!process.env.STATS_STORAGE) return { status: 503, headers: noStore, jsonBody: { error: 'Statistiekopslag is nog niet ingesteld.' } };
  const days = Math.min(365, Math.max(1, parseInt(request.query.get('days') || '30', 10) || 30));
  const now = Date.now(), from = dayKey(now - (days - 1) * 86400000);
  try {
    const rows = await table().query(TABLE(), `PartitionKey ge ${odataString(from)}`, 20000);
    return { status: 200, headers: noStore, jsonBody: summarize(rows, days, now) };
  } catch (e) {
    context.error('stats: ' + e.message);
    return { status: 503, headers: noStore, jsonBody: { error: 'Statistieken zijn tijdelijk niet beschikbaar.' } };
  }
} });
