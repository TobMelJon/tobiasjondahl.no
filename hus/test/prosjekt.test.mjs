/* Prosjekt: ombygging med bilder før veggen lukkes. Alt er oppdiktet. Kjøres med: node --test hus/test/prosjekt.test.mjs */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { tjener, chromium, MOBIL, vokt } from './hjelp.mjs';

let t, b; const feil = [], png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64'), fil = (n) => ({ name: n + '.png', mimeType: 'image/png', buffer: png });
before(async () => { t = await tjener(); b = await chromium.launch(); });
after(async () => { await b.close(); t.stopp(); assert.deepEqual(feil, []); });
async function side(vei = 'prosjekt') { const c = await b.newContext(MOBIL), s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '?demo#' + vei); return { c, s, dok: () => s.evaluate(() => Object.values(window.SV.S.dokumenter).filter((d) => d.prosjektId)), pr: () => s.evaluate(() => Object.entries(window.SV.S.meta).filter(([k]) => k.startsWith('prosjekt-'))) }; }
async function nytt(s) { await s.click('.empty >> text=Nytt prosjekt'); await s.fill('#pr_navn', 'Nytt kjøkken'); await s.click('#dlg .btn:text-is("Kjøkken")'); await s.click('#dlg button[type=submit]'); await s.waitForSelector('h1:text-is("Nytt kjøkken")'); }
const ta = async (s, hvor, ...navn) => { const [v] = await Promise.all([s.waitForEvent('filechooser'), s.click(hvor)]); await v.setFiles(navn.map(fil)); };

