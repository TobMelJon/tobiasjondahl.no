/* Etasjekartet: kameraet, søket, kursene og arket. Kjøres med: node --test hus/test/kart.test.mjs */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { tjener, chromium, MOBIL, PC, vokt } from './hjelp.mjs';

let t, b; const feil = [];
before(async () => { t = await tjener(); b = await chromium.launch(); });
after(async () => { await b.close(); t.stopp(); assert.deepEqual(feil, []); });
const side = async (valg) => { const c = await b.newContext(valg), s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '?demo#plan'); await s.waitForSelector('.p-gruppe'); await s.click('.segment >> text=1. etasje'); return s; };
const boks = (s) => s.evaluate(() => document.querySelector('.planark').getAttribute('viewBox').split(' ').map(Number));
const rom = (s, id) => s.locator(`.p-gruppe[data-rom=${id}] .p-rom`).boundingBox();

test('tegningen fyller skjermen, og siden kan ikke rulle', async () => {
  for (const valg of [MOBIL, PC]) {
    const s = await side(valg), m = await s.evaluate(() => { const k = document.querySelector('.planark').getBoundingClientRect(); return { k: k.width * k.height / (innerWidth * innerHeight), rull: document.documentElement.scrollHeight - innerHeight, bredde: document.documentElement.scrollWidth - innerWidth }; });
    assert.ok(m.k > 0.6, 'kartet dekker ' + m.k); assert.ok(m.rull <= 0 && m.bredde <= 0, JSON.stringify(m));
  }
});

test('dra, hjul og knapper flytter og zoomer, og huset kan hentes fram igjen', async () => {
  const s = await side(PC), a = await boks(s);
  await s.mouse.move(500, 400); await s.mouse.down(); await s.mouse.move(560, 440, { steps: 4 }); await s.mouse.up(); const c = await boks(s); assert.ok(c[0] < a[0] - 10 && c[1] < a[1] - 10); assert.equal(await s.locator('.p-gruppe.valgt').count(), 0, 'å dra kartet velger ikke et rom');
  await s.mouse.wheel(0, -200); await s.waitForTimeout(200); assert.ok((await boks(s))[2] < c[2] * 0.8);
  await s.click('[aria-label="Vis hele etasjen"]'); assert.deepEqual((await boks(s)).map(Math.round), a.map(Math.round));
});

test('to fingre kniper der de holder', async () => {
  const s = await side(MOBIL), c = await s.context().newCDPSession(s), f = (x, y, id) => ({ x, y, id }), midt = await s.evaluate(() => { const m = document.querySelector('.planark').getScreenCTM(); return [(195 - m.e) / m.a, (380 - m.f) / m.a, m.a]; });
  await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [f(165, 380, 0), f(225, 380, 1)] });
  for (const d of [40, 60, 90]) await c.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [f(195 - d, 380, 0), f(195 + d, 380, 1)] });
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await s.waitForTimeout(200);
  const e = await s.evaluate(() => { const m = document.querySelector('.planark').getScreenCTM(); return [(195 - m.e) / m.a, (380 - m.f) / m.a, m.a]; });
  assert.ok(e[2] / midt[2] > 2.7 && e[2] / midt[2] < 3.3, 'zoom ' + e[2] / midt[2]); assert.ok(Math.abs(e[0] - midt[0]) < 3 && Math.abs(e[1] - midt[1]) < 3); assert.equal(await s.evaluate(() => window.SV.ui.laas), false);
});

test('søk finner rom, punkt og kurs, og flyr dit', async () => {
  const s = await side(MOBIL); await s.fill('#plan_sok', 'panel'); await s.press('#plan_sok', 'Enter');
  assert.equal(await s.locator('.segment [aria-pressed=true]').textContent(), '2. etasje'); await s.waitForSelector('.ting-kort >> text=Panelovn');
  const p = await s.locator('.p-punkt.valgt circle:not(.p-puls)').boundingBox(), ark = await s.locator('.kart-ark').boundingBox(); assert.ok(p.x > 0 && p.x < 390 && p.y > 180 && p.y < ark.y, 'punktet synes over arket: ' + JSON.stringify([p, ark]));
  await s.fill('#plan_sok', 'finnes ikke'); await s.waitForSelector('text=Fant ikke');
});

test('en valgt kurs lyser opp og resten trer tilbake', async () => {
  const s = await side(PC); await s.click('text=Følg en kurs'); await s.click('.ark-rad:has-text("Kurs 03")');
  const r = await s.evaluate(() => { const { S } = window.SV; return [...document.querySelectorAll('.p-punkt')].every((x) => x.classList.contains('av') === (S.punkter[x.dataset.id].kursId !== window.SV.ui.plan.kurs)); }); assert.ok(r); assert.ok(await s.locator('.p-punkt.paa').count() > 1); assert.ok(await s.locator('.et-treff').count() > 0);
  await s.click('.kursknapp'); assert.equal(await s.locator('.p-punkt.av').count(), 0);
});

test('rom: arket kommer opp, rommet blir synlig over det, og kartet går tilbake', async () => {
  const s = await side(MOBIL), a = await boks(s), r0 = await rom(s, 'stue'); await s.touchscreen.tap(r0.x + 60, r0.y + r0.height - 70);
  await s.waitForSelector('.kart[data-ark=halv] .ark-hode >> text=Stue'); await s.waitForTimeout(300); const r = await rom(s, 'stue'), ark = await s.locator('.kart-ark').boundingBox(); assert.ok(r.y + r.height <= ark.y + 1, 'rommet ligger over arket');
  await s.click('.ark-hode [aria-label=Lukk]'); assert.deepEqual((await boks(s)).map(Math.round), a.map(Math.round));
  await s.click('.lagknapp >> text=Mål'); assert.ok(await s.locator('.p-maal').count() > 4); await s.reload(); await s.waitForSelector('.p-maal', { state: 'attached' });
});
