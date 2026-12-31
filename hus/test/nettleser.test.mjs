// Appen i Chromium: demo, og Supabase-utgaven mot lokal Postgres. node hus/test/nettleser.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { startPostgres, ROT } from './pg.mjs';
import { chromium, tjener, falskSupabase, vokt, MOBIL, PC } from './hjelp.mjs';

const db = startPostgres(), t = await tjener(), b = await chromium.launch(), filer = new Map(), feil = [];
after(async () => { await b.close(); t.stopp(); db.stopp(); });
db.fil(join(ROT, 'slektstre/supabase/oppsett.sql')); db.fil(join(ROT, 'hus/supabase/hus.sql'));
const uid = Object.fromEntries(['ola', 'kari', 'slektadmin'].map((n) => [n, db.nyBruker(n + '@eksempel.no')]));
db.sql(`insert into public.medlemmer (bruker_id, rolle) values ('${uid.slektadmin}', 'admin'); insert into public.hus_invitasjoner (epost, rolle) values ('ola@eksempel.no', 'eier');`);

async function nettleser(valg = PC) {
  const c = await b.newContext(valg); await c.addInitScript(() => localStorage.setItem('hus.valg2.tegne', 'paa')); const sb = await falskSupabase(c, db, filer), s = await c.newPage(); vokt(s, feil);
  return { c, sb, s };
}
async function loggInn(s, epost, sti = '') {
  await s.goto(t.url + sti); await s.fill('#inn_epost', epost); await s.click('.inn-skjema button'); await s.fill('#inn_kode', '123456'); await s.click('.inn-skjema button');
}
const lagret = (s) => s.waitForFunction(() => document.getElementById('sync').dataset.s === 'live');
const apen = (s) => s.waitForSelector('body:not(.stengt)');
const skjema = async (s, felt) => { for (const [k, v] of Object.entries(felt)) await s.fill('#f_' + k, v); await s.click('#dlg .btn.primary'); };
const data = (samling, navn) => JSON.parse(db.sql(`select coalesce((select data from public.hus_rader where samling='${samling}' and data->>'navn'='${navn}'), 'null')`));
let ola, kari;

test('eieren logger inn, legger inn et rom og slipper inn Kari', async () => {
  ola = await nettleser(); await loggInn(ola.s, 'ola@eksempel.no'); await apen(ola.s);
  await ola.s.click('#tabs a[href="#rom"]'); await ola.s.click('text=Legg inn rom'); await skjema(ola.s, { navn: 'Verksted', notat: 'tomt' }); await lagret(ola.s);
  assert.equal(data('rom', 'Verksted').notat, 'tomt');
  await ola.s.evaluate(() => { location.hash = 'innstillinger'; }); await ola.s.fill('#tilg_epost', 'kari@eksempel.no'); await ola.s.click('text=Gi tilgang');
  await ola.s.waitForSelector('.tilg:has-text("kari@eksempel.no")');
});

test('administrator av slektstreet får en vennlig melding, og ingenting om huset sendes', async () => {
  const x = await nettleser(MOBIL); await loggInn(x.s, 'slektadmin@eksempel.no');
  await x.s.waitForSelector('text=Du er ikke med her ennå');
  assert.ok(!x.sb.kall.some((k) => /hus_hent|hus_medlemmer/.test(k))); assert.ok(!(await x.s.textContent('body')).includes('Verksted'));
  await x.s.click('text=Logg ut'); await x.s.waitForSelector('#inn_epost'); await x.c.close();
});

test('ukjent e-post slippes ikke inn uten invitasjonslenke, men med', async () => {
  const x = await nettleser(MOBIL); await x.s.goto(t.url); await x.s.fill('#inn_epost', 'ny@eksempel.no'); await x.s.click('.inn-skjema button');
  await x.s.waitForSelector('text=Er du invitert, må du åpne lenken'); assert.equal(db.sql(`select count(*) from auth.users where email='ny@eksempel.no'`), '0');
  feil.length = 0; // nettleseren skriver selv 422-svaret i konsollen
  db.som(uid.ola, `select public.hus_sett_tilgang('ny@eksempel.no', 'leser')`);
  await loggInn(x.s, 'ny@eksempel.no', '?invitert'); await apen(x.s);
  await x.s.click('#mer'); await x.s.click('.mer-liste a[href="#rom"]'); await x.s.waitForSelector('text=Verksted');
  assert.equal(await x.s.locator('text=Nytt rom').count(), 0, 'leser ser ingen knapper for å endre'); await x.c.close();
});

