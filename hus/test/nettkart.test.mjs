/* Kartet på Nett: feltet, bølgene, målt mot regnet, og koblinger. Alt er oppdiktet. Kjøres med: node --test hus/test/nettkart.test.mjs */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { tjener, chromium, MOBIL, PC, vokt } from './hjelp.mjs';

let t, b; const feil = [];
before(async () => { t = await tjener(); b = await chromium.launch(); });
after(async () => { await b.close(); t.stopp(); assert.deepEqual(feil, []); });
const side = async (valg) => { const c = await b.newContext(valg), s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '?demo#nett'); await s.waitForSelector('#nettkart'); return s; };
const etasje = (s, e) => s.click(`#nettkart .segment >> text=${e}`);
const navn = (s, id) => s.getAttribute('#nk_' + id, 'aria-label');

for (const [hva, valg] of [['telefon', MOBIL], ['PC', PC]]) test(`${hva}: kartet står øverst, bytter etasje, og målt og regnet kan ikke forveksles`, async () => {
  const s = await side(valg); assert.ok(await s.evaluate(() => document.querySelector('#nettkart').compareDocumentPosition(document.querySelector('.tre')) & 4)); await etasje(s, '1. etasje');
  assert.match(await navn(s, 'stue'), /^Stue, målt .46 dBm, godt signal$/); assert.match(await navn(s, 'kjokken'), /^Kjøkken, ikke målt, regnet til ca\. .\d+ dBm$/);
  const tekst = await s.locator('.nk-svg').textContent(); assert.match(tekst, /46 dBm målt/); assert.equal((tekst.match(/målt/g) || []).length, 1, 'bare det målte rommet sier målt'); assert.match(tekst, /ca\. .\d\d/); assert.match(await s.locator('.nk-om').innerText(), /^Målt i 1 rom\. Resten er grovt regnet ut fra avstand og vegger\.$/);
  await etasje(s, '2. etasje'); assert.match(await navn(s, 'kontor'), /målt .51 dBm/); assert.equal(await s.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); await s.context().close();
});
test('hel strek for kabel, stiplet for wifi, og et trykk på en enhet åpner den, også med tastatur', async () => {
  const s = await side(MOBIL); await etasje(s, '2. etasje'); assert.equal(await s.locator('.nk-svg .nk-strek.fast').count(), 1); assert.equal(await s.locator('.nk-svg .nk-strek.wifi').count(), 2, 'strekene ned til noden i etasjen under');
  assert.notEqual(await s.locator('.nk-svg .nk-strek.wifi').first().evaluate((e) => getComputedStyle(e).strokeDasharray), 'none'); assert.equal(await s.locator('.nk-svg .nk-strek.fast').evaluate((e) => getComputedStyle(e).strokeDasharray), 'none');
  await s.click('[data-enhet=n4]'); assert.equal(await s.inputValue('#f_navn'), 'Node på kontoret'); await s.keyboard.press('Escape'); await s.focus('#nk_e_n5'); await s.keyboard.press('Enter'); assert.equal(await s.inputValue('#f_navn'), 'PC på kontoret'); await s.context().close();
});
test('et rom viser siste måling, og en ny legges inn med rommet fylt ut', async () => {
  const s = await side(MOBIL); await etasje(s, '1. etasje'); await s.focus('#nk_kjokken'); await s.keyboard.press('Enter'); assert.match(await s.locator('#nk_panel').innerText(), /Ikke målt\. Regnet til ca\. .\d+ dBm/);
  await s.click('#nk_panel >> text=Ny måling her'); assert.equal(await s.inputValue('#f_sted'), 'Kjøkken'); assert.equal(await s.inputValue('#f_romId'), 'kjokken'); await s.fill('#f_dbm', '-58'); await s.click('#dlg button[type=submit]');
  await s.waitForFunction(() => /målt .58 dBm/.test(document.querySelector('#nk_kjokken').getAttribute('aria-label'))); assert.match(await s.locator('#nk_panel').innerText(), /58 dBm, godt signal/); await s.context().close();
});
test('det som mangler, står under kartet med en knapp', async () => {
  const s = await side(MOBIL); await s.click('.nk-mangler summary'); const l = await s.locator('.nk-mangler li').allInnerTexts(), har = (r) => assert.ok(l.some((x) => r.test(x.replace(/\n/g, ' '))), String(r) + l.join('|'));
  har(/Målingen «Bilen i oppkjørselen» er ikke koblet til et rom.*Velg rom/); har(/Node i gangen oppe er ikke satt ut.*Sett ut/); har(/Bærbar PC har ikke noe rom.*Velg rom/);
  await s.click('.nk-mangler li:has-text("Node i gangen oppe") >> text=Sett ut'); await s.waitForFunction(() => /kartlegg/.test(location.hash) || document.querySelector('.kl-kart')); await s.context().close();
});
/* leser fargen i feltet på et sted i rommet, 0–1 */
const kjor = (s, fn) => s.evaluate(`(() => { const V = window.SV, S = V.S; const r = (${fn})(V, S, V.nettkart.modell); V.render(); return r; })()`);
test('feltet: målt rom viser det målte, og det er varmere nær noden enn langt unna', async () => {
  const s = await side(PC), r = await kjor(s, `(V, S, modell) => { const a = modell(), n = a.noder.find((x) => x.id === 'n3'); return { malt: a.malt.map((m) => [m.dbm, a.verdi(m.e, m.x, m.y)]), naer: a.verdi('1. etasje', n.x, n.y), langt: a.verdi('1. etasje', 0.5, 0.5) }; }`);
  assert.equal(r.malt.length, 4); for (const [m, v] of r.malt) assert.equal(v, m); assert.ok(r.naer > r.langt + 10, JSON.stringify(r));
  await etasje(s, '1. etasje'); const farger = await s.evaluate(() => { const l = document.querySelector('.nk-felt'), c = l.getContext('2d'), f = l.width / l.clientWidth, m = document.querySelector('.nk-flate').getBoundingClientRect(), alt = c.getImageData(0, 0, l.width, l.height).data, pkt = (id, dx, dy) => { const q = document.getElementById('nk_' + id).getBoundingClientRect(), x0 = Math.round((q.x - m.x + q.width * dx) * f), y0 = Math.round((q.y - m.y + q.height * dy) * f), sum = [0, 0, 0, 0]; for (let y = y0 - 9; y < y0 + 9; y++) for (let x = x0 - 9; x < x0 + 9; x++) for (let k = 0; k < 4; k++) sum[k] += alt[(y * l.width + x) * 4 + k] / 324; return sum; }; return { sterk: pkt('stue', 0.9, 0.85), svak: pkt('kjokken', 0.1, 0.1) }; });
  assert.ok(farger.sterk[3] > 150 && farger.svak[3] > 150, 'hele etasjen er farget'); assert.ok(farger.sterk[0] - farger.sterk[2] > farger.svak[0] - farger.svak[2] + 40, 'rødere nær noden ' + JSON.stringify(farger)); await s.context().close();
});
test('feltet: stor bom skjuler ingenting, men sier «grovt». Uten måling eller node er det ingen farger', async () => {
  const s = await side(PC); await kjor(s, "(V, S) => V.write('nettmal', 'm1', { ...S.nettmal.m1, dbm: -88 })"); const a = await kjor(s, '(V, S, m) => ({ bom: m().bom, n: m().rom.size })'); assert.ok(a.bom > 7); assert.ok(a.n > 3); await etasje(s, '1. etasje'); assert.match(await s.locator('.nk-om').innerText(), /grovt regnet/); assert.match(await navn(s, 'kjokken'), /regnet til/);
  await kjor(s, "(V, S) => ['m2', 'm3', 'm4'].forEach((k) => V.remove('nettmal', k))"); assert.equal(await s.locator('#nettkart.farget').count(), 1, 'én måling er nok'); await etasje(s, '2. etasje'); assert.match(await s.locator('.nk-om').innerText(), /^Ingen rom er målt her\. Alt er grovt regnet/);
  await kjor(s, "(V, S) => V.remove('nettmal', 'm1')"); assert.equal(await s.locator('#nettkart.farget').count(), 0); assert.doesNotMatch(await s.locator('.nk-svg').textContent(), /dBm|ca\./); assert.match(await s.locator('.nk-om').innerText(), /Legg inn én måling/);
  await kjor(s, "(V, S) => { V.write('nettmal', 'm1', { sted: 'Stue', romId: 'stue', dbm: -50, dato: '2026-01-01' }); ['n2', 'n3', 'n4', 'n7'].forEach((k) => V.write('nett', k, { ...S.nett[k], romId: '', pos: undefined })); }"); await etasje(s, '1. etasje'); assert.match(await s.locator('.nk-om').innerText(), /Velg rom for ruteren/); assert.match(await navn(s, 'stue'), /målt .50/); assert.equal(await navn(s, 'kjokken'), 'Kjøkken, ikke målt'); await s.context().close();
});
test('node uten fast plass regnes fra midten av rommet, og merkes «omtrent her»', async () => {
  const s = await side(MOBIL); await etasje(s, '2. etasje'); const n = await kjor(s, "(V, S, m) => { const x = m().noder.find((q) => q.id === 'n7'), p = S.rom.gangoppe.plan; return { omtrent: x.omtrent, dx: x.x - p.x - p.b / 2, dy: x.y - p.y - p.d / 2 }; }");
  assert.ok(n.omtrent && Math.abs(n.dx) < 0.3 && Math.abs(n.dy) < 0.3, JSON.stringify(n)); assert.equal(await s.locator('.nk-enhet.omtrent').count(), 1); assert.match(await s.locator('.nk-navn:has-text("omtrent her")').textContent(), /Node i gangen/); assert.match(await navn(s, 'e_n7'), /omtrent her/); assert.notEqual(await s.locator('.nk-enhet.omtrent circle:not(.nk-treff)').evaluate((e) => getComputedStyle(e).strokeDasharray), 'none'); await s.context().close();
});
test('en måling regnes mot noden den var koblet til, også med hele MAC-adressen og modell i merket', async () => {
  const s = await side(PC), r = await kjor(s, `(V, S, m) => { const hvem = () => m().malt.find((x) => x.id === 'hybel').node.id, ut = [hvem()]; V.write('nettmal', 'm3', { ...S.nettmal.m3, node: 'AA:BB:CC:DD:00:02' }); ut.push(hvem()); V.write('nett', 'n4', { ...S.nett.n4, merke: 'Modell X, aa:bb:cc:dd:00:02' }); ut.push(hvem()); V.write('nettmal', 'm3', { ...S.nettmal.m3, node: '' }); ut.push(hvem()); return ut; }`);
  assert.deepEqual(r, ['n3', 'n4', 'n4', 'n2'], 'uten node gjelder den som ligger best an'); await s.context().close();
});
test('bølgene går, kan stoppes, og står stille ved redusert bevegelse og utenfor skjermen', async () => {
  const s = await side({ ...PC, reducedMotion: 'no-preference' }), tid = () => s.evaluate(() => SV.nettkart.bolger().tid), gaar = async () => { const a = await tid(); await s.waitForTimeout(300); return (await tid()) > a; }; await etasje(s, '1. etasje'); await s.waitForTimeout(200);
  assert.equal(await gaar(), true); assert.ok((await s.evaluate(() => SV.nettkart.bolger().antall)) >= 2, 'egne, og fra de andre etasjene'); assert.match(await s.locator('.nk-svg').textContent(), /fra sokkelen/); assert.match(await s.locator('.nk-svg').textContent(), /fra 2\. etasje/);
  await s.evaluate(() => scrollTo(0, document.body.scrollHeight)); await s.waitForTimeout(300); assert.equal(await gaar(), false, 'utenfor skjermen'); await s.evaluate(() => scrollTo(0, 0)); await s.waitForTimeout(300); assert.equal(await gaar(), true);
  await s.click('text=Stopp bølgene'); assert.equal(await gaar(), false); assert.equal(await s.textContent('#nk_bolger'), 'Start bølgene'); await s.reload(); await s.waitForSelector('#nk_bolger'); assert.equal(await gaar(), false, 'valget huskes'); await s.click('#nk_bolger'); await s.waitForTimeout(200); assert.equal(await gaar(), true);
  await s.emulateMedia({ reducedMotion: 'reduce' }); await s.waitForFunction(() => !document.querySelector('#nk_bolger')); assert.equal(await gaar(), false); await s.context().close();
});
test('ruteren gir navnet når flere står på samme sted, og kartet er lyst som resten av siden', async () => {
  const s = await side(MOBIL); await kjor(s, "(V, S) => { for (const k of ['n1', 'n3']) V.write('nett', k, { ...S.nett[k], romId: 'kjellergang', pos: { ...S.nett.n2.pos, z: 0.4 } }); }"); await etasje(s, 'Sokkel'); assert.equal(await s.locator('.nk-enhet').count(), 1); assert.equal(await s.locator('.nk-navn:not(.fra)').textContent(), 'Ruter'); assert.equal(await s.locator('.nk-antall').textContent(), '3'); assert.match(await s.locator('.nk-enhet').getAttribute('aria-label'), /^3 enheter på samme sted: Ruter/);
  assert.ok(await s.locator('.nk-ark').evaluate((e) => getComputedStyle(e).backgroundColor.match(/\d+/g).slice(0, 3).every((x) => x > 200))); assert.equal(await s.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); await s.context().close();
});
test('hus med tegnet omriss, enheter på samme sted, og hus uten tegning', async () => {
  const s = await side(MOBIL); await s.evaluate(() => { const V = window.SV, S = V.S; V.write('meta', 'bygg', { ...S.meta.bygg, omriss: { '1. etasje': [[-0.25, -0.25], [10.25, -0.25], [10.25, 8.25], [-0.25, 8.25]] } }); V.write('nett', 'n6', { ...S.nett.n6, pos: { ...S.nett.n3.pos, z: 0.3 } }); V.render(); }); await etasje(s, '1. etasje');
  assert.equal(await s.locator('.nk-svg .p-ukjent').first().evaluate((e) => getComputedStyle(e).display), 'none');
  await s.click('.nk-enhet:has-text("2")'); const l = await s.locator('#nk_panel li').allInnerTexts(); assert.match(l[0], /Node i stua/); assert.match(l[1], /TV i stua/, 'øverst først'); await s.click('#nk_panel li:has-text("TV i stua") >> text=Åpne'); assert.equal(await s.inputValue('#f_navn'), 'TV i stua'); await s.keyboard.press('Escape');
  await s.evaluate(() => { const V = window.SV; for (const [k, r] of Object.entries(V.S.rom)) V.write('rom', k, { ...r, plan: undefined }); V.render(); }); assert.match(await s.locator('#view').innerText(), /Kartet kommer når rommene er tegnet/); await s.context().close();
});

