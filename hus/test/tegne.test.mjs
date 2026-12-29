/* Valget «Tegne planen selv»: av fra start, og da er tegneverktøyene skjult mens punkter og nettutstyr kan flyttes. Oppdiktet hus. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { tjener, chromium, vokt, MOBIL, PC } from './hjelp.mjs';

let t, b; const feil = [];
before(async () => { t = await tjener(); b = await chromium.launch(); });
after(async () => { await b.close(); await t.stopp(); });
const side = async (valg, hash = 'plan', alt = '', init) => { const c = await b.newContext(valg); if (init) await c.addInitScript(init); const s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '?demo' + alt + '#' + hash); await s.waitForSelector(hash === 'plan' ? '.p-gruppe' : 'body:not(.stengt)'); return s; };
const lagret = (s) => s.evaluate(() => { const S = window.SV.S; return JSON.stringify([S.rom, S.apninger, S.uteplasser, S.meta.bygg, S.plan]); });
const VERKTOY = /Nytt rom|Ny dør eller vindu|Sett mål|Juster målestokken|Høyder og tak|Bilde å tegne etter|Tegn etasjen|Rediger plan|Legg inn rom|Tegn vinduer|Til tegningen|Ny flate|Ny trapp/;
const tekst = (s) => s.evaluate(() => document.body.innerText);
const dra = async (s, x, y, dx, dy) => { await s.mouse.move(x, y); await s.mouse.down(); await s.mouse.move(x + dx / 2, y + dy / 2, { steps: 4 }); await s.mouse.move(x + dx, y + dy, { steps: 4 }); await s.mouse.up(); await s.waitForTimeout(80); };
const alleSider = ['oversikt', 'plan', 'rom', 'kurser', 'nett', 'nett/runde', 'saker', 'vedlikehold', 'kartlegg', '3d', 'utskrift', 'sol', 'smart', 'vann', 'dokumenter'];

for (const [navn, valg] of [['mobil', MOBIL], ['PC', PC]]) test(`av (${navn}): ingen side viser eller nevner et skjult verktøy`, async () => {
  const s = await side(valg);
  for (const v of alleSider) { await s.evaluate((x) => { location.hash = x; }, v); await s.waitForTimeout(120); assert.doesNotMatch(await tekst(s), VERKTOY, v); }
  await s.evaluate(() => { location.hash = 'plan'; }); await s.waitForSelector('.p-gruppe');
  for (const e of await s.locator('.kart .segment button').allInnerTexts()) { await s.evaluate((n) => { [...document.querySelectorAll('.kart .segment button')].find((x) => x.innerText === n).click(); }, e); await s.waitForTimeout(60); assert.doesNotMatch(await tekst(s), VERKTOY, e); }
  await s.evaluate(() => { SV.apneRom('stue'); }); await s.waitForSelector('.ark-hode >> text=Stue'); assert.doesNotMatch(await tekst(s), VERKTOY);
  await s.evaluate(() => { SV.planRediger(); }); await s.waitForSelector('.kart.red'); assert.doesNotMatch(await tekst(s), VERKTOY); assert.doesNotMatch(await tekst(s), /[Mm]øbl/);
  await s.context().close();
});

test('av: uten rom står det hva som kommer, og veien til valget', async () => {
  const s = await side(MOBIL, 'oversikt');
  await s.evaluate(() => { const q = JSON.parse(localStorage.getItem('hus-demo-v1')); q.rader = {}; q.logg = []; localStorage.setItem('hus-demo-v1', JSON.stringify(q)); }); await s.reload(); await s.waitForSelector('text=Kom i gang');
  for (const v of alleSider) { await s.evaluate((x) => { location.hash = x; }, v); await s.waitForTimeout(120); assert.doesNotMatch(await tekst(s), VERKTOY, v); }
  await s.evaluate(() => { location.hash = 'plan'; }); await s.click('text=Til Innstillinger'); await s.waitForFunction(() => document.activeElement.id === 'valg_tegne_paa');
  await s.click('#valg_tegne_paa'); await s.evaluate(() => { location.hash = 'plan'; }); await s.click('text=Legg inn rom'); await s.waitForSelector('#f_navn'); await s.context().close();
});

test('av: «Flytt ting» flytter et punkt og nettutstyr, men ikke rom, vegger, dører eller vinduer', async () => {
  const s = await side(PC); await s.click('.segment >> text=1. etasje'); await s.click('text=Flytt ting'); const foer = await lagret(s);
  assert.equal(await s.locator('[data-vegg],[data-apngrep],[data-hjorne]').count(), 0);
  const r = await s.locator('.p-gruppe[data-rom=stue] .p-rom').boundingBox();
  await s.evaluate(() => { SV.apneRom('stue'); }); await s.waitForTimeout(200); assert.equal(await s.locator('[data-vegg],[data-apngrep],[data-hjorne]').count(), 0);
  /* rutenett av drag over hele rommet, også på veggene og vinduene */
  for (const [x, y] of [[0, 0.5], [1, 0.5], [0.5, 0], [0.5, 1], [0.98, 0.98], [0.3, 0.6]]) { await s.evaluate(() => { document.activeElement.blur(); }); const el = await s.evaluate(([a, c]) => !!document.elementFromPoint(a, c)?.closest('[data-ting]'), [r.x + r.width * x, r.y + r.height * y]); if (!el) await dra(s, r.x + r.width * x, r.y + r.height * y, 30, 20); }
  assert.equal(await lagret(s), foer); assert.equal(await s.evaluate(() => SV.ui.plan.apning || SV.ui.plan.vegg || ''), '');
  await s.keyboard.press('0');
  await s.evaluate(() => { SV.ui.plan.lag.nett = true; SV.ui.plan.valgt = null; SV.render(); }); await s.waitForTimeout(400);
  for (const c of ['punkter', 'nett']) {
    const id = await s.evaluate((k) => { const st = SV.ui.plan; return [...document.querySelectorAll(`.p-etasje:not(.p-gammel) [data-ting="${k}"]`)].map((e) => e.dataset.id).find((i) => SV.S[k][i].pos && SV.S.rom[SV.S[k][i].romId].etasje === st.etasje); }, c); assert.ok(id, c);
    const q = await s.locator(`[data-ting="${c}"][data-id="${id}"]`).boundingBox(), a = await s.evaluate(([k, i]) => JSON.stringify(SV.S[k][i].pos), [c, id]); await dra(s, q.x + q.width / 2, q.y + q.height / 2, 14, 12);
    assert.notEqual(await s.evaluate(([k, i]) => JSON.stringify(SV.S[k][i].pos), [c, id]), a, c + ' ble ikke flyttet');
  }
  assert.equal(await lagret(s), foer); await s.context().close();
});

