/* Homey-nøkkelen hører til den som limte den inn: den brukes bare mens den personen er logget inn, og slettes ved «Logg ut».
   Mot lokal Postgres, en etterlikning av Supabase og et oppdiktet Homey. Kjøres med: node --test hus/test/homeynokkel.test.mjs */
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { startPostgres, ROT } from './pg.mjs';
import { chromium, tjener, falskSupabase, vokt, MOBIL } from './hjelp.mjs';

const db = startPostgres(), t = await tjener(), b = await chromium.launch(), feil = [];
after(async () => { await b.close(); t.stopp(); db.stopp(); });
db.fil(join(ROT, 'slektstre/supabase/oppsett.sql')); db.fil(join(ROT, 'hus/supabase/hus.sql'));
const uid = Object.fromEntries(['ola', 'kari', 'lea'].map((n) => [n, db.nyBruker(n + '@eksempel.no')]));
db.sql(`insert into public.hus_invitasjoner (epost, rolle) values ('ola@eksempel.no', 'eier'), ('kari@eksempel.no', 'medlem'), ('lea@eksempel.no', 'leser');`);

const NOKKEL = 'hemmelig-nokkel-123', HUB = 'https://192-168-1-20.homey.homeylocal.com';
const d = (id, name, klasse, evner) => [id, { id, name, zone: 'z0', class: klasse, capabilitiesObj: Object.fromEntries(Object.entries(evner).map(([k, value]) => [k, { value }])) }];
const ENHETER = Object.fromEntries([d('u-1', 'Taklys kontoret', 'light', { onoff: true, dim: 0.5 }), d('u-2', 'Panelovn', 'heater', { onoff: true, target_temperature: 20 }), d('u-3', 'Ytterdør', 'lock', { locked: true })]);
/* Det som kan ligge i nettleseren fra før: nøkkelen, og enhetene slik de var sist. Uten «bruker» er det slik det ble lagret før nøkkelen ble knyttet til noen. */
const nokkel = (bruker) => JSON.stringify({ adresse: HUB, nokkel: NOKKEL, paa: true, ...(bruker ? { bruker } : {}) });
const sist = (bruker) => JSON.stringify({ tid: Date.now(), enheter: [{ id: 'u-1', navn: 'Taklys kontoret', type: 'dimmer', sone: 'Hjem', rom: '', punkt: '', etasje: '', evner: { onoff: true, dim: 0.5 }, sist: '' }], ...(bruker ? { bruker } : {}) });

/* En nettleser med etterlikningen av Supabase og et oppdiktet Homey. fro: det som ligger i nettleseren fra før. sendt: alt som går til Homey, og fra hvilken side. */
async function nettleser(fro = {}) {
  const c = await b.newContext(MOBIL), sendt = [], cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  await falskSupabase(c, db);
  await c.route(HUB + '/**', (r) => {
    const q = r.request(), fra = new URL(q.frame().url()); sendt.push(`${q.method()} ${new URL(q.url()).pathname} ${q.headers().authorization || ''} fra ${fra.pathname}${fra.search};`);
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: cors });
    return q.method() === 'PUT' ? r.fulfill({ headers: cors, json: null }) : r.fulfill({ headers: cors, json: q.url().endsWith('/zone') ? { z0: { name: 'Hjem' } } : ENHETER });
  });
  await c.addInitScript((f) => { if (localStorage.getItem('prove-fro')) return; localStorage.setItem('prove-fro', '1'); for (const [k, v] of Object.entries(f)) localStorage.setItem(k, v); }, fro);
  const side = async (sti) => { const s = await c.newPage(); s.setDefaultTimeout(8000); vokt(s, feil); if (sti != null) await s.goto(t.url + sti); return s; };
  return { c, sendt, side };
}
async function loggInn(s, epost, sti = '') {
  await s.goto(t.url + sti); await s.fill('#inn_epost', epost); await s.click('.inn-skjema button'); await s.fill('#inn_kode', '123456'); await s.click('.inn-skjema button'); await s.waitForSelector('body:not(.stengt)');
}
const lager = (s, k) => s.evaluate((k) => JSON.parse(localStorage.getItem(k)), k), ro = (ms = 700) => new Promise((r) => setTimeout(r, ms));
const til = async (s, vei, sel) => { await s.evaluate((v) => { location.hash = v; }, vei); await s.waitForSelector(sel); };
const vent = async (fn, hva) => { for (let i = 0; i < 80; i++) { if (fn()) return; await ro(50); } assert.fail('ventet forgjeves på ' + hva); };
let ola;