test('to redigerer samtidig: ulike felt flettes, samme felt gir spørsmål', async () => {
  kari = await nettleser(MOBIL); await loggInn(kari.s, 'kari@eksempel.no'); await apen(kari.s); await kari.s.goto(t.url + '#rom');
  await ola.s.click('#tabs a[href="#rom"]');
  for (const x of [ola, kari]) await x.s.click('.rom-mer .btn:has-text("Rediger")');
  await skjema(ola.s, { notat: 'fra Ola' }); await lagret(ola.s);
  await skjema(kari.s, { navn: 'Verkstedet' }); await lagret(kari.s);
  assert.equal(data('rom', 'Verkstedet').notat, 'fra Ola');
  await kari.s.click('.rom-mer .btn:has-text("Rediger")'); await ola.s.evaluate(() => window.SV.lager.oppdater()); await ola.s.waitForSelector('text=Verkstedet');
  await ola.s.click('.rom-mer .btn:has-text("Rediger")');
  await skjema(ola.s, { notat: 'Ola 2' }); await lagret(ola.s);
  await skjema(kari.s, { notat: 'Kari 2' }); await kari.s.waitForSelector('#spor[open]');
  const spor = await kari.s.textContent('#spor'); assert.match(spor, /ola@eksempel\.no har lagret/); assert.match(spor, /Ola 2/); assert.match(spor, /Kari 2/);
  if (process.env.BILDER) await kari.s.screenshot({ path: process.env.BILDER + '/konflikt.png' });
  await kari.s.click('text=Behold den andre'); await kari.s.waitForSelector('text=Ola 2'); assert.equal(data('rom', 'Verkstedet').notat, 'Ola 2');
});

test('uten nett i kjelleren: endringen vises, overlever at appen lukkes, og sendes etterpå', async () => {
  kari.sb.nede = true;
  await kari.s.click('text=Nytt punkt'); await skjema(kari.s, { navn: 'Stikk i kjelleren' });
  await kari.s.waitForFunction(() => /Venter på nett/.test(document.getElementById('sync').textContent)); await kari.s.waitForSelector('text=Stikk i kjelleren');
  kari.sb.nede = false; await kari.s.reload(); await apen(kari.s); await kari.s.waitForSelector('text=Stikk i kjelleren'); await lagret(kari.s);
  assert.ok(data('punkter', 'Stikk i kjelleren')); feil.length = 0; // brutt nett står i konsollen
});

test('slette rom med punkter og angre fra meldingen', async () => {
  await kari.s.click('.rom-mer .btn:has-text("Rediger")'); await kari.s.click('#dlg .danger'); await kari.s.click('#dlg .danger');
  await kari.s.waitForSelector('text=Ingen rom ennå'); await lagret(kari.s); assert.equal(data('punkter', 'Stikk i kjelleren'), null);
  await kari.s.click('#toast button'); await kari.s.waitForSelector('text=Stikk i kjelleren'); assert.ok(data('rom', 'Verkstedet'));
  await lagret(kari.s); await kari.s.goto(t.url + '#innstillinger'); await kari.s.reload();
  /* det siste i loggen angres og angres tilbake, uten hjelp av det siden husker */
  for (const n of [1, 2]) { await kari.s.click('section:has(h2:has-text("Siste endringer")) .btn:text-is("Angre") >> nth=0'); await kari.s.waitForFunction((k) => document.body.textContent.split('angret en endring').length - 1 === k, n); }
  assert.ok(data('rom', 'Verkstedet'));
  if (process.env.BILDER) await kari.s.screenshot({ path: process.env.BILDER + '/logg.png', fullPage: true });
});

