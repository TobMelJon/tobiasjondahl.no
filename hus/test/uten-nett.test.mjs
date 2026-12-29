// Åpne appen uten nett: service workeren, og kopien av huset på enheten. node hus/test/uten-nett.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { startPostgres, ROT } from './pg.mjs';
import { chromium, tjener, falskSupabase, vokt, MOBIL } from './hjelp.mjs';

const db = startPostgres(), t = await tjener(), filer = new Map(), feil = [];
// Service workeren går utenom etterlikningen av Supabase, så nettleseren når bare denne maskinen
const b = await chromium.launch({ args: ['--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1', '--enable-unsafe-swiftshader'] });
after(async () => { await b.close(); t.stopp(); db.stopp(); });
db.fil(join(ROT, 'slektstre/supabase/oppsett.sql')); db.fil(join(ROT, 'hus/supabase/hus.sql'));
const nett = (f) => /ERR_INTERNET_DISCONNECTED|ERR_EMPTY_RESPONSE|ERR_FAILED|GPU stall|swiftshader/i.test(f);
let nr = 0;
async function bruker(rolle = 'eier') { const epost = `b${++nr}@eksempel.no`, id = db.nyBruker(epost); db.sql(`insert into public.hus_medlemmer (bruker_id, epost, rolle) values ('${id}', '${epost}', '${rolle}')`); return { id, epost }; }
async function inne(epost) {
  const c = await b.newContext(MOBIL), sb = await falskSupabase(c, db, filer), x = { c, sb, s: null };
  x.ny = async () => { if (x.s) await x.s.close(); x.s = await c.newPage(); vokt(x.s, feil); await x.s.goto(t.url); return x.s; };
  const s = await x.ny(); await s.fill('#inn_epost', epost); await s.click('.inn-skjema button'); await s.fill('#inn_kode', '123456'); await s.click('.inn-skjema button'); await apen(s); return x;
}
const apen = (s) => s.waitForSelector('body:not(.stengt)', { timeout: 20000 });
const lagret = (s) => s.waitForFunction(() => document.getElementById('sync').dataset.s === 'live');
const kopi = (s) => s.evaluate(() => new Promise((ok) => { const a = indexedDB.open('hus-kopi', 1); a.onupgradeneeded = () => a.result.createObjectStore('kopi'); a.onsuccess = () => { const o = a.result.transaction('kopi').objectStore('kopi'), k = o.getAllKeys(), v = o.getAll(); v.onsuccess = () => { a.result.close(); ok(k.result.map((n, i) => [n, v.result[i]])); }; }; }));
const harKopi = async (s, sjekk) => { for (let i = 0; i < 60; i++) { const k = await kopi(s); if (sjekk(k)) return k; await s.waitForTimeout(100); } assert.fail('kopien ble ikke som ventet: ' + JSON.stringify(await kopi(s)).slice(0, 400)); };
const skrivRom = (s, id, navn) => s.evaluate(([id, navn]) => { window.SV.write('rom', id, { navn, etasje: 'Kjeller / sokkel', del: 'Hoveddel', notat: '', plan: { x: 0, y: 0, b: 4, d: 4, malt: true } }); }, [id, navn]);
const iBasen = (id) => JSON.parse(db.sql(`select coalesce((select data from public.hus_rader where samling='rom' and id='${id}'), 'null')`));