test('eieren kobler til Homey i Innstillinger: feil adresse stoppes, nøkkelen knyttes til eieren og går bare til Homey', async () => {
  const x = await nettleser(), s = await x.side(null), ut = []; s.on('request', (r) => ut.push(r.url() + ' ' + (r.postData() || ''))); ola = { ...x, s };
  await loggInn(s, 'ola@eksempel.no', '#innstillinger');
  await s.fill('#hk_adresse', 'https://ond.eksempel'); await s.fill('#hk_nokkel', NOKKEL); await s.click('button:text-is("Test forbindelsen")'); await s.waitForSelector('#homey >> text=Adressen må være');
  assert.ok(!ut.some((u) => u.includes('ond'))); assert.equal(await s.locator('text=Bruk Homey på denne enheten').count(), 0); assert.deepEqual(x.sendt, []);
  await s.fill('#hk_adresse', '192.168.1.20'); await s.click('button:text-is("Test forbindelsen")'); await s.waitForSelector('#homey >> text=Fant Homey og 3 enheter.'); await s.click('text=Bruk Homey på denne enheten'); await s.waitForSelector('#homey >> text=Koblet til');
  const k = await lager(s, 'hus-homey'); assert.deepEqual([k.bruker, k.adresse, k.paa], [uid.ola, HUB, true]);
  await til(s, 'smart', '[data-enhet="u-1"]'); await s.click('#sm_u-1_onoff'); await vent(() => x.sendt.some((l) => l.startsWith('PUT /api/manager/devices/device/u-1/capability/onoff Bearer ' + NOKKEL)), 'at bryteren når Homey');
  /* nøkkelen er verken i husdataene, i databasen eller i noe som går til serveren */
  assert.ok(!(await s.evaluate(() => JSON.stringify(window.SV.S))).includes(NOKKEL)); assert.ok(!ut.some((u) => !u.startsWith(HUB) && u.includes(NOKKEL)));
  assert.equal(db.sql(`select (select count(*) from public.hus_rader r where r.data::text like '%${NOKKEL}%') + (select count(*) from public.hus_endringer e where to_jsonb(e)::text like '%${NOKKEL}%')`), '0');
  /* en annen fane med eksempelhuset bruker den ikke, selv om eieren er logget inn ved siden av, og skjemaet for nøkkelen finnes ikke der */
  const demo = await x.side('?demo#smart'); await demo.waitForSelector('[data-enhet^="eks-"]'); await ro(); assert.equal(await demo.locator('[data-enhet="u-1"]').count(), 0); assert.ok(!x.sendt.some((l) => l.includes('fra /hus/?demo;')));
  await til(demo, 'innstillinger', '#homey'); assert.equal(await demo.locator('#hk_adresse, #hk_nokkel').count(), 0); assert.match(await demo.textContent('#homey'), /logget inn i ditt eget hus/); await demo.close();
});

test('uten innlogging brukes nøkkelen aldri: ikke i eksempelhuset og ikke på forslagssidene, og det som ble hentet sist, vises ikke', async () => {
  for (const [hva, bruker] of [['knyttet til eieren', uid.ola], ['fra før den ble knyttet til noen', null]]) {
    const x = await nettleser({ 'hus-homey': nokkel(bruker), 'hus-homey-sist': sist(bruker) }), s = await x.side('?demo#smart');
    await s.waitForSelector('[data-enhet^="eks-"]'); assert.equal(await s.locator('[data-enhet="u-1"]').count(), 0, hva); await s.locator('.sm-romliste .vippe:not([disabled])').first().click(); await ro();
    for (const [sti, klar] of [['forslag/4/#l=hjemme', '#tittel:not(:empty)'], ['forslag/3/', '#tittel:not(:empty)'], ['', '#inn_epost']]) { const p = await x.side(sti); await p.waitForSelector(klar); await ro(900); await p.close(); }
    assert.deepEqual(x.sendt, [], hva); assert.equal((await lager(s, 'hus-homey')).bruker, bruker || undefined, 'nøkkelen får ingen ny eier'); await x.c.close();
  }
});