test('fra tomt til bilde bak veggen: flate, mål på bildet, og det samme på rommet etterpå', async () => {
  const { c, s, dok, pr } = await side(); await nytt(s); const [[id, p]] = await pr(); assert.equal(p.status, 'pågår'); assert.equal(p.romIder.length, 1); assert.equal(await s.evaluate(() => location.hash), '#prosjekt/' + id.slice(9));
  await s.click('.pr-flater >> text=Høyre vegg'); await ta(s, '.pr-lukkes >> text=Ta bilde: høyre vegg', 'a'); await s.waitForSelector('h2:text-is("Hva ligger bak?")'); await s.click('text=Hopp over'); await s.waitForSelector('.pr-flate h4:text-is("Høyre vegg")'); const [d] = await dok(); assert.deepEqual([d.fase, d.flate, d.prosjektId, d.romId], ['åpen', 'Høyre vegg', id, p.romIder[0]]); await s.waitForSelector('text=1 bilde mangler mål');
  await s.click('.pr-bilde button'); await s.fill('#pr_bak', 'Kabel til komfyren, 42 cm fra hjørnet'); await s.click('#dlg button[type=submit]'); await s.waitForSelector('figcaption:text-is("Kabel til komfyren, 42 cm fra hjørnet")'); assert.equal(await s.locator('text=mangler mål').count(), 0);
  await s.click('text=Ark til håndverker: Kjøkken'); await s.click('text=← Kjøkken'); await s.waitForSelector('.ark-kropp h3:text-is("Bak veggene")', { state: 'attached' }); assert.ok(await s.locator('.ark-kropp >> text=42 cm fra hjørnet').count());
  await s.evaluate(() => { location.hash = 'oversikt'; }); await s.waitForSelector('.hjem >> text=Ta bilder før veggen lukkes'); assert.match(await s.evaluate(() => window.SV.eksport.map((f) => f(window.SV.S)).flat().join('\n')), /Bak veggen, høyre vegg: Kabel til komfyren/); await c.close();
});
test('flere bilder på en gang, og huskelista per fag: hak av, del og angre', async () => {
  const { c, s, dok, pr } = await side(); await nytt(s); await ta(s, '.pr-to >> text=Bilde >> nth=0', 'a', 'b', 'c'); await s.waitForSelector('text=3 bilder er lagret'); assert.equal((await dok()).filter((d) => d.fase === 'før').length, 3);
  await s.click('.sak-bunn >> text=Husk dette'); await s.fill('#pr_husk', 'Eget uttak til ovnen'); await s.click('text=Lagre, og skriv en til'); await s.click('#dlg .btn:text-is("Rørlegger")'); await s.fill('#pr_husk', 'Kran til oppvaskmaskinen'); await s.click('#dlg button[type=submit]'); assert.equal(await s.locator('.pr-liste').count(), 2);
  await s.evaluate(() => { navigator.share = async (x) => { window.delt = x.text; }; }); await s.click('.pr-liste >> nth=0 >> text=Del'); assert.equal(await s.evaluate(() => window.delt), 'Nytt kjøkken: elektriker\nRom: Kjøkken\n- Eget uttak til ovnen');
  await s.click('.pr-liste >> nth=0 >> input'); await s.waitForSelector('.pr-liste >> nth=0 >> text=Alt er gjort'); await s.click('.pr-liste >> nth=1 >> text=Fjern'); await s.waitForFunction(() => document.querySelectorAll('.pr-liste').length === 1); await s.click('#toast >> text=Angre'); await s.waitForFunction(() => document.querySelectorAll('.pr-liste').length === 2); assert.equal((await pr())[0][1].liste.length, 2); await c.close();
});
test('slettet prosjekt lar bildene ligge, en leser ser ingen knapper, og uten prosjekt er Hjem som før', async () => {
  const { c, s, dok, pr } = await side(); await nytt(s); await ta(s, '.pr-lukkes >> text=Ta bilde', 'a'); await s.click('text=Hopp over'); await s.waitForSelector('.pr-flate'); await s.evaluate(() => { window.SV.ui.readOnly = true; window.SV.render(); }); assert.deepEqual(await s.locator('#view button').evaluateAll((l) => l.map((x) => x.textContent.trim()).filter((x) => x && !/^Ark til/.test(x))), []);
  await s.evaluate(() => { window.SV.ui.readOnly = false; window.SV.render(); }); await s.click('text=Slett prosjektet'); await s.click('text=Trykk igjen for å slette'); await s.waitForSelector('text=Bygger du om?'); assert.equal((await pr()).length, 0); assert.equal((await dok()).length, 1); await s.evaluate(() => { location.hash = 'oversikt'; }); await s.waitForSelector('.hurtig'); assert.equal(await s.locator('.hjem h2:text-is("Prosjekt")').count(), 0); await c.close();
});

/* Opplastingen styres her, så vi kan stoppe den midt i */
const styr = (s, hva) => s.evaluate((x) => { window.svar = x; if (window.styrt) return; window.styrt = true; const p = window.SV.apiProve(), ekte = p.lastOpp.bind(p); p.lastOpp = async (...a) => { window.forsok = (window.forsok || 0) + 1; if (window.svar === 'heng') await new Promise(() => {}); if (window.svar === 'nett') throw Object.assign(new Error('Ingen kontakt.'), { kode: 'nett' }); if (window.svar === 'full') throw new Error('Lageret er fullt.'); return ekte(...a); }; }, hva);
test('bildet ligger trygt på telefonen før det sendes: appen lukkes midt i opplastingen, og bildet er der og sendes etterpå', async () => {
  const { c, s, dok } = await side(); await nytt(s); await styr(s, 'heng'); await ta(s, '.sak-bunn >> text=Bilde av vegg', 'a'); await s.waitForSelector('text=Hva ligger bak?'); await s.fill('#pr_bak', 'Rør 30 cm fra hjørnet'); await s.click('#dlg button[type=submit]'); await s.waitForSelector('.fil-merke:text-is("Sender …")');
  const boks = async (x) => s.locator(x).boundingBox(), a = await boks('#toast'), k = await boks('.sak-bunn'); assert.ok(a.y + a.height <= k.y, 'beskjeden ligger over knappene');
  await s.reload(); await s.waitForSelector('figcaption:text-is("Rør 30 cm fra hjørnet")'); await s.waitForSelector('.pr-bilde img'); await s.waitForFunction(() => !document.querySelector('.fil-merke')); assert.equal((await dok()).length, 1); await c.close();
});
test('uten nett og ved feil på serveren: bildet er merket, beskjeden er sann, og det sendes når det går', async () => {
  const { c, s, dok } = await side(); await nytt(s); await styr(s, 'nett'); await ta(s, '.pr-to >> text=Bilde >> nth=0', 'a'); await s.waitForSelector('#toast >> text=Bildet er husket, og sendes når nettet er tilbake'); await s.waitForSelector('.fil-merke:text-is("Venter på nett")'); await s.waitForSelector('text=1 bilde ikke sendt');
  await styr(s, 'full'); await s.evaluate(() => dispatchEvent(new Event('online'))); await s.waitForSelector('.fil-merke:text-is("Ikke sendt ennå")'); assert.equal((await dok()).length, 1); await s.waitForTimeout(300); await styr(s, 'ok'); await s.evaluate(() => dispatchEvent(new Event('online'))); await s.waitForSelector('#toast >> text=sendt og trygt lagret'); assert.equal(await s.locator('.fil-merke').count(), 0); await c.close();
});

