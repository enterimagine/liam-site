// liamnassereddine.com publication check (no dependencies). Copied into the publication repo as .github/verify-release.mjs.
//   node .github/verify-release.mjs               -> public/ and api/ must equal release-manifest.json exactly (paths, sizes, SHA-256)
//   node .github/verify-release.mjs --live <url>  -> every page/file served by <url> matches byte-for-byte, security headers
//                                                    present, the owner-protected contact block is live, config file not served
import { readFile, readdir, lstat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, relative, sep } from 'node:path';
const sha256 = (b) => createHash('sha256').update(b).digest('hex');
const fail = (m) => { console.error('FAIL: ' + m); process.exitCode = 1; };
const manifestBytes = await readFile('release-manifest.json');
const recorded = (await readFile('release-manifest.sha256', 'utf8')).trim().split(/\s+/)[0];
if (sha256(manifestBytes) !== recorded) throw new Error('release-manifest.json does not match release-manifest.sha256');
const manifest = JSON.parse(manifestBytes);
if (manifest.kind !== 'liam-public-release' || manifest.schemaVersion !== 2 || !manifest.productionEligible) throw new Error('Unexpected manifest');
const expected = new Map(manifest.files.map((f) => [f.path, f]));
console.log(`Release ${manifest.payloadId.slice(0, 12)} from source ${manifest.sourceCommit.slice(0, 12)}: ${expected.size} files`);
const live = process.argv.indexOf('--live');
if (live === -1) {
  const found = new Set();
  async function walk(dir) {
    for (const e of await readdir(dir, { withFileTypes: true })) {
      const full = join(dir, e.name); const name = relative('.', full).split(sep).join('/');
      if ((await lstat(full)).isSymbolicLink()) { fail('symbolic link: ' + name); continue; }
      if (e.isDirectory()) { await walk(full); continue; }
      found.add(name); const want = expected.get(name);
      if (!want) { fail('file not in manifest: ' + name); continue; }
      const b = await readFile(full);
      if (b.length !== want.size || sha256(b) !== want.sha256) fail('content mismatch: ' + name);
    }
  }
  await walk('public');
  await walk('api');
  for (const n of expected.keys()) if (!found.has(n)) fail('missing file: ' + n);
  if (!process.exitCode) console.log('OK: public/ and api/ match the manifest exactly.');
} else {
  const base = (process.argv[live + 1] || '').replace(/\/+$/, '');
  if (!/^https:\/\/[a-z0-9.-]+$/i.test(base)) throw new Error('A https site URL is required.');
  const get = async (path) => { for (let i = 1; ; i++) { try { return await fetch(base + path, { redirect: 'follow', cache: 'no-store' }); } catch (e) { if (i >= 3) throw e; await new Promise((r) => setTimeout(r, 2000 * i)); } } };
  let checked = 0;
  for (const [path, want] of expected) {
    if (!path.startsWith('public/')) continue;
    const name = path.slice(7);
    if (name === 'staticwebapp.config.json' || name.startsWith('beheer/') || name === 'assets/beheer.js') continue;
    const res = await get('/' + name.replace(/(^|\/)index\.html$/, '$1').replace(/^404\.html$/, '404.html'));
    if (name === '404.html') { await res.arrayBuffer(); continue; }
    if (res.status !== 200) { fail(`${name}: HTTP ${res.status}`); continue; }
    const b = Buffer.from(await res.arrayBuffer());
    if (sha256(b) !== want.sha256) fail('live content differs: ' + name);
    checked++;
  }
  const home = await get('/');
  for (const h of ['content-security-policy', 'x-content-type-options', 'referrer-policy', 'strict-transport-security'])
    if (!home.headers.get(h)) fail('missing header: ' + h);
  const contact = await (await get('/contact/')).text();
  for (const must of ['Domselaer Artist Management', 'Nieuwe Kerkstraat 122', '1018 VM Amsterdam', 'Marco van de Klundert', 'marco@domselaer.nl', '+316 2150 3480', 'Sem ten Cate', 'sem@domselaer.nl', '+31 6 1625 7021'])
    if (!contact.includes(must)) fail('contact block missing on live site: ' + must);
  const cfg = await get('/staticwebapp.config.json'); if (cfg.status !== 404) fail('config file is served');
  const owner = await fetch(base + '/api/beheer/stats', { redirect: 'manual' }); if (owner.status === 200) fail('owner statistics are public');
  const hit = await fetch(base + '/api/hit', { method: 'POST', body: '{}' }); if (hit.status !== 204) fail('statistics endpoint: HTTP ' + hit.status);
  const nf = await get('/does-not-exist-' + Date.now()); if (nf.status !== 404) fail('unknown path did not return 404');
  if (!process.exitCode) console.log(`OK: ${checked} live files match the release; headers and contact block present.`);
}
