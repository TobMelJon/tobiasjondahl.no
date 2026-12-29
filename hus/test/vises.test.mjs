/* Hva som ligger framme: lagene på Plan, «Flere», 3D under Mer, og «Hva vi vet om huset» på Hjem. Oppdiktet hus. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { tjener, chromium, vokt, MOBIL, PC } from './hjelp.mjs';

let t, b; const feil = [];
before(async () => { t = await tjener(); b = await chromium.launch(); });
after(async () => { await b.close(); await t.stopp(); });
const side = async (valg, hash = 'plan') => { const s = await (await b.newContext(valg)).newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '?demo#' + hash); await s.waitForSelector(hash === 'plan' ? '.p-gruppe' : 'body:not(.stengt)'); return s; };
const rad = (s) => s.locator('.kart-lag button').allTextContents();

for (const [navn, valg] of [['mobil', MOBIL], ['PC', PC]]) test(`Plan (${navn}): fire lag og «Flere». Det som slås på der, kan slås av på raden, og det huskes`, async () => {
  const s = await side(valg); assert.deepEqual(await rad(s), ['El', 'Rør', 'Nett', 'Saker', 'Følg en kurs', 'Flere']);
  await s.click('#flere_lag'); assert.deepEqual(await s.locator('#dlg .flere-lag button').allTextContents(), ['Sol', 'Mål', 'Møbler', 'Smart', 'Annet']);
  await s.click('#dlg >> text=Mål'); assert.equal(await s.getAttribute('#dlg .lagknapp:has-text("Mål")', 'aria-pressed'), 'true'); assert.equal(await s.evaluate(() => document.activeElement.textContent), 'Mål'); await s.click('#dlg >> text=Ferdig');
  assert.deepEqual(await rad(s), ['El', 'Rør', 'Nett', 'Saker', 'Mål', 'Følg en kurs', 'Flere']); await s.reload(); await s.waitForSelector('.p-gruppe'); assert.ok((await rad(s)).includes('Mål'));
  await s.click('.kart-lag >> text=Mål'); assert.ok(!(await rad(s)).includes('Mål')); assert.equal(await s.locator('.p-maal').count(), 0);
  await s.click('#flere_lag'); await s.click('#flere_varmekart'); await s.waitForSelector('.kart.varme'); assert.equal(await s.locator('#varmekart').count(), 1); await s.click('#varmekart'); await s.waitForSelector('#flere_lag'); await s.context().close();
});

test('3D ligger under Mer og ikke på Plan, og adressen virker', async () => {
  for (const [valg, mer] of [[PC, '#mer2'], [MOBIL, '#mer']]) {
    const s = await side(valg); assert.equal(await s.locator('#view a[href="#3d"]').count(), 0); assert.equal(await s.locator('#tabs a[href="#3d"]').isVisible(), false); await s.evaluate(() => { SV.apneRom('stue'); }); assert.doesNotMatch(await s.evaluate(() => document.querySelector('.kart').outerHTML), /3D/);
    await s.click(mer); await s.click('.mer-liste a[href="#3d"]'); await s.waitForSelector('.tre-d-hode', { state: 'attached' }); await s.context().close();
  }
});

test('Hjem: hvor mye vi vet, regnet av dataene, med lenke til planen', async () => {
  const s = await side(MOBIL, 'oversikt'); const les = () => s.locator('.vet a').evaluateAll((l) => l.map((a) => [a.textContent, a.getAttribute('href')]));
  assert.deepEqual(await les(), [['11 kurser, 6 bekreftet', '#kurser'], ['8 stikk, 4 lys og 1 bryter er lagt inn', '#plan'], ['2 elektriske punkter har ukjent kurs', '#rom'], ['4 ledninger og 5 rør på planen: 5 sett, 4 antatt', '#plan']]);
  await s.evaluate(() => { const S = SV.S; for (const k of Object.keys(S.meta)) if (k.startsWith('foring-')) SV.remove('meta', k); for (const k of Object.keys(S.punkter)) if (!['p6', 'p4'].includes(k)) SV.remove('punkter', k); for (const k of Object.keys(S.kurser)) if (k !== 'k5') SV.remove('kurser', k); SV.render(); });
  assert.deepEqual((await les()).map((x) => x[0]), ['1 kurs, ingen bekreftet', '1 stikk og 1 lys er lagt inn', '2 elektriske punkter har ukjent kurs', 'Vi vet ikke hvor rør og ledninger går']);
  await s.evaluate(() => { for (const c of ['punkter', 'kurser']) for (const k of Object.keys(SV.S[c])) SV.remove(c, k); SV.render(); }); assert.deepEqual((await les()).map((x) => x[0]), ['Ingen kurser er lagt inn', 'Ingen stikk, lys eller brytere er lagt inn', 'Vi vet ikke hvor rør og ledninger går']);
  await s.click('.vet a[href="#plan"]'); await s.waitForSelector('.p-gruppe'); await s.context().close();
});

test('ingen feil i konsollen', () => { assert.deepEqual(feil, []); });