test('filer: laste opp, vise, slette raden og rydde filen', async () => {
  await ola.s.click('#tabs a[href="#dokumenter"]');
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await ola.s.setInputFiles('#dok_fil', { name: 'bilde.png', mimeType: 'image/png', buffer: png }); await ola.s.waitForSelector('#dlg[open]'); await ola.s.click('#dlg .btn.primary'); await lagret(ola.s);
  await ola.s.waitForSelector('.dok-bilde img'); assert.equal(filer.size, 1);
  await ola.s.click('.dok .btn:has-text("Rediger")'); await ola.s.click('#dlg .danger'); await ola.s.click('#dlg .danger'); await lagret(ola.s); assert.equal(filer.size, 1);
  await ola.s.evaluate(() => { location.hash = 'innstillinger'; }); await ola.s.click('text=Finn filer'); await ola.s.waitForSelector('text=1 fil er ikke i bruk'); await ola.s.click('text=Slett dem for godt'); await ola.s.click('text=Trykk igjen');
  await ola.s.waitForSelector('text=Filene er slettet'); assert.equal(filer.size, 0);
});

test('kartlegging uten nett: punkter, bilde og angring huskes, overlever at appen lukkes, og sendes etterpå', async () => {
  const x = await nettleser(MOBIL); await loggInn(x.s, 'ola@eksempel.no'); await apen(x.s);
  await x.s.evaluate(() => window.SV.write('rom', 'kl1', { navn: 'Kjellerbod', etasje: 'Kjeller / sokkel', del: 'Hoveddel', notat: '', plan: { x: 0, y: 0, b: 4, d: 4, malt: true } })); await lagret(x.s); await x.s.evaluate(() => window.SV.kartlegg('kl1')); await x.s.waitForSelector('.kl-rom-gulv');
  const trykk = async (u, v) => { const r = await x.s.evaluate(() => { const { x, y, width, height } = document.querySelector('.kl-rom-gulv').getBoundingClientRect(); return { x, y, width, height }; }); await x.s.touchscreen.tap(r.x + r.width * u, r.y + r.height * v); }, iBasen = (c) => Number(db.sql(`select count(*) from public.hus_rader where samling='${c}' and data->>'romId'='kl1'`)), n = feil.length;
  x.sb.nede = true;
  await trykk(0.02, 0.5); await x.s.click('.kl-type:has-text("Stikkontakt")'); await x.s.waitForSelector('#kl_sync:has-text("Venter på nett")');
  const [velger] = await Promise.all([x.s.waitForEvent('filechooser'), x.s.click('text=Ta bilde')]); await velger.setFiles({ name: 'b.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') }); await x.s.waitForSelector('text=Bilde (1)', { timeout: 15000 });
  await trykk(0.5, 0.5); await x.s.click('.kl-type:has-text("Lys")'); await trykk(0.98, 0.3); await x.s.click('.kl-type:has-text("Bryter")'); await x.s.click('#kl_angre'); await x.s.waitForSelector('text=Angret: Bryter'); await x.s.click('text=Rommet er ferdig');
  assert.equal(iBasen('punkter'), 0); const for0 = filer.size;
  await x.s.close(); x.sb.nede = false; x.s = await x.c.newPage(); vokt(x.s, feil); await x.s.goto(t.url); await apen(x.s); await lagret(x.s);
  assert.equal(iBasen('punkter'), 2); assert.equal(iBasen('dokumenter'), 1); assert.ok(data('rom', 'Kjellerbod').kartlagt);
  for (let i = 0; i < 40 && filer.size === for0; i++) await x.s.waitForTimeout(100); assert.equal(filer.size, for0 + 1); assert.ok(filer.has(JSON.parse(db.sql(`select data from public.hus_rader where samling='dokumenter' and data->>'romId'='kl1'`)).fil));
  assert.ok(feil.splice(n).every((f) => /ERR_INTERNET_DISCONNECTED/.test(f))); await x.c.close();
});

test('mister du tilgangen, stenges appen', async () => {
  db.som(uid.ola, `select public.hus_fjern_tilgang('kari@eksempel.no')`);
  await kari.s.evaluate(() => window.SV.lager.oppdater()); await kari.s.waitForSelector('text=Du er ikke med her ennå');
  assert.equal(await kari.s.evaluate(() => Object.keys(window.SV.S.rom).length), 0);
});

