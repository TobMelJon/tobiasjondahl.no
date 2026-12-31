/* Enheter i Homey koblet til punkter, mot eksempelet og et oppdiktet Homey. Kjøres med: node --test hus/test/enheter.test.mjs */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { startPostgres, ROT } from './pg.mjs';
import { tjener, chromium, MOBIL, vokt, falskSupabase } from './hjelp.mjs';
import { demoData } from '../js/demo-data.js';

/* Homey brukes bare av en som er logget inn. Derfor er huset i prøvene med Homey eksempelhuset lagt inn som et ekte hus, i lokal Postgres. */
let t, b, db, eier; const feil = [], NOKKEL = 'hemmelig-nokkel-123', HUB = 'https://192-168-1-20.homey.homeylocal.com';
const OPS = JSON.stringify(Object.entries(demoData()).flatMap(([samling, rader]) => Object.entries(rader).map(([id, data]) => ({ samling, id, versjon: 0, data })))).replace(/'/g, "''");
before(async () => {
  t = await tjener(); b = await chromium.launch(); db = startPostgres(); db.fil(join(ROT, 'slektstre/supabase/oppsett.sql')); db.fil(join(ROT, 'hus/supabase/hus.sql'));
  eier = db.nyBruker('ola@eksempel.no'); db.sql(`insert into public.hus_medlemmer (bruker_id, epost, rolle) values ('${eier}', 'ola@eksempel.no', 'eier');`);
});
after(async () => { await b.close(); t.stopp(); db.stopp(); assert.deepEqual(feil, []); });
const d = (id, name, zone, klasse, evner) => [id, { id, name, zone, class: klasse, capabilitiesObj: Object.fromEntries(Object.entries(evner).map(([k, value]) => [k, { value }])) }];
const ENHETER = Object.fromEntries([d('u-1', 'Taklys kontoret', 'z0', 'light', { onoff: true }), d('u-2', 'Panelovn', 'z0', 'heater', { onoff: true, target_temperature: 20 }), d('u-3', 'Føler vaskerom', 'z0', 'sensor', { measure_temperature: 19 }), d('u-4', 'Dings', 'z0', 'other', { onoff: false }), d('u-5', 'Lampe', 'z1', 'light', { onoff: false }), d('u-6', 'Leselampe stua', 'z0', 'light', { onoff: false })]);
async function homey(vei = 'smart') {
  db.sql('delete from public.hus_rader; delete from public.hus_endringer;'); db.som(eier, `select public.hus_skriv('${OPS}'::jsonb) \\g /dev/null`);
  const c = await b.newContext(MOBIL), sendt = []; await falskSupabase(c, db); await c.route(HUB + '/**', (r) => { const fra = new URL(r.request().frame().url()); sendt.push(r.request().url() + ' fra ' + fra.pathname + fra.search + ';'); const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }; return r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: cors }) : r.fulfill({ headers: cors, json: r.request().url().endsWith('/zone') ? { z0: { name: 'Hjem' }, z1: { name: 'Kontor' } } : ENHETER }); });
  /* nøkkelen ligger i nettleseren til eieren, som logger inn */
  await c.addInitScript(([n, e]) => localStorage.setItem('hus-homey', JSON.stringify({ adresse: '192.168.1.20', nokkel: n, paa: true, bruker: e })), [NOKKEL, eier]);
  const s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '#' + vei); await s.fill('#inn_epost', 'ola@eksempel.no'); await s.click('.inn-skjema button'); await s.fill('#inn_kode', '123456'); await s.click('.inn-skjema button'); await s.waitForSelector('body:not(.stengt)');
  return { c, s, sendt };
}
const rad = (s, id) => s.locator(`[data-kobling="${id}"]`), pkt = (s, id) => s.evaluate((i) => window.SV.S.punkter[i], id), alt = (s) => s.evaluate(() => JSON.stringify(window.SV.S));