test('trangt rom: navnet på noden står ved siden av merket, ikke oppå døra eller romnavnet', async () => {
  for (const valg of [PC, MOBIL]) {
    const s = await side(valg); await s.evaluate(() => { const V = window.SV, S = V.S; for (const c of ['apninger', 'nettmal', 'nett', 'rom']) for (const k of Object.keys(S[c])) V.remove(c, k); V.write('meta', 'bygg', { ...S.meta.bygg, omriss: undefined });
      const rom = (id, navn, x, y, b, d) => V.write('rom', id, { navn, etasje: '1. etasje', plan: { x, y, b, d, malt: true } }); rom('v', 'Bod', 0, 0, 4, 6); rom('g', 'Inngang', 4.1, 0, 2, 2.6); rom('h', 'Hybel', 6.2, 0, 4, 6); rom('k', 'Kjeller', 4.1, 2.7, 2, 3.3);
      V.write('apninger', 'd', { etasje: '1. etasje', type: 'dør', x1: 4.7, y1: 2.65, x2: 5.6, y2: 2.65 }); V.write('nett', 'n', { navn: 'Wifi i gangen nede', type: 'Wifi-node', romId: 'g', merke: '', forelderId: '' }); V.ui.nettkart.etasje = '1. etasje'; V.render(); });
    const r = await s.evaluate(() => { const bx = (e) => e.getBoundingClientRect(), o = (a, b) => Math.max(0, Math.min(a.right, b.right) - Math.max(a.left, b.left)) * Math.max(0, Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top)), n = bx(document.querySelector('.nk-navn')), f = bx(document.querySelector('.nk-svg'));
      return { navn: [...document.querySelectorAll('.nk-tekst')].map((e) => o(n, bx(e))), dor: o(n, bx(document.querySelector('[data-apn="d"], .p-dor, .p-apning') || document.querySelector('.nk-enhet'))), inne: n.left >= f.left - 1 && n.right <= f.right + 1 }; });
    assert.ok(r.navn.every((x) => x < 12) && r.dor < 12 && r.inne, JSON.stringify(r)); if (process.env.BILDE) await s.locator('#nettkart').screenshot({ path: process.env.BILDE + valg.viewport.width + '.png' }); await s.context().close();
  }
});