test('noen andre åpner appen når det haster: ikke skrevet ned gir det som er kjent, aldri et skjema', async () => {
  const { c, s } = await side('oversikt'); await s.waitForSelector('.haster'); await s.evaluate(() => { window.SV.write('meta', 'nod', {}); window.SV.write('punkter', 'sk', { navn: 'Hovedkran', type: 'Vann', romId: 'bod' }); window.SV.render(); });
  await s.click('.haster >> text=Slå av strømmen'); await s.waitForSelector('#dlg >> text=Kjellergangen'); assert.equal(await s.locator('#dlg input, #dlg textarea').count(), 0); await s.click('#dlg >> text=Lukk'); await s.click('.haster >> text=Stopp vannet'); await s.waitForSelector('#dlg li >> text=Bod'); await s.click('#dlg >> text=Vis i kartet'); await s.waitForSelector('.ting-kort >> text=Hovedkran');
  await s.evaluate(() => { window.SV.remove('punkter', 'sk'); window.SV.ui.readOnly = true; location.hash = 'oversikt'; }); await s.click('.haster >> text=Stopp vannet'); await s.waitForSelector('#dlg >> text=Det er ikke skrevet ned hvor vannet stenges'); assert.equal(await s.locator('#dlg .btn').count(), 1); await s.click('#dlg >> text=Lukk'); await s.waitForSelector('.nod >> text=Spør en som bor her'); await c.close();
});
test('Hjem før noe er begynt: ett måltall, ingen tomme striper, og prosjekt foreslås én gang', async () => {
  const { c, s, pr } = await side('oversikt'); await s.waitForSelector('.hurtig'); await s.evaluate(() => { const V = window.SV, S = V.S; for (const k of Object.keys(S.kurser)) V.write('kurser', k, { ...S.kurser[k], status: 'antatt', testet: undefined }); for (const k of Object.keys(S.punkter)) V.write('punkter', k, { ...S.punkter[k], kursId: '', bekreftet: false }); V.render(); });
  await s.waitForSelector('text=Eller begynn med sikringsrunden'); assert.equal(await s.locator('#runde_kort').count(), 0); assert.equal(await s.locator('.hjem .bar').count(), 0); await s.click('.pr-forslag >> text=Lag prosjekt'); assert.equal(await s.locator('#dlg [aria-pressed=true]').count(), 1); await s.click('#dlg >> text=Lukk'); await s.click('.pr-forslag >> text=Ikke nå'); await s.waitForFunction(() => !document.querySelector('.pr-forslag')); await s.reload(); await s.waitForSelector('.hurtig'); assert.equal(await s.locator('.pr-forslag').count(), 0); assert.equal((await pr()).length, 0); await c.close();
});