test('Homey: forslag fra navnet, ett trykk kobler, enheten får rommet, og nøkkelen lagres ikke med huset', async () => {
  const { c, s } = await homey(); await rad(s, 'u-1').locator('text=Koble til Taklys, Kontor').click(); assert.equal((await pkt(s, 'p20')).homey, 'u-1');
  assert.match(await rad(s, 'u-2').innerText(), /Koble til Panelovn, Soverom lite/); assert.match(await rad(s, 'u-3').innerText(), /Sett i Vaskerom/); assert.ok(!/Koble til|Sett i/.test(await rad(s, 'u-4').innerText())); assert.match(await rad(s, 'u-6').innerText(), /Sett i Stue/, 'en leselampe er ikke taklyset');
  await rad(s, 'u-3').locator('text=Sett i Vaskerom').click(); assert.deepEqual(await s.evaluate(() => window.SV.S.rom.vaskerom.homey), ['u-3']); await s.waitForSelector('.sm-romliste .sheet:has(h2:text-is("Vaskerom")) >> text=Føler vaskerom');
  const a = await alt(s); assert.ok(a.includes('u-1') && !a.includes(NOKKEL) && !a.includes('192.168')); const l = await s.evaluate(() => Object.entries(localStorage).filter(([k]) => k !== 'hus-homey').map(([, v]) => v).join()); assert.ok(!l.includes(NOKKEL)); await c.close();
});
test('velg selv: nytt punkt, flytt til et annet, Angre, og fjern koblingen på punktet i kartet', async () => {
  const { c, s } = await homey(); await rad(s, 'u-4').locator('text=Velg sted').click(); await s.selectOption('#en_rom', 'bod'); await s.click('#dlg >> text=Nytt punkt her'); const id = await s.evaluate(() => Object.keys(window.SV.S.punkter).find((k) => window.SV.S.punkter[k].homey === 'u-4')); assert.equal((await pkt(s, id)).romId, 'bod');
  await s.click('.en-mer summary:has-text("Koblet")'); await rad(s, 'u-4').locator('text=Flytt').click(); await s.selectOption('#en_rom', 'kontor'); await s.click('#dlg .ark-rad:has-text("PC-plass")'); assert.deepEqual([(await pkt(s, id)).homey, (await pkt(s, 'p19')).homey], [undefined, 'u-4']);
  await s.click('#toast button'); assert.deepEqual([(await pkt(s, id)).homey, (await pkt(s, 'p19')).homey], ['u-4', undefined]); await rad(s, 'u-1').locator('text=Koble til Taklys').click();
  await s.evaluate(() => window.SV.visITegning('punkter', 'p20')); await s.waitForSelector('.en-punkt >> text=Taklys kontoret'); await s.locator('.en-punkt >> text=Fjern kobling').evaluate((e) => e.click()); assert.equal((await pkt(s, 'p20')).homey, undefined); await c.close();
});
test('forslagssidene: eieren som er logget inn, ser sitt eget Homey der, og eksempelhuset på samme sider bruker aldri nøkkelen', async () => {
  const { c, s, sendt } = await homey(), fra = (sti) => sendt.filter((l) => l.endsWith(' fra ' + sti + ';')).length, vent = async (fn, hva) => { for (let i = 0; i < 80; i++) { if (fn()) return; await s.waitForTimeout(50); } assert.fail('ventet forgjeves på ' + hva); };
  for (const sti of ['/hus/forslag/4/', '/hus/forslag/3/']) {
    const p = await c.newPage(); vokt(p, feil); await p.goto(t.url.replace(/\/hus\/$/, '') + sti + (sti.includes('4') ? '#l=hjemme' : '')); await p.waitForSelector('#tittel:not(:empty)'); await vent(() => fra(sti) > 0, 'Homey på ' + sti); await p.close();
    const d = await c.newPage(); vokt(d, feil); await d.goto(t.url.replace(/\/hus\/$/, '') + sti + '?demo' + (sti.includes('4') ? '#l=hjemme' : '')); await d.waitForSelector('#tittel:not(:empty)'); await d.waitForTimeout(900); assert.equal(fra(sti + '?demo'), 0, sti); await d.close();
  }
  await c.close();
});
test('eksempelet: kan prøves i eksempelhuset, men aldri skrives i et ekte hus, og en leser ser ingen knapper', async () => {
  const c = await b.newContext(MOBIL), s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '?demo#smart'); await rad(s, 'eks-lader').locator('text=Velg sted').click(); await s.selectOption('#en_rom', 'terrasse'); await s.click('#dlg >> text=Bare rommet'); await s.waitForSelector('.sm-romliste .sheet:has(h2:text-is("Terrasse")) >> text=Elbillader');
  for (const [k, v] of [['readOnly', true], ['demo', false]]) { await s.evaluate(([k, v]) => { const o = window.SV.ui[k]; window.SV.ui[k] = v; window.SV.render(); window.GML = o; }, [k, v]); await s.waitForSelector('.sm-romliste'); assert.equal(await s.locator('.en').count(), 0, k); await s.evaluate((k) => { window.SV.ui[k] = window.GML; window.SV.render(); }, k); }
  await c.close();
});
