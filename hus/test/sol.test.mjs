/* Fjellene rundt huset på Sol, og hvor lenge angre-pilene gjelder. Alt er oppdiktet. Kjøres med: node --test hus/test/sol.test.mjs */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { tjener, chromium, MOBIL, PC, vokt } from './hjelp.mjs';

let t, b; const feil = [];
before(async () => { t = await tjener(); b = await chromium.launch(); });
after(async () => { await b.close(); t.stopp(); assert.deepEqual(feil, []); });
const side = async (valg, hash) => { const c = await b.newContext({ ...valg, timezoneId: 'Europe/Oslo' }), s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '?demo#' + hash); await s.waitForFunction(() => window.SV && window.SV.klar()); return s; };
/* Et høyt fjell mot øst, flatt ellers */
const fjell = (s, valg = {}) => s.evaluate((valg) => { const V = window.SV, v = Array.from({ length: 360 }, (_, a) => a > 60 && a < 150 ? 18 : 1); V.write('meta', 'sol', { lat: 60, lon: 5, forside: 200, hinder: [], horisont: { lat: 60, lon: 5, v, topper: [{ navn: 'Storefjellet', az: 100, v: 18 }], kilde: 'et høydekart' }, ...valg }); V.render(); }, valg);

test('uten fjell er alt som før: samme tider som himmelen, og ingen hindring', async () => {
  const s = await side(PC, 'sol'), r = await s.evaluate(() => { const V = window.SV; V.write('meta', 'sol', { lat: 60, lon: 5, forside: 200 }); const i = V.sol.innst(), a = V.sol.solPaa('2026-03-20', i), h = V.sol.tider('2026-03-20', 60, 5); return [i.horisont, V.sol.skjermet(i), a.opp - h.opp, a.ned - h.ned, a.lengde - h.lengde]; });
  assert.deepEqual(r, [null, false, 0, 0, 0]); await s.context().close();
});
test('fjellet mot øst gjør morgenen kortere, men ikke kvelden', async () => {
  const s = await side(PC, 'sol'); await fjell(s);
  const r = await s.evaluate(() => { const V = window.SV, i = V.sol.innst(), a = V.sol.solPaa('2026-03-20', i), h = a.himmel, p = V.sol.pos(a.opp, i.lat, i.lon); return { sent: (a.opp - h.opp) / 60000, tidlig: (h.ned - a.ned) / 60000, alt: p.alt, skjul: V.sol.skjul(p.az, i), bak: V.sol.bak(100, i), vest: V.sol.skjul(270, i), foer: V.sol.synlig(V.sol.pos(a.opp - 120000, i.lat, i.lon), i) }; });
  assert.ok(r.sent > 60, JSON.stringify(r)); assert.ok(r.tidlig < 25, JSON.stringify(r)); assert.ok(Math.abs(r.alt - r.skjul) < 0.4, 'sola dukker opp ved kanten av fjellet'); assert.equal(r.bak, 'Storefjellet'); assert.equal(r.vest, 1); assert.equal(r.foer, false);
  await s.waitForSelector('.k-topp:text-is("Storefjellet")'); assert.match(await s.locator('main').innerText(), /Når huset[\s\S]*Fjellene rundt huset er med, etter et høydekart/); await s.context().close();
});
test('fjellet gjelder bare stedet det er regnet for, og ødelagte tall gir ingen feil', async () => {
  const s = await side(PC, 'sol'); await fjell(s, { lat: 60.1 }); assert.equal(await s.evaluate(() => window.SV.sol.innst().horisont), null);
  for (const v of [null, 'x', [1, 2], Array(360).fill('9')]) assert.equal(await s.evaluate((v) => { const V = window.SV, m = V.clone(V.S.meta.sol); m.lat = 60; m.horisont.v = v; V.write('meta', 'sol', m); V.render(); return V.sol.innst().horisont; }, v), null); await s.context().close();
});
test('fjell hele veien rundt: ingen sol om vinteren, og det sies rett ut', async () => {
  const s = await side(MOBIL, 'oversikt'); await fjell(s, { horisont: { lat: 60, lon: 5, v: Array(360).fill(75), topper: [] } });
  assert.equal(await s.evaluate(() => window.SV.sol.solPaa(window.SV.today(), window.SV.sol.innst()).opp), undefined); await s.waitForSelector('text=Når ikke fram til huset i dag');
  await s.evaluate(() => { location.hash = 'sol'; }); await s.waitForSelector('text=kommer ikke over fjellet'); assert.ok(await s.evaluate(() => document.documentElement.scrollWidth <= innerWidth)); await s.context().close();
});
test('å lagre innstillingene for sola tar vare på fjellet', async () => {
  const s = await side(PC, 'sol'); await fjell(s); await s.click('main >> text=Innstillinger'); await s.click('#dlg button[type=submit]'); await s.waitForFunction(() => !document.querySelector('#dlg').open);
  assert.equal(await s.evaluate(() => window.SV.S.meta.sol.horisont.v.length), 360); assert.ok(await s.evaluate(() => !!window.SV.sol.innst().horisont)); await s.context().close();
});
test('3D regner likt som Sol', async () => {
  const s = await side(PC, 'sol'); await fjell(s);
  const ulike = await s.evaluate(async () => { const m = await import('/hus/3d/sol3d.js'), V = window.SV, a = V.sol.innst(), c = m.innst(V.S.meta.sol), ut = []; for (let k = 0; k < 144; k++) { const ms = Date.UTC(2026, 3, 9) + k * 600000, p = V.sol.pos(ms, a.lat, a.lon), q = m.solPos(ms, c.lat, c.lon); if (V.sol.synlig(p, a) !== m.synlig(q, c)) ut.push(k); } return ut; });
  assert.deepEqual(ulike, []); await s.context().close();
});

