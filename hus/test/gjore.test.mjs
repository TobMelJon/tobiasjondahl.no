/* «Å gjøre» på Hjem. Alt er oppdiktet. Kjøres med: node --test hus/test/gjore.test.mjs */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { tjener, chromium, MOBIL, PC, vokt } from './hjelp.mjs';

let t, b; const feil = [];
before(async () => { t = await tjener(); b = await chromium.launch(); });
after(async () => { await b.close(); t.stopp(); assert.deepEqual(feil, []); });
async function side(valg = MOBIL) { const c = await b.newContext(valg), s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '?demo#oversikt'); await s.waitForSelector('#gjore'); return s; }
const navn = (s) => s.locator('.gj-navn b').allInnerTexts(), liste = (s) => s.evaluate(() => (window.SV.S.meta.gjore || {}).liste || []);
const legg = (s, l) => s.evaluate((x) => { window.SV.write('meta', 'gjore', { liste: x }); window.SV.render(); }, l);
const sju = Array.from({ length: 7 }, (_, i) => ({ id: 'g' + i, tekst: 'Jobb ' + i }));

test('fra tom til tre på lista: det nyeste øverst, rett og slett med Angre', async () => {
  const s = await side(); assert.equal(await s.locator('#gjore .sheet').count(), 0); await s.click('#gjore >> text=Legg til'); await s.click('#dlg button[type=submit]'); await s.waitForSelector('#dlg >> text=Skriv hva som skal gjøres.');
  await s.fill('#gj_tekst', 'Mal gangen'); await s.click('text=Lagre, og skriv en til'); assert.equal(await s.inputValue('#gj_tekst'), ''); await s.fill('#gj_tekst', 'Kjøp lyspærer'); await s.fill('#gj_notat', 'E27, seks stykker'); await s.click('#dlg button[type=submit]');
  await s.waitForSelector('#gjore >> text=E27, seks stykker'); assert.deepEqual(await navn(s), ['Kjøp lyspærer', 'Mal gangen']); assert.equal(await s.evaluate(() => document.querySelector('.hjem-spalte').firstElementChild.id), 'gjore', 'står øverst når noe er på lista');
  await s.click('.gj-navn >> text=Mal gangen'); assert.equal(await s.inputValue('#gj_tekst'), 'Mal gangen'); await s.fill('#gj_tekst', 'Mal trappegangen'); await s.click('#dlg button[type=submit]'); assert.deepEqual(await navn(s), ['Kjøp lyspærer', 'Mal trappegangen']);
  await s.click('.gj-navn >> text=Mal trappegangen'); await s.click('#dlg >> text=Slett'); await s.click('#dlg >> text=Trykk igjen for å slette'); await s.waitForFunction(() => document.querySelectorAll('.gj-rad').length === 1); await s.click('#toast >> text=Angre'); await s.waitForFunction(() => document.querySelectorAll('.gj-rad').length === 2);
  assert.match(await s.evaluate(() => window.SV.eksport.map((f) => f(window.SV.S)).flat().join('\n')), /## Å gjøre\n- Kjøp lyspærer\. E27, seks stykker\n- Mal trappegangen/); await s.context().close();
});
test('kryss av, angre, se det som er gjort og sett det tilbake', async () => {
  const s = await side(); await legg(s, sju); assert.equal((await navn(s)).length, 5); await s.click('#gjore >> text=Vis alle 7'); assert.equal((await navn(s)).length, 7);
  await s.click('.gj-rad >> nth=0 >> .gj-hake'); await s.waitForFunction(() => document.querySelectorAll('.gj-rad').length === 6); await s.click('#toast >> text=Angre'); await s.waitForFunction(() => document.querySelectorAll('.gj-rad').length === 7); assert.equal((await liste(s)).filter((x) => x.gjort).length, 0);
  await s.click('.gj-rad >> nth=0 >> .gj-hake'); await s.click('#gjore >> text=Vis 1 gjort'); assert.match(await s.locator('.gj-rad.gjort').innerText(), /Jobb 0\s+Gjort /); await s.click('.gj-rad.gjort .gj-hake'); await s.waitForFunction(() => !document.querySelector('.gj-rad.gjort')); assert.deepEqual(await navn(s), sju.map((x) => x.tekst));
  await legg(s, [{ id: 'a', tekst: 'Ferdig sak', gjort: '2026-01-02' }]); await s.waitForSelector('#gjore >> text=Alt på lista er gjort.'); await s.context().close();
});
test('«Åpne» går til siden i appen, og bare dit', async () => {
  const s = await side(); await legg(s, [{ id: 'a', tekst: 'Kartlegg', mot: '#kartlegg' }, { id: 'b', tekst: 'Runden', mot: '#kurser/runde' }, { id: 'c', tekst: 'Ute', mot: 'https://example.com/' }, { id: 'd', tekst: 'Skript', mot: 'javascript:alert(1)' }]);
  assert.deepEqual(await s.locator('#gjore a').evaluateAll((l) => l.map((x) => x.getAttribute('href'))), ['#kartlegg', '#kurser/runde']); await s.click('#gjore a >> nth=0'); await s.waitForFunction(() => window.SV.ui.view === 'kartlegg'); await s.context().close();
});
test('den som bare kan lese, ser lista uten knapper, og store nok flater på telefon og PC', async () => {
  for (const valg of [MOBIL, PC]) {
    const s = await side(valg); await legg(s, [{ id: 'a', tekst: 'Et langt punkt som går over flere linjer på en smal telefon, medetveldiglangtordsomikkekanbrytes', notat: 'Med et notat som også er langt nok til å gå over to linjer', mot: '#kartlegg' }, ...sju]);
    for (const x of await s.locator('.gj-hake, .gj-navn, #gjore a, .gj-fot button').all()) { const r = await x.boundingBox(); assert.ok(r.height >= 44 && r.width >= 44, JSON.stringify(r)); }
    assert.equal(await s.evaluate(() => document.documentElement.scrollWidth > innerWidth), false); await s.evaluate(() => { window.SV.ui.readOnly = true; window.SV.render(); }); assert.deepEqual(await s.locator('#gjore button').allInnerTexts(), ['Vis alle 8']); assert.equal(await s.locator('.gj-hake input:not([disabled])').count(), 0);
    await s.evaluate(() => { window.SV.S.meta.gjore = { liste: [] }; window.SV.render(); }); assert.equal(await s.locator('#gjore').count(), 0); await s.context().close();
  }
});