test('en annen som logger inn i samme nettleser, får ikke bruke nøkkelen til eieren', async () => {
  const x = await nettleser({ 'hus-homey': nokkel(uid.ola), 'hus-homey-sist': sist(uid.ola) }), s = await x.side(null); await loggInn(s, 'kari@eksempel.no', '#smart');
  await s.waitForSelector('.sm-merke >> text=Eksempel'); await ro(); assert.equal(await s.locator('[data-enhet="u-1"]').count(), 0); assert.deepEqual(x.sendt, []); assert.equal((await lager(s, 'hus-homey')).bruker, uid.ola);
  await til(s, 'innstillinger', '#hk_adresse'); await x.c.close();
});

test('en nøkkel fra før den ble knyttet til noen, går til den første som logger inn og kan endre, ikke til en som bare kan lese', async () => {
  let x = await nettleser({ 'hus-homey': nokkel(null) }), s = await x.side(null); await loggInn(s, 'lea@eksempel.no', '#smart'); await s.waitForSelector('.sm-merke >> text=Eksempel'); await ro();
  assert.deepEqual(x.sendt, []); assert.equal((await lager(s, 'hus-homey')).bruker, undefined); await x.c.close();
  x = await nettleser({ 'hus-homey': nokkel(null) }); s = await x.side(null); await loggInn(s, 'kari@eksempel.no', '#smart'); await s.waitForSelector('[data-enhet="u-1"]');
  assert.equal((await lager(s, 'hus-homey')).bruker, uid.kari); await x.c.close();
});

test('en som bare kan lese, ser enhetene med sin egen nøkkel, men kan ikke styre noe', async () => {
  const x = await nettleser({ 'hus-homey': nokkel(uid.lea) }), s = await x.side(null); await loggInn(s, 'lea@eksempel.no', '#smart'); await s.waitForSelector('[data-enhet="u-1"]');
  for (const sel of ['#sm_u-1_onoff', '#sm_u-2_opp', '#sm_u-2_ned', '#sm_u-3_locked', '[data-enhet="u-1"] input[type=range]']) assert.equal(await s.locator(sel).isDisabled(), true, sel);
  assert.equal(await s.locator('text=Slå av alt lys').count(), 0);
  /* går noen utenom knappene, sier modulen selv nei, og ingenting sendes */
  const svar = await s.evaluate(async () => { const m = await import(new URL('js/smart.js', location.href).href); try { await m.sett('u-1', 'onoff', false); return 'gikk'; } catch (e) { return e.message; } });
  assert.equal(svar, 'Du kan bare se her.'); assert.ok(x.sendt.length > 0 && !x.sendt.some((l) => l.startsWith('PUT'))); await x.c.close();
});

test('«Logg ut» glemmer nøkkelen og adressen fra utskriften, og etterpå virker den verken i eksempelhuset eller for den neste som logger inn', async () => {
  const { s, sendt, side, c } = ola; await s.evaluate(() => localStorage.setItem('hus.utskrift', JSON.stringify({ ark: 'A4', mobler: true, mal: true, ute: null, adresse: 'Eksempelveien 1' }))); await s.reload(); await s.waitForSelector('body:not(.stengt)');
  assert.equal((await lager(s, 'hus-homey')).nokkel, NOKKEL); await s.evaluate(() => { window.confirm = () => true; }); await til(s, 'innstillinger', 'text=Logg ut'); await s.click('text=Logg ut'); await s.waitForSelector('#inn_epost');
  assert.deepEqual([await lager(s, 'hus-homey'), await lager(s, 'hus-homey-sist'), (await lager(s, 'hus.utskrift')).adresse], [null, null, '']);
  assert.ok(!(await s.evaluate(() => JSON.stringify({ ...localStorage }))).includes(NOKKEL)); sendt.length = 0;
  const demo = await side('?demo#smart'); await demo.waitForSelector('[data-enhet^="eks-"]'); await ro(); await demo.close();
  await loggInn(s, 'kari@eksempel.no', '#innstillinger'); await s.waitForSelector('#hk_adresse'); await ro(); assert.deepEqual(sendt, []); await c.close();
});

test('ingen feil i konsollen', () => assert.deepEqual(feil, []));
