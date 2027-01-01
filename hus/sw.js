// Lar appen åpnes uten nett. Gjelder bare /hus/. Nett først, så ingen blir sittende med en gammel utgave.
// Bare appens egne filer ligger i mellomlageret. Alt annet, også alt til og fra databasen, går rett forbi.
const LAGER = 'hus-skall-3', EGNE = 'hus-skall-';
const SIDEN = './';
/* Nye filer i appen må inn her. hus/test/uten-nett.test.mjs sier fra når noe mangler. */
const FILER = [SIDEN, 'stil.css', 'manifest.webmanifest', 'ikon/ikon.svg', 'ikon/ikon-180.png', 'ikon/ikon-192.png', 'ikon/ikon-512.png',
  ...['kjerne', 'geometri', 'sol', 'nett', 'angre', 'symboler', 'kart', 'plan', 'dokumenter', 'hjem', 'valg', 'punkter', 'varmekart', 'vegg', 'foring', 'nettkart', 'nettest', 'malerunde', 'samlet', 'oppstart', 'api', 'api-demo', 'api-supabase', 'demo-data', 'lager', 'flett', 'kopi', 'filer', 'endringer', 'innstillinger', 'innlogging', 'import', 'tre-d', 'kartlegg', 'ute', 'malestokk', 'smart', 'smartside', 'hjembilde', 'mobler', 'utskrift', 'handverker', 'husbok', 'lapper', 'qr', 'hvor', 'aarshjul', 'bilder', 'runde', 'enheter', 'kurssak', 'sak', 'prosjekt', 'vann', 'gjore'].map((n) => `js/${n}.js`),
  ...['hus3d', 'bygg', 'flater', 'gange', 'merker', 'mobler', 'modell', 'sol3d', 'stil', 'styring', 'ute', 'utseende', 'vendor/three', 'husbilde', 'rundtur', 'dogn', 'snitt', 'ledning', 'bildefil', 'solkart', 'stikk', 'bakvegg', 'varmegulv', 'tall'].map((n) => `3d/${n}.js`),
  '../slektstre/config.js', '../slektstre/vendor/supabase.js'].map((f) => new URL(f, self.registration.scope).href);
/* Den nye toppen er et forslag (?topp= i adressen). Den lagres først når den er hentet, så ingen andre laster den ned. */
const TOPP = ['topp.js', 'topp.css', 'skrift/google-sans-flex.woff2', 'skrift/tittel.woff2'].map((f) => new URL('../forside/' + f, self.registration.scope).href);
/* HENTEFRIST: henger én fil, gis hele hentingen opp og prøves på nytt neste gang. Uten den ventet oppdateringen for alltid. */
const HENTEFRIST = 60000, FRIST = 5000, HVERT = 10 * 60 * 1000;

/* no-store: ellers husker siden filene selv i ti minutter (GitHub Pages sier max-age=600) og spør ikke hit ved oppdatering */
const uhusket = async (s) => new Response(await s.blob(), { status: s.status, statusText: s.statusText, headers: { 'content-type': s.headers.get('content-type') || '', 'cache-control': 'no-store' } });
/* Hele utgaven hentes og byttes samlet, så gamle og nye filer ikke blandes. no-cache spør alltid serveren om filen er ny. */
let sist = 0, henter = null;
function hentAlt() {
  if (!henter) henter = (async () => {
    /* hver fil leses ferdig med en gang, ellers holder den på forbindelsen de neste trenger */
    const svar = await Promise.all(FILER.map(async (f) => {
      const s = await fetch(f, { cache: 'no-cache', signal: AbortSignal.timeout(HENTEFRIST) }); if (!s.ok) throw new Error('Appen ble ikke hentet i sin helhet');
      return uhusket(s);
    })), c = await caches.open(LAGER);
    await Promise.all(FILER.map((f, i) => c.put(f, svar[i])));
    sist = Date.now();
  })().finally(() => { henter = null; });
  return henter;
}
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(hentAlt()); });
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const n of await caches.keys()) if (n.startsWith(EGNE) && n !== LAGER) await caches.delete(n);
  await self.clients.claim();
})()));

const fraLager = async (f) => (await caches.open(LAGER)).match(f);
/* Kom siden eller en av filene fra mellomlageret, tas resten derfra også. Ellers venter hvert ledd av filer FRIST for seg når nettet dør. */
const utenNett = new Set();
async function nettForst(req, f, side) {
  const lagret = await fraLager(f), av = new AbortController(), t = lagret && setTimeout(() => av.abort(), FRIST);
  try {
    const s = await fetch(req, { cache: 'no-cache', signal: av.signal });
    if (s.status < 500 || !lagret) return s.ok && !s.redirected ? await uhusket(s) : s;
  } catch (e) { if (!lagret) throw e; } finally { clearTimeout(t); }
  if (side) utenNett.add(side);
  return lagret;
}
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url); if (u.origin !== location.origin) return;
  u.search = ''; u.hash = '';
  if (req.mode === 'navigate') {
    const f = u.href.replace(/index\.html$/, ''); if (f !== FILER[0]) return;
    const svar = nettForst(req, f, e.resultingClientId);
    e.respondWith(svar);
    e.waitUntil(svar.then(() => { if (!utenNett.has(e.resultingClientId) && Date.now() - sist > HVERT) return hentAlt(); }).catch(() => {}));
    return;
  }
  if (TOPP.includes(u.href)) {
    e.respondWith((async () => {
      if (utenNett.has(e.clientId)) { const l = await fraLager(u.href); if (l) return l; }
      const s = await nettForst(req, u.href, e.clientId); if (s.ok) { const k = s.clone(); e.waitUntil(caches.open(LAGER).then((c) => c.put(u.href, k)).catch(() => {})); }
      return s;
    })()); return;
  }
  if (!FILER.includes(u.href)) return;
  e.respondWith(utenNett.has(e.clientId) ? fraLager(u.href).then((s) => s || fetch(req)) : nettForst(req, u.href, e.clientId));
});