/* ---------- service worker ---------- */
const swFil = readFileSync(join(ROT, 'hus/sw.js'), 'utf8');
test('service workeren har med alle filene appen laster', () => {
  const liste = new Function('self', swFil.slice(swFil.indexOf('const LAGER'), swFil.indexOf('/* HENTEFRIST')) + 'return FILER;')({ registration: { scope: 'http://x/hus/' } }).map((f) => new URL(f).pathname);
  for (const f of readdirSync(join(ROT, 'hus/js'))) assert.ok(liste.includes('/hus/js/' + f), f + ' mangler i hus/sw.js');
  for (const f of ['hus3d.js', ...readdirSync(join(ROT, 'hus/3d')).filter((x) => x.endsWith('.js') && x !== 'eksempelhus.js')]) assert.ok(liste.includes('/hus/3d/' + f), f + ' mangler i hus/sw.js');
  for (const f of liste) if (f !== '/hus/') assert.ok(readFileSync(join(ROT, f)).length, f);
});
const medSw = async () => { const c = await b.newContext({ ...MOBIL, serviceWorkers: 'allow' }), s = await c.newPage(); vokt(s, feil); await s.goto(t.url + '?demo'); await apen(s); await s.evaluate(() => navigator.serviceWorker.ready); await s.waitForFunction(() => !!navigator.serviceWorker.controller); return { c, s }; };
test('appen og 3D åpnes uten nett etter første besøk, og bare appens egne filer er lagret', async () => {
  const { c, s } = await medSw(); await s.goto(t.url + '?demo&hemmelig=1'); await apen(s);
  const l = await s.evaluate(async () => Object.fromEntries(await Promise.all((await caches.keys()).map(async (n) => [n, (await (await caches.open(n)).keys()).map((r) => r.url)])))); assert.deepEqual(Object.keys(l), ['hus-skall-3']); assert.ok(l['hus-skall-3'].every((u) => u.startsWith(t.url) || /\/slektstre\/(config|vendor\/supabase)\.js$/.test(u))); assert.ok(!l['hus-skall-3'].some((u) => u.includes('?')));
  await s.close(); t.styr.nede = true;
  try {
    const p = await c.newPage(); vokt(p, feil); await p.goto(t.url + '?demo#kartlegg/sov2'); await p.waitForSelector('.kl-rom-gulv'); await p.goto(t.url + '?demo#3d'); await p.waitForSelector('.tre-d canvas', { timeout: 20000 });
    const q = await c.newPage(); for (const vei of ['../slektstre/', '../', '3d/prov.html']) await assert.rejects(q.goto(new URL(vei, t.url).href), 'resten av nettstedet går utenom: ' + vei);
  } finally { t.styr.nede = false; }
  const r = await c.newPage(); await r.goto(new URL('../slektstre/?demo', t.url).href); assert.equal(await r.evaluate(() => !!navigator.serviceWorker.controller), false); await c.close();
});
test('en ny utgave brukes med en gang, og er den som åpnes uten nett etterpå', async () => {
  const { c, s } = await medSw(); t.styr.bytt['/hus/js/hjem.js'] = (x) => x + '\nwindow.NY_UTGAVE = 2;'; t.styr.bytt['/hus/sw.js'] = (x) => x.replace('10 * 60 * 1000', '0');
  try {
    await s.reload(); await apen(s); assert.equal(await s.evaluate(() => window.NY_UTGAVE), 2);
    let ny = false; for (let i = 0; i < 60 && !ny; i++) { ny = await s.evaluate(async () => (await (await (await caches.open('hus-skall-3')).match('js/hjem.js')).text()).includes('NY_UTGAVE')); if (!ny) await s.waitForTimeout(100); } assert.ok(ny, 'mellomlageret fikk ny utgave'); t.styr.nede = true; await s.reload(); await apen(s); assert.equal(await s.evaluate(() => window.NY_UTGAVE), 2);
  } finally { t.styr.nede = false; t.styr.bytt = {}; await c.close(); }
});
test('den nye toppen virker uten nett for den som bruker den, og hentes ikke av andre', async () => {
  const { c, s } = await medSw(), topp = () => s.evaluate(async () => (await (await caches.open('hus-skall-3')).keys()).filter((r) => r.url.includes('/forside/')).length); await s.reload(); await apen(s); assert.equal(await topp(), 0);
  try { await s.goto(t.url + '?demo&topp=ny'); await s.waitForSelector('.tn'); await s.evaluate(() => document.fonts.ready); await s.waitForFunction(async () => (await (await caches.open('hus-skall-3')).keys()).filter((r) => r.url.includes('/forside/')).length >= 3); t.styr.nede = true; await s.reload(); await apen(s); await s.waitForSelector('.tn'); assert.equal(await s.evaluate(() => getComputedStyle(document.querySelector('.tn')).height), '52px'); }
  finally { t.styr.nede = false; await c.close(); }
});
test('dør nettet etter at siden er hentet, ventes det bare én gang', async () => {
  const { c, s } = await medSw(); t.styr.bytt['/hus/index.html'] = (x) => { t.styr.treg = true; return x; };
  try { const t0 = Date.now(); s.reload({ waitUntil: 'commit' }).catch(() => {}); await s.waitForTimeout(300); await apen(s); const tid = Date.now() - t0; assert.ok(tid < 9000, `åpnet først etter ${tid} ms`); }
  finally { t.styr.treg = false; t.styr.bytt = {}; await c.close(); }
});
/* Hver fil sier hvilken utgave den er fra. Tjeneren svarer som GitHub Pages, så nettleseren husker filene i ti minutter. */
async function medUtgaver(gjor) {
  const q = await tjener({ husk: true }), skript = [...readdirSync(join(ROT, 'hus/js')).map((f) => '/hus/js/' + f), ...readdirSync(join(ROT, 'hus/3d')).filter((f) => f.endsWith('.js')).map((f) => '/hus/3d/' + f)];
  const utgave = (n, mer = {}) => { q.styr.bytt = { ...Object.fromEntries(skript.map((f) => [f, (x) => x + `\n;(globalThis.UTG ||= []).push('${n}');`])), ...mer }; };
  const c = await b.newContext({ ...MOBIL, serviceWorkers: 'allow' }), s = await c.newPage(); vokt(s, feil);
  try { await gjor({ q, c, s, utgave, sett: () => s.evaluate(() => [...new Set(window.UTG)].join()), klar3d: () => s.waitForSelector('.segment button:enabled', { timeout: 20000 }) }); } finally { await c.close(); q.stopp(); }
}
test('GitHub Pages: vanlig oppdatering gir ny utgave av alt, også 3D, aldri en blanding', () => medUtgaver(async ({ q, s, utgave, sett, klar3d }) => {
  let ganger = 0; s.on('load', () => ganger++); utgave('en'); await s.goto(q.url + '?demo'); await apen(s); await s.waitForFunction(() => !!navigator.serviceWorker.controller); await s.waitForTimeout(500); assert.equal(ganger, 1, 'lastes ikke om igjen ved første besøk'); await s.goto(q.url + '?demo#3d'); await klar3d();
  for (const n of ['to', 'tre']) { utgave(n); await s.reload(); await klar3d(); assert.equal(await sett(), n); }
}));
test('GitHub Pages: første overgang, fra en utgave uten service worker, ender med bare nye filer', () => medUtgaver(async ({ q, s, utgave, sett }) => {
  utgave('gammel', { '/hus/index.html': (x) => x.replace(/<script>(?:(?!<\/script>)[\s\S])*serviceWorker[\s\S]*?<\/script>\n/, '') }); await s.goto(q.url + '?demo'); await apen(s); assert.equal(await s.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length), 0);
  utgave('ny'); await s.goto('about:blank'); let u; await s.goto(q.url + '?demo&ny'); for (let i = 0; i < 80 && u !== 'ny'; i++) { await s.waitForTimeout(100); u = await sett().catch(() => ''); } assert.equal(u, 'ny'); await apen(s);
  await s.evaluate(() => { window.HER = 1; }); await s.waitForTimeout(1500); assert.equal(await s.evaluate(() => window.HER), 1, 'lastes bare om igjen én gang');
}));
test('svarer ikke nettet, åpnes appen likevel etter noen sekunder', async () => {
  const { c, s } = await medSw(); t.styr.treg = true; const n = Date.now(); try { await s.reload(); await apen(s); const tid = Date.now() - n; assert.ok(tid > 4000 && tid < 9000, tid + ' ms'); } finally { t.styr.treg = false; await c.close(); }
});

