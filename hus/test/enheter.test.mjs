/* Enheter i Homey koblet til punkter, mot eksempelet og et oppdiktet Homey. Kjøres med: node --test hus/test/enheter.test.mjs */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { tjener, chromium, MOBIL, vokt } from './hjelp.mjs';

let t, b; const feil = [], NOKKEL = 'hemmelig-nokkel-123';
before(async () => { t = await tjener(); b = await chromium.launch(); });
after(async () => { await b.close(); t.stopp(); assert.deepEqual(feil, []); });
const d = (id, name, zone, klasse, evner) => [id, { id, name, zone, class: klasse, capabilitiesObj: Object.fromEntries(Object.entries(evner).map(([k, value]) => [k, { value }])) }];
const ENHETER = Object.fromEntries([d('u-1', 'Taklys kontoret', 'z0', 'light', { onoff: true }), d('u-2', 'Panelovn', 'z0', 'heater', { onoff: true, target_temperature: 20 }), d('u-3', 'Føler vaskerom', 'z0', 'sensor', { measure_temperature: 19 }), d('u-4', 'Dings', 'z0', 'other', { onoff: false }), d('u-5', 'Lampe', 'z1', 'light', { onoff: false }), d('u-6', 'Leselampe stua', 'z0', 'light', { onoff: false })]);
async function homey(vei = 'smart') {
  const c = await b.newContext(MOBIL), sendt = []; await c.route('https://192-168-1-20.homey.homeylocal.com/**', (r) => { sendt.push(r.request().url()); const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }; return r.request().method() === 'OPTIONS' ? r.fulfill({ status: 204, headers: cors }) : r.fulfill({ headers: cors, json: r.request().url().endsWith('/zone') ? { z0: { name: 'Hjem' }, z1: { name: 'Kontor' } } : ENHETER }); });
  await c.addInitScript((n) => localStorage.setItem('hus-homey', JSON.stringify({ adresse: '192.168.1.20', nokkel: n, paa: true })), NOKKEL);
  const s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '?demo#' + vei); return { c, s, sendt };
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
test('eksempelet: kan prøves i eksempelhuset, men aldri skrives i et ekte hus, og en leser ser ingen knapper', async () => {
  const c = await b.newContext(MOBIL), s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '?demo#smart'); await rad(s, 'eks-lader').locator('text=Velg sted').click(); await s.selectOption('#en_rom', 'terrasse'); await s.click('#dlg >> text=Bare rommet'); await s.waitForSelector('.sm-romliste .sheet:has(h2:text-is("Terrasse")) >> text=Elbillader');
  for (const [k, v] of [['readOnly', true], ['demo', false]]) { await s.evaluate(([k, v]) => { const o = window.SV.ui[k]; window.SV.ui[k] = v; window.SV.render(); window.GML = o; }, [k, v]); await s.waitForSelector('.sm-romliste'); assert.equal(await s.locator('.en').count(), 0, k); await s.evaluate((k) => { window.SV.ui[k] = window.GML; window.SV.render(); }, k); }
  await c.close();
});