test('navn alle objekter har fra før (__proto__, constructor, toString): slike rader tas ikke inn, og slike adresser treffer ingenting', async () => {
  db.sql(`insert into public.hus_rader (samling, id, data, versjon) values ('rom', '__proto__', '{"navn":"Lurerom","etasje":"1. etasje"}', nextval('public.hus_teller')), ('saker', 'constructor', '{"tittel":"Luresak","status":"åpen"}', nextval('public.hus_teller')), ('kurser', 'toString', '{"nr":"99","navn":"Lurekurs"}', nextval('public.hus_teller'));`);
  const x = await nettleser(); await loggInn(x.s, 'ola@eksempel.no'); await apen(x.s); await lagret(x.s);
  const ren = () => x.s.evaluate(() => ({ arv: window.SV.COLLS.every((c) => Object.getPrototypeOf(window.SV.S[c]) === null), egne: Object.keys(Object.prototype).length, arvet: (() => { const l = []; for (const k in {}) l.push(k); return l; })(), rom: Object.keys(window.SV.S.rom).includes('__proto__'), sak: Object.keys(window.SV.S.saker).includes('constructor'), kurs: Object.keys(window.SV.S.kurser).includes('toString'), tekst: /Lurerom|Luresak|Lurekurs/.test(document.body.textContent) }));
  const VENTET = { arv: true, egne: 0, arvet: [], rom: false, sak: false, kurs: false, tekst: false }; assert.deepEqual(await ren(), VENTET);
  /* en adresse som peker på et slikt navn, viser lista og ingen tom sak, kurs eller rom som kunne blitt lagret */
  for (const [vei, tekst] of [['saker/__proto__', 'Saken finnes ikke lenger'], ['saker/constructor', 'Saken finnes ikke lenger'], ['kurser/runde/__proto__', 'Kursen finnes ikke lenger'], ['kurser/runde/constructor', 'Kursen finnes ikke lenger'], ['kurser/runde/toString', 'Kursen finnes ikke lenger']]) { await x.s.evaluate((v) => { location.hash = v; }, vei); await x.s.waitForSelector('text=' + tekst); }
  await x.s.evaluate(() => { location.hash = 'kartlegg/__proto__'; }); await x.s.waitForFunction(() => window.SV.ui.view === 'kartlegg'); assert.equal(await x.s.locator('#f_navn').count(), 0);
  /* og appen selv lager ingen slik rad, verken ved lagring eller når en rad kommer inn */
  assert.deepEqual(await x.s.evaluate(() => { const ut = [window.SV.write('rom', '__proto__', { navn: 'x' }), window.SV.write('rom', 'constructor', { navn: 'x' }), window.SV.write('__proto__', 'a', { navn: 'x' })]; window.SV.settRad('rom', '__proto__', { navn: 'x' }); window.SV.settRad('saker', 'hasOwnProperty', { tittel: 'x' }); window.SV.settRad('__proto__', 'a', { navn: 'x' }); return ut; }), [null, null, null]);
  await lagret(x.s); assert.deepEqual(await ren(), VENTET); assert.equal(db.sql(`select count(*) from public.hus_rader where data->>'navn' = 'x'`), '0'); await x.c.close();
});

for (const [navn, valg] of [['telefon', MOBIL], ['PC', PC]]) test('demo på ' + navn + ': alle visningene, uten kall ut og uten vannrett rulling', async () => {
  const c = await b.newContext(valg), s = await c.newPage(); vokt(s, feil); const ut = []; s.on('request', (r) => { if (!r.url().startsWith(t.url) && !/^(blob|data):/.test(r.url())) ut.push(r.url()); });
  /* 3D-modulen lages for seg selv, så her står en tom i stedet */
  await c.route('**/hus/3d/hus3d.js*', (r) => r.fulfill({ contentType: 'text/javascript', body: "export const lagHus3d = () => Object.fromEntries(['oppdater','settEtasje','settLag','settKurs','velg','stopp'].map((n) => [n, () => {}]));" }));
  await s.goto(t.url + '?demo'); await apen(s);
  for (const v of await s.evaluate(() => [...document.querySelectorAll('#tabs a')].map((a) => a.hash))) {
    await s.goto(t.url + '?demo' + v); await s.waitForTimeout(150);
    assert.ok(await s.evaluate(() => document.documentElement.scrollWidth <= innerWidth), v); assert.ok((await s.textContent('#view')).length > 100, v);
  }
  assert.deepEqual(ut.filter((u) => !u.endsWith('/slektstre/config.js')), []); await c.close();
});

test('ingen feil i konsollen', () => assert.deepEqual(feil, []));