const lagInn = (s) => s.evaluate(() => { const V = window.SV; V.write('punkter', 'nytt1', { navn: 'Stikk 9', type: 'Stikk', romId: 'stue', kursId: '' }); V.render(); });
test('angre gjelder i ti minutter: rett etterpå virker pila, senere er den borte', async () => {
  const s = await side(MOBIL, 'rom'); await s.clock.install(); await lagInn(s); await s.click('#angre'); assert.equal(await s.evaluate(() => !!window.SV.S.punkter.nytt1), false);
  await s.click('#gjorom'); assert.equal(await s.evaluate(() => !!window.SV.S.punkter.nytt1), true); await s.clock.fastForward(11 * 60000);
  await s.waitForFunction(() => document.querySelector('#angre').closest('.steg').hidden); await s.keyboard.press('Control+z'); assert.equal(await s.evaluate(() => !!window.SV.S.punkter.nytt1), true, 'heller ikke med tastaturet'); await s.context().close();
});
test('angre fra en annen side spør først og sier hva og hvor', async () => {
  const s = await side(PC, 'rom'); await lagInn(s); await s.evaluate(() => { location.hash = 'saker'; }); await s.waitForFunction(() => window.SV.ui.view === 'saker');
  await s.click('#angre'); await s.waitForSelector('#dlg[open]'); assert.match(await s.locator('#dlg').innerText(), /Angre dette\?[\s\S]*Stikk 9 lagt inn, på siden Rom kl\. \d\d[:.]\d\d/); assert.equal(await s.evaluate(() => !!window.SV.S.punkter.nytt1), true);
  await s.click('#dlg >> text=Avbryt'); assert.equal(await s.evaluate(() => !!window.SV.S.punkter.nytt1), true); await s.click('#angre'); await s.click('#dlg .btn:text-is("Angre")'); assert.equal(await s.evaluate(() => !!window.SV.S.punkter.nytt1), false); await s.context().close();
});
test('veien tilbake til hovedsiden står øverst på alle sidene', async () => {
  for (const v of [MOBIL, PC]) { const s = await side(v, 'plan'); for (const h of ['plan', 'saker', 'sol']) { await s.evaluate((h) => { location.hash = h; }, h); const a = s.locator('.top a:has-text("Hovedsiden")'); assert.ok(await a.isVisible(), h); assert.equal(await a.getAttribute('href'), '/'); const k = await a.boundingBox(); assert.ok(k.height >= 44 && k.width > 110, JSON.stringify(k)); assert.equal(await s.locator('.top .brand').innerText().then((t) => t.split('\n')[0].trim()), 'Hovedsiden'); } await s.context().close(); }
});