/* ---------- kopien av huset ---------- */
test('huset åpnes uten nett, viser hvor gammel kopien er, tar imot endringer og sender dem etterpå', async () => {
  const u = await bruker(), x = await inne(u.epost); await skrivRom(x.s, 'kj1', 'Matbod'); await lagret(x.s);
  const [[id, k]] = await harKopi(x.s, (l) => l.length === 1 && l[0][1].rader.some((r) => r.id === 'kj1')); assert.equal(id, u.id); assert.equal(k.rolle, 'eier'); assert.ok(await x.s.isHidden('#utennett'));
  x.sb.nede = true; await x.ny(); await apen(x.s); await x.s.waitForSelector('#utennett:has-text("Uten nett. Du ser huset slik det var kl.")'); const bilde = (n) => x.s.screenshot({ path: `${process.env.BILDER || '/tmp'}/un-${n}.png` }); await bilde('hjem'); await x.s.goto(t.url + '#kartlegg/kj1'); await x.s.waitForSelector('.kl-innhold >> text=Du ser huset slik det var'); await bilde('kart');
  const r = await x.s.locator('.kl-rom-gulv').boundingBox(); await x.s.touchscreen.tap(r.x + r.width / 2, r.y + r.height / 2); await x.s.click('.kl-type:has-text("Lys")'); await x.s.waitForSelector('text=Lys Lagret');
  await x.ny(); await apen(x.s); assert.equal(await x.s.evaluate(() => Object.values(window.SV.S.punkter).filter((p) => p.romId === 'kj1').length), 1, 'endringen er der også etter ny åpning uten nett');
  assert.equal(db.sql(`select count(*) from public.hus_rader where data->>'romId'='kj1'`), '0'); db.som(u.id, `select public.hus_skriv('[{"samling":"rom","id":"kj9","versjon":0,"data":{"navn":"Fra en annen"}}]'::jsonb, gen_random_uuid())`);
  x.sb.nede = false; await x.s.evaluate(() => dispatchEvent(new Event('online'))); await lagret(x.s); await x.s.waitForFunction(() => window.SV.S.rom.kj9); assert.ok(await x.s.isHidden('#utennett')); assert.equal(db.sql(`select count(*) from public.hus_rader where data->>'romId'='kj1'`), '1'); await x.c.close();
});
test('utgått innlogging uten nett: huset åpnes, og endringene går ikke tapt', async () => {
  const u = await bruker(), x = await inne(u.epost); await skrivRom(x.s, 'ut1', 'Før'); await lagret(x.s); await harKopi(x.s, (l) => l[0] && l[0][1].rader.some((r) => r.id === 'ut1'));
  await x.s.evaluate(() => { const k = Object.keys(localStorage).find((n) => /^sb-.*-auth-token$/.test(n)), o = JSON.parse(localStorage[k]); o.expires_at = 1000; localStorage[k] = JSON.stringify(o); }); x.sb.nede = true;
  await x.ny(); await apen(x.s); await skrivRom(x.s, 'ut1', 'Etter'); await x.s.waitForTimeout(500); assert.equal(iBasen('ut1').navn, 'Før'); x.sb.nede = false; await x.ny(); await apen(x.s); await lagret(x.s); assert.equal(iBasen('ut1').navn, 'Etter'); await x.c.close();
});
test('telefonen sier selv at den er frakoblet: huset åpnes uten å vente', async () => {
  const u = await bruker(), x = await inne(u.epost); await skrivRom(x.s, 'fr1', 'Rom'); await lagret(x.s); await harKopi(x.s, (l) => l.length === 1); await x.c.addInitScript(() => Object.defineProperty(navigator, 'onLine', { get: () => false })); x.sb.nede = true; const n = Date.now(); await x.ny(); await apen(x.s); assert.ok(Date.now() - n < 3000); await x.c.close();
});
test('kopien slettes ved utlogging, når tilgangen er borte, når en annen logger inn, og når innloggingen er borte', async () => {
  for (const [hva, gjor] of Object.entries({
    utlogging: async (x) => { await x.s.evaluate(() => { window.confirm = () => true; }); await x.s.goto(t.url + '#innstillinger'); await x.s.click('text=Logg ut'); await x.s.waitForSelector('#inn_epost'); },
    tilgang: async (x, u) => { db.sql(`delete from public.hus_medlemmer where bruker_id='${u.id}'`); await x.s.evaluate(() => window.SV.lager.oppdater()); await x.s.waitForSelector('text=Du er ikke med her ennå'); },
    annen: async (x) => { await x.s.evaluate(() => { for (const k of Object.keys(localStorage)) if (k.startsWith('sb-')) localStorage.removeItem(k); }); await x.ny(); await x.s.waitForSelector('#inn_epost'); }
  })) { const u = await bruker(), x = await inne(u.epost); await skrivRom(x.s, 'sl-' + hva, 'Rom'); await lagret(x.s); await harKopi(x.s, (l) => l.length === 1); await gjor(x, u); await x.s.waitForTimeout(1200); assert.deepEqual(await kopi(x.s), [], hva); await x.c.close(); }
});
test('rollen endres mens telefonen er uten nett: den nye gjelder når nettet er tilbake', async () => {
  const u = await bruker(), x = await inne(u.epost); await skrivRom(x.s, 'ro1', 'Rom'); await lagret(x.s); await harKopi(x.s, (l) => l.length === 1); x.sb.nede = true; await x.ny(); await apen(x.s); db.sql(`update public.hus_medlemmer set rolle='leser' where bruker_id='${u.id}'`); x.sb.nede = false; await x.s.evaluate(() => dispatchEvent(new Event('online'))); await x.s.waitForFunction(() => window.SV.ui.readOnly === true); await x.c.close();
});
test('uten kopi vises ikke noe hus, men hvor mye som venter', async () => {
  const u = await bruker(), x = await inne(u.epost); await lagret(x.s); await x.s.evaluate(() => new Promise((ok) => { indexedDB.deleteDatabase('hus-kopi').onsuccess = ok; })); x.sb.nede = true; await skrivRom(x.s, 'uk1', 'Rom'); await x.s.waitForTimeout(100); await x.s.close(); x.s = null; await x.ny(); await x.s.waitForSelector('text=Én endring ligger trygt her'); await x.c.close();
});
test('kø og bilde fra forrige utgave av appen sendes etter oppdateringen', async () => {
  const u = await bruker(), x = await inne(u.epost); await lagret(x.s); const bilde = crypto.randomUUID() + '.png'; await x.s.goto('about:blank');
  /* slik c0d1a46 skrev det: kø i localStorage, bilder i IndexedDB «hus-filko», ingen kopi */
  const s0 = await x.c.newPage(); await s0.goto(t.url + 'manifest.webmanifest'); await s0.evaluate(async ([id, bilde]) => {
    await new Promise((ok) => { indexedDB.deleteDatabase('hus-kopi').onsuccess = ok; });
    localStorage.setItem(`hus-ko/${id}/${crypto.randomUUID()}`, JSON.stringify([{ gruppe: crypto.randomUUID(), ops: [{ samling: 'rom', id: 'gml1', grunn: null, data: { navn: 'Fra forrige utgave', etasje: 'Loft' } }] }]));
    await new Promise((ok) => { const a = indexedDB.open('hus-filko', 1); a.onupgradeneeded = () => a.result.createObjectStore('filer'); a.onsuccess = () => { const tr = a.result.transaction('filer', 'readwrite'); tr.objectStore('filer').put({ blob: new Blob(['x'], { type: 'image/png' }), type: 'image/png' }, `${id}/${bilde}`); tr.oncomplete = () => { a.result.close(); ok(); }; }; });
  }, [u.id, bilde]); await s0.close();
  await x.ny(); await apen(x.s); await lagret(x.s); assert.equal(iBasen('gml1').navn, 'Fra forrige utgave'); for (let i = 0; i < 40 && !filer.has(bilde); i++) await x.s.waitForTimeout(100); assert.ok(filer.has(bilde)); await x.c.close();
});
test('demo lager ingen kopi', async () => { const c = await b.newContext(MOBIL), s = await c.newPage(); await s.goto(t.url + '?demo'); await apen(s); await s.waitForTimeout(1200); assert.deepEqual(await kopi(s), []); await c.close(); });
test('ingen andre feil i konsollen enn at nettet er borte', () => assert.deepEqual(feil.filter((f) => !nett(f)), []));
test('sikringsrunden: ruteren dør med sikringen, appen lukkes, og alt sendes når nettet er tilbake', async () => {
  const u = await bruker(), x = await inne(u.epost); await skrivRom(x.s, 'sr1', 'Bod'); await x.s.evaluate(() => { const w = window.SV.write; w('skap', 'srs', { navn: 'Skap' }); w('kurser', 'srk', { skapId: 'srs', nr: '7', navn: 'Bod', status: 'antatt' }); w('punkter', 'srp', { navn: 'Lys i boden', romId: 'sr1', type: 'Lys', kursId: '', bekreftet: false }); }); await lagret(x.s); await harKopi(x.s, (l) => l[0] && l[0][1].rader.some((r) => r.id === 'srp'));
  await x.s.goto(t.url + '#kurser/runde/srk'); await x.s.click('text=Jeg er klar'); x.sb.nede = true; const rom = () => x.s.waitForSelector('#rr_sr1'); await rom(); if (!await x.s.locator('#rp_srp').count()) await x.s.click('#rr_sr1'); await x.s.click('#rp_srp');
  await x.ny(); await apen(x.s); await x.s.evaluate(() => { location.hash = 'kurser/runde/srk'; }); await x.s.waitForSelector('#rp_srp[data-v=dod]'); await x.s.click('text=Ferdig med kurs 07'); await x.s.click('text=Lagre kurs 07'); await x.s.waitForSelector('text=Slå på kurs 07 igjen');
  const sql = () => JSON.parse(db.sql(`select data from public.hus_rader where samling='punkter' and id='srp'`)); assert.equal(sql().kursId, ''); x.sb.nede = false; await x.ny(); await apen(x.s); await lagret(x.s); assert.deepEqual([sql().kursId, sql().bekreftet], ['srk', true]); await x.s.evaluate(() => { location.hash = 'oversikt'; }); await x.s.waitForSelector('#runde_kort >> text=Husk å slå på kurs 07 igjen'); await x.c.close();
});
test('appen lukkes mens et bilde lastes opp: bildet og raden er på telefonen, og kommer opp neste gang', async () => {
  const u = await bruker(), x = await inne(u.epost); await lagret(x.s); let stopp = true, prov = 0; await x.c.route(/storage\/v1\/object\/(?!sign|list)/, (r) => { if (stopp && r.request().method() === 'POST') { prov++; return; } return r.fallback(); });
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'); const [v] = await Promise.all([x.s.waitForEvent('filechooser'), x.s.evaluate(() => window.SV.taBilde({ tittel: 'Bak veggen', fase: 'åpen' }))]); await v.setFiles({ name: 'a.png', mimeType: 'image/png', buffer: png });
  for (let i = 0; i < 40 && !prov; i++) await x.s.waitForTimeout(100); assert.ok(prov, 'opplastingen er i gang'); const fil = await x.s.evaluate(() => Object.values(window.SV.S.dokumenter).find((d) => d.tittel === 'Bak veggen').fil); assert.ok(!filer.has(fil));
  await x.s.goto('about:blank'); stopp = false; await x.ny(); await apen(x.s); for (let i = 0; i < 60 && !filer.has(fil); i++) await x.s.waitForTimeout(100); assert.ok(filer.has(fil), 'filen er oppe'); await lagret(x.s); assert.equal(await x.s.evaluate((f) => Object.values(window.SV.S.dokumenter).filter((d) => d.fil === f).length, fil), 1); await x.s.waitForFunction(() => !window.SV.usendt().length); await x.c.close();
});
test('serveren svarer at noe «does not exist»: bildet blir liggende på telefonen, og kommer opp når feilen er borte', async () => {
  const u = await bruker(), x = await inne(u.epost); await lagret(x.s); let feiler = true, prov = 0; await x.c.route(/storage\/v1\/object\/(?!sign|list)/, (r) => { if (feiler && r.request().method() === 'POST') { prov++; return r.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ statusCode: '404', error: 'not_found', message: 'The related resource does not exist' }) }); } return r.fallback(); });
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'); const [v] = await Promise.all([x.s.waitForEvent('filechooser'), x.s.evaluate(() => window.SV.taBilde({ tittel: 'Bak veggen', fase: 'åpen' }))]); await v.setFiles({ name: 'b.png', mimeType: 'image/png', buffer: png });
  for (let i = 0; i < 40 && !prov; i++) await x.s.waitForTimeout(100); assert.ok(prov); await x.s.waitForTimeout(400); assert.deepEqual(await x.s.evaluate(() => window.SV.usendt()), ['feil'], 'merket som ikke sendt');
  const fil = await x.s.evaluate(() => Object.values(window.SV.S.dokumenter).find((d) => d.tittel === 'Bak veggen').fil); feiler = false; await x.ny(); await apen(x.s); for (let i = 0; i < 60 && !filer.has(fil); i++) await x.s.waitForTimeout(100); assert.ok(filer.has(fil), 'filen er oppe'); await x.c.close();
});
test('et svar som ikke er fra databasen, kaster ikke endringen: påloggingsside, 404 og funksjon som mangler', async () => {
  const u = await bruker(), x = await inne(u.epost); await lagret(x.s); let nr = 0, slag = 0; const svar = [{ status: 403, contentType: 'text/html', body: '<html>Logg inn. Ingen tilgang til nettet.</html>' }, { status: 200, contentType: 'text/html', body: '<html>Velkommen</html>' }, { status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST202', message: 'Could not find the function public.hus_skriv in the schema cache' }) }, { status: 404, contentType: 'text/plain', body: 'not found' }];
  await x.c.route('**/rest/v1/rpc/hus_skriv', (r) => { if (r.request().method() === 'POST' && slag < svar.length) { nr++; return r.fulfill({ headers: { 'access-control-allow-origin': '*' }, ...svar[slag] }); } return r.fallback(); });
  await x.s.evaluate(() => window.SV.write('rom', 'fs1', { navn: 'Skrevet på fremmed nett', etasje: '1. etasje' }));
  for (; slag < svar.length; slag++) { const for_ = nr; await x.s.evaluate(() => window.SV.lager.prov()); for (let i = 0; i < 40 && nr === for_; i++) await x.s.waitForTimeout(50); await x.s.waitForTimeout(150); assert.ok(nr > for_, 'prøvde ' + slag); assert.equal(await x.s.evaluate(() => (window.SV.S.rom.fs1 || {}).navn), 'Skrevet på fremmed nett', 'svar ' + slag); assert.equal(await x.s.evaluate(() => window.SV.lager.ko.length), 1); }
  assert.equal(await x.s.textContent('#sync'), 'Ikke sendt ennå');
  for (let i = 0; i < 60 && !iBasen('fs1'); i++) { await x.s.evaluate(() => window.SV.lager.prov()); await x.s.waitForTimeout(100); } assert.equal(iBasen('fs1').navn, 'Skrevet på fremmed nett'); await x.c.close();
});
test('en fil lagt til i Dokumenter uten at den kommer opp, ligger på enheten og sendes neste gang', async () => {
  const u = await bruker(), x = await inne(u.epost); await lagret(x.s); let feiler = true; await x.c.route(/storage\/v1\/object\/(?!sign|list)/, (r) => (feiler && r.request().method() === 'POST' ? r.abort('internetdisconnected') : r.fallback())); await x.s.goto(t.url + '#dokumenter'); await x.s.waitForSelector('#dok_fil', { state: 'attached' });
  await x.s.setInputFiles('#dok_fil', { name: 'kvittering.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4 oppdiktet') }); await x.s.waitForSelector('#dlg[open]'); await x.s.click('#dlg .btn.primary'); await x.s.waitForSelector('.rad-main >> .fil-merke:text-is("Venter på nett")'); const fil = await x.s.evaluate(() => Object.values(window.SV.S.dokumenter).find((d) => d.tittel === 'kvittering').fil);
  feiler = false; await x.ny(); await apen(x.s); for (let i = 0; i < 60 && !filer.has(fil); i++) await x.s.waitForTimeout(100); assert.ok(filer.has(fil)); await x.c.close();
});
test('henger én fil mens appen lagres for bruk uten nett, gis det opp og lykkes neste gang', async () => {
  t.styr.bytt['/hus/sw.js'] = (x) => x.replace('HENTEFRIST = 60000', 'HENTEFRIST = 800'); t.styr.henger = '/hus/ikon/ikon-512.png'; const c = await b.newContext({ ...MOBIL, serviceWorkers: 'allow' }), s = await c.newPage(); vokt(s, feil);
  try { await s.goto(t.url + '?demo'); await apen(s); await s.waitForTimeout(1800); assert.equal(await s.evaluate(() => !!navigator.serviceWorker.controller), false); t.styr.henger = ''; await s.reload(); await apen(s); await s.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 8000 }); }
  finally { t.styr.henger = ''; t.styr.bytt = {}; await c.close(); }
});
