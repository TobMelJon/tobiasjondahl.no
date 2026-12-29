/* Kartet på Nett: målt, anslått og koblinger. Alt er oppdiktet. Kjøres med: node --test hus/test/nettkart.test.mjs */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { tjener, chromium, MOBIL, PC, vokt } from './hjelp.mjs';

let t, b; const feil = [];
before(async () => { t = await tjener(); b = await chromium.launch(); });
after(async () => { await b.close(); t.stopp(); assert.deepEqual(feil, []); });
const side = async (valg) => { const c = await b.newContext(valg), s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '?demo#nett'); await s.waitForSelector('#nettkart'); return s; };
const etasje = (s, e) => s.click(`#nettkart .segment >> text=${e}`);
const navn = (s, id) => s.getAttribute('#nk_' + id, 'aria-label');

for (const [hva, valg] of [['telefon', MOBIL], ['PC', PC]]) test(`${hva}: kartet står øverst, bytter etasje, og målt og anslag kan ikke forveksles`, async () => {
  const s = await side(valg); assert.ok(await s.evaluate(() => document.querySelector('#nettkart').compareDocumentPosition(document.querySelector('.tre')) & 4)); await etasje(s, '1. etasje');
  assert.match(await navn(s, 'stue'), /^Stue, målt .46 dBm, godt signal$/); assert.match(await navn(s, 'kjokken'), /^Kjøkken, ikke målt, anslag rundt .\d+ dBm$/);
  const tekst = await s.locator('.nk-svg').textContent(); assert.match(tekst, /46 dBm/); assert.equal((tekst.match(/dBm/g) || []).length, 1, 'bare det målte rommet har tall i kartet'); assert.match(tekst, /Anslag/); assert.match(await s.locator('.nk-tegn').innerText(), /Anslag, ikke målt/);
  await etasje(s, '2. etasje'); assert.match(await navn(s, 'kontor'), /målt .51 dBm/); assert.equal(await s.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); await s.context().close();
});
test('hel strek for kabel, stiplet for wifi, og et trykk på en enhet åpner den, også med tastatur', async () => {
  const s = await side(MOBIL); await etasje(s, '2. etasje'); assert.equal(await s.locator('.nk-svg .nk-strek.fast').count(), 1); assert.equal(await s.locator('.nk-svg .nk-strek.wifi').count(), 1, 'streken ned til noden i etasjen under');
  assert.notEqual(await s.locator('.nk-svg .nk-strek.wifi').evaluate((e) => getComputedStyle(e).strokeDasharray), 'none'); assert.equal(await s.locator('.nk-svg .nk-strek.fast').evaluate((e) => getComputedStyle(e).strokeDasharray), 'none');
  await s.click('[data-enhet=n4]'); assert.equal(await s.inputValue('#f_navn'), 'Node på kontoret'); await s.keyboard.press('Escape'); await s.focus('#nk_e_n5'); await s.keyboard.press('Enter'); assert.equal(await s.inputValue('#f_navn'), 'PC på kontoret'); await s.context().close();
});
test('et rom viser siste måling, og en ny legges inn med rommet fylt ut', async () => {
  const s = await side(MOBIL); await etasje(s, '1. etasje'); await s.focus('#nk_kjokken'); await s.keyboard.press('Enter'); assert.match(await s.locator('#nk_panel').innerText(), /Ikke målt\. Anslag: rundt .\d+ dBm/);
  await s.click('#nk_panel >> text=Ny måling her'); assert.equal(await s.inputValue('#f_sted'), 'Kjøkken'); assert.equal(await s.inputValue('#f_romId'), 'kjokken'); await s.fill('#f_dbm', '-58'); await s.click('#dlg button[type=submit]');
  await s.waitForFunction(() => /målt .58 dBm/.test(document.querySelector('#nk_kjokken').getAttribute('aria-label'))); assert.match(await s.locator('#nk_panel').innerText(), /58 dBm, godt signal/); await s.context().close();
});
test('det som mangler, står under kartet med en knapp', async () => {
  const s = await side(MOBIL); await s.click('.nk-mangler summary'); const l = await s.locator('.nk-mangler li').allInnerTexts(), har = (r) => assert.ok(l.some((x) => r.test(x.replace(/\n/g, ' '))), String(r) + l.join('|'));
  har(/Målingen «Bilen i oppkjørselen» er ikke koblet til et rom.*Velg rom/); har(/Node i gangen oppe er ikke satt ut.*Sett ut/); har(/Bærbar PC har ikke noe rom.*Velg rom/);
  await s.click('.nk-mangler li:has-text("Node i gangen oppe") >> text=Sett ut'); await s.waitForFunction(() => /kartlegg/.test(location.hash) || document.querySelector('.kl-kart')); await s.context().close();
});
test('anslaget vises bare når det treffer: for få målinger, dårlig treff eller ingen node gir «Ikke målt»', async () => {
  const s = await side(PC), se = (fn) => s.evaluate(`(() => { const V = window.SV, S = V.S; (${fn})(V, S); V.render(); const a = V.nettkart.anslag(); return { n: a.rom.size, bom: a.bom }; })()`);
  assert.ok((await se('() => {}')).n > 3); const fra = await s.evaluate(() => [...window.SV.nettkart.anslag().rom.values()]); assert.ok(fra.every((x) => x <= -40 && x >= -90));
  const d = await se("(V, S) => V.write('nettmal', 'm1', { ...S.nettmal.m1, dbm: -88 })"); assert.equal(d.n, 0); assert.ok(d.bom > 7); await etasje(s, '1. etasje'); assert.equal(await navn(s, 'kjokken'), 'Kjøkken, ikke målt'); assert.match(await s.locator('#nettkart').innerText(), /traff for dårlig/);
  assert.equal((await se("(V, S) => { V.write('nettmal', 'm1', { ...S.nettmal.m1, dbm: -46 }); V.remove('nettmal', 'm3'); V.remove('nettmal', 'm4'); }")).n, 0); assert.match(await s.locator('#nettkart').innerText(), /Med 3 målte rom/);
  /* ingenting målt: vanlig lys tegning uten celler */
  await se("(V, S) => Object.keys(S.nettmal).forEach((k) => V.remove('nettmal', k))"); assert.equal(await s.locator('#nettkart.varme').count(), 0); assert.doesNotMatch(await s.locator('.nk-svg').textContent(), /dBm|Anslag/); await s.context().close();
});
test('hus med tegnet omriss, enheter på samme sted, og hus uten tegning', async () => {
  const s = await side(MOBIL); await s.evaluate(() => { const V = window.SV, S = V.S; V.write('meta', 'bygg', { ...S.meta.bygg, omriss: { '1. etasje': [[-0.25, -0.25], [10.25, -0.25], [10.25, 8.25], [-0.25, 8.25]] } }); V.write('nett', 'n6', { ...S.nett.n6, pos: { ...S.nett.n3.pos, z: 0.3 } }); V.render(); }); await etasje(s, '1. etasje');
  assert.equal(await s.locator('.nk-svg .p-ukjent').first().evaluate((e) => getComputedStyle(e).display), 'none');
  await s.click('.nk-enhet:has-text("2")'); const l = await s.locator('#nk_panel li').allInnerTexts(); assert.match(l[0], /Node i stua/); assert.match(l[1], /TV i stua/, 'øverst først'); await s.click('#nk_panel li:has-text("TV i stua") >> text=Åpne'); assert.equal(await s.inputValue('#f_navn'), 'TV i stua'); await s.keyboard.press('Escape');
  await s.evaluate(() => { const V = window.SV; for (const [k, r] of Object.entries(V.S.rom)) V.write('rom', k, { ...r, plan: undefined }); V.render(); }); assert.match(await s.locator('#view').innerText(), /Kartet kommer når rommene er tegnet/); await s.context().close();
});