test('av: veggen kan fortsatt få materiale, fra rommet i kartet', async () => {
  const s = await side(MOBIL); await s.evaluate(() => { SV.apneRom('stue'); }); await s.waitForSelector('[id^=veggrad_]');
  await s.evaluate(() => { document.querySelector('[id^=veggrad_]').click(); }); await s.waitForSelector('text=Hva er den laget av?'); assert.ok(await s.locator('.p-veggvalgt').count());
  await s.click('.ark-hode [aria-label=Lukk]'); await s.waitForSelector('.ark-hode >> text=Stue'); assert.equal(await s.locator('.p-veggvalgt').count(), 0); await s.context().close();
});

test('valget huskes, og på er alt som før', async () => {
  const s = await side(PC, 'innstillinger'); assert.equal(await s.getAttribute('#valg_tegne_av', 'aria-pressed'), 'true'); await s.click('#valg_tegne_paa'); await s.reload(); await s.waitForSelector('#valg_tegne_paa[aria-pressed=true]');
  await s.evaluate(() => { location.hash = 'plan'; }); await s.click('text=Rediger plan'); for (const x of ['Nytt rom', 'Juster målestokken', 'Høyder og tak', 'Ny dør eller vindu', 'Bilde å tegne etter']) assert.ok(await s.locator('text=' + x).count(), x);
  await s.evaluate(() => { SV.apneRom('stue'); }); await s.waitForSelector('[data-vegg]'); await s.context().close();
});

test('møblene er av på kartet fra start, også der de var på før, og valget huskes', async () => {
  const s = await side(PC, 'plan', '', () => { if (!localStorage.getItem('hus-kart')) localStorage.setItem('hus-kart', JSON.stringify({ lag: { el: true, mobler: true }, mobler: true })); });
  assert.equal(await s.evaluate(() => SV.ui.plan.lag.mobler), false); assert.equal(await s.locator('.p-mobel').count(), 0);
  await s.click('#flere_lag'); await s.click('#dlg .lagknapp:has-text("øbler")'); await s.click('#dlg >> text=Ferdig'); await s.waitForSelector('.p-mobel', { state: 'attached' }); await s.reload(); await s.waitForSelector('.p-gruppe'); assert.equal(await s.evaluate(() => SV.ui.plan.lag.mobler), true); await s.context().close();
});

test('ingen feil i konsollen', () => { assert.deepEqual(feil, []); });
