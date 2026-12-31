/* Etasjekartet: kameraet, søket, kursene og arket. Kjøres med: node --test hus/test/kart.test.mjs */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { tjener, chromium, MOBIL, PC, vokt } from './hjelp.mjs';

let t, b; const feil = [];
before(async () => { t = await tjener(); b = await chromium.launch(); });
after(async () => { await b.close(); t.stopp(); assert.deepEqual(feil, []); });
/* alt: med det som er skjult i SV.AV */
const side = async (valg, alt = '') => { const c = await b.newContext(valg), s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '?demo&tegne=paa' + alt + '#plan'); await s.waitForSelector('.p-gruppe'); await s.click('.segment >> text=1. etasje'); return s; };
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
  await s.click('#flere_lag'); await s.click('#dlg .lagknapp >> text=Mål'); await s.click('#dlg >> text=Ferdig'); assert.ok(await s.locator('.p-maal').count() > 4); await s.reload(); await s.waitForSelector('.p-maal', { state: 'attached' });
});

const plan = (s, ...ider) => s.evaluate((l) => l.map((i) => { const p = window.SV.S.rom[i].plan; return [p.x, p.y, p.b, p.d]; }), ider);
const midt = async (s, sel) => { const q = await s.locator(sel).boundingBox(); return [q.x + q.width / 2, q.y + q.height / 2]; };
const drag = async (s, sel, dx, dy) => { const [x, y] = await midt(s, sel); await s.mouse.move(x, y); await s.mouse.down(); await s.mouse.move(x + dx / 2, y + dy / 2, { steps: 3 }); await s.mouse.move(x + dx, y + dy, { steps: 3 }); await s.mouse.up(); };
const perMeter = (s) => s.evaluate(() => 40 * document.querySelector('.planark').getScreenCTM().a);

test('en vegg dras: rommene på begge sider, døra i den og punktene følger, og alt angres i ett', async () => {
  const s = await side(PC); await s.click('text=Rediger plan'); await s.click('.p-gruppe[data-rom=stue] .p-rom'); const foer = await s.evaluate(() => JSON.stringify([window.SV.S.rom, window.SV.S.apninger, window.SV.S.punkter])), m = await perMeter(s), sted = (id) => s.evaluate((i) => { const p = window.SV.sted({ ...window.SV.S.punkter[i] }); return [p.x, p.y].map((v) => Math.round(v * 100) / 100); }, id);
  const stueDor = await s.evaluate(() => Object.entries(window.SV.S.apninger).filter(([, a]) => a.etasje === '1. etasje' && a.y1 === 3.5 && a.y2 === 3.5).map(([i]) => i)), pkt = await s.evaluate(() => Object.keys(window.SV.S.punkter).find((i) => window.SV.S.punkter[i].romId === 'stue' && window.SV.sted(window.SV.S.punkter[i]).y > 5)), p0 = await sted(pkt); assert.ok(stueDor.length);
  await drag(s, '.p-grep[data-vegg="0"]', 0, -0.5 * m); assert.deepEqual(await plan(s, 'stue', 'kjokken', 'gang'), [[0, 3, 10, 5], [0, 0, 4, 3], [4, 0, 2.5, 3]]);
  assert.deepEqual(await s.evaluate((l) => l.map((i) => window.SV.S.apninger[i].y1), stueDor), stueDor.map(() => 3)); const p1 = await sted(pkt); assert.ok(Math.abs(p1[0] - p0[0]) < 0.02 && Math.abs(p1[1] - p0[1]) < 0.02, 'punktet står stille på arket');
  await s.click('#kart_angre'); assert.equal(await s.evaluate(() => JSON.stringify([window.SV.S.rom, window.SV.S.apninger, window.SV.S.punkter])), foer);
  await s.click('#kart_gjorom'); assert.equal((await plan(s, 'kjokken'))[0][3], 3); await s.keyboard.press('Control+z'); assert.equal((await plan(s, 'kjokken'))[0][3], 3.5);
  await s.locator('.p-grep[data-vegg="0"]').focus(); await s.keyboard.press('ArrowDown'); assert.equal((await plan(s, 'kjokken'))[0][3], 3.55, 'piltasten flytter 5 cm');
  await drag(s, '.p-grep[data-vegg="0"]', 0, -9 * m); assert.equal((await plan(s, 'kjokken'))[0][3], 0.4, 'rommet kan ikke dras bort');
});

test('dør: trykk på veggen, dra den, snu den og slett den', async () => {
  const s = await side(PC); await s.click('text=Rediger plan'); await s.click('.p-gruppe[data-rom=bad] .p-rom', { position: { x: 110, y: 110 } }); await s.click('.verktoy >> text=Dør'); const r = await rom(s, 'bad'), m = await perMeter(s);
  await s.mouse.click(r.x + 2 * m, r.y + r.height + 3); const a = () => s.evaluate(() => { const i = window.SV.ui.plan.apning; return i ? window.SV.S.apninger[i] : null; }); let d = await a(); assert.deepEqual([d.type, d.y1, d.y2, Math.round((d.x2 - d.x1) * 100)], ['dør', 5, 5, 90]);
  const x = d.x1; await drag(s, '.p-grep[data-apngrep=m]', -m, 0); d = await a(); assert.ok(Math.abs(d.x1 - x + 1) < 0.08, 'flyttet ' + (d.x1 - x)); await drag(s, '.p-grep[data-apngrep="2"]', 0.3 * m, 0); assert.ok(Math.abs((d = await a()).x2 - d.x1 - 1.2) < 0.08);
  await s.click('text=Slå andre veien'); const f = (await a()).slar; assert.ok(['minus', 'pluss'].includes(f)); await s.click('text=Slå andre veien'); assert.notEqual((await a()).slar, f); assert.equal(await s.locator('.p-apning.dor .p-slag:not(.antatt)').count(), 1);
  const n = await s.evaluate(() => Object.keys(window.SV.S.apninger).length); await s.click('.ark-acts >> text=Slett'); await s.click('#toast button'); assert.equal(await s.evaluate(() => Object.keys(window.SV.S.apninger).length), n);
});

test('nytt rom med mål i ett skjema, inntil det valgte', async () => {
  const s = await side(MOBIL); await s.click('text=Rediger plan'); const r = await rom(s, 'bad'); await s.touchscreen.tap(r.x + 20, r.y + r.height - 25); await s.waitForSelector('.ark-hode >> text=Bad'); await s.evaluate(() => { window.SV.ui.plan.ark = 'halv'; window.SV.render(); }); await s.click('text=Nytt rom ved siden av');
  await s.fill('#f_navn', 'Prøverom'); await s.fill('#f_b', '2'); await s.click('#dlg .btn.primary'); await s.waitForSelector('text=Skriv begge målene'); await s.fill('#f_d', '1,5'); await s.click('#dlg .btn.primary'); assert.deepEqual(await s.evaluate(() => { const q = Object.values(window.SV.S.rom).find((x) => x.navn === 'Prøverom').plan; return [q.x, q.y, q.b, q.d]; }), [10, 0, 2, 1.5]);
});

test('angre rører ikke felt som er endret etterpå', async () => {
  const s = await side(PC); const g = await s.evaluate(() => { const { S, write, clone } = window.SV; return write('rom', 'stue', { ...clone(S.rom.stue), navn: 'Storstue', notat: 'a' }); }); await s.waitForTimeout(50);
  await s.evaluate(() => { const { S, write, clone } = window.SV; write('rom', 'stue', { ...clone(S.rom.stue), notat: 'fra en annen' }); }); await s.waitForTimeout(50); await s.evaluate((x) => window.SV.steg.bak(x), g); assert.deepEqual(await s.evaluate(() => [window.SV.S.rom.stue.navn, window.SV.S.rom.stue.notat]), ['Stue', 'fra en annen']); await s.waitForSelector('text=er ikke rørt');
});

test('et skjema som lukkes uten å lagre, kan hentes tilbake med det du skrev', async () => {
  const s = await side(PC); await s.evaluate(() => window.SV.redigerPunkt(null, { romId: 'stue' })); await s.keyboard.press('Escape'); assert.equal(await s.locator('#toast[data-on=knapp]').count(), 0, 'ingenting skrevet, ingen melding');
  await s.evaluate(() => window.SV.redigerPunkt(null, { romId: 'stue' })); await s.fill('#f_navn', 'Stikk bak sofaen'); await s.keyboard.press('Escape'); await s.click('#toast >> text=Hent tilbake'); assert.equal(await s.inputValue('#f_navn'), 'Stikk bak sofaen'); assert.equal(await s.inputValue('#f_romId'), 'stue');
  await s.click('#dlg .btn.primary'); assert.ok(await s.evaluate(() => Object.values(window.SV.S.punkter).some((p) => p.navn === 'Stikk bak sofaen'))); assert.equal(await s.locator('#toast[data-on=knapp]').count(), 0);
});

test('kartlegging: kursen du brukte sist, er ett trykk unna på neste punkt', async () => {
  const s = await side(MOBIL); await s.evaluate(() => { location.hash = 'kartlegg/bad'; }); await s.waitForSelector('.kl-rom-gulv'); const r = await s.locator('.kl-rom-gulv').boundingBox(), siste = () => s.evaluate(() => Object.values(window.SV.S.punkter).filter((p) => p.romId === 'bad' && p.type === 'Bryter').map((p) => p.kursId));
  await s.touchscreen.tap(r.x + 40, r.y + 60); await s.click('.kl-type:has-text("Bryter")'); await s.selectOption('#kl_kurs', { index: 2 }); const k = (await siste())[0]; assert.ok(k);
  await s.touchscreen.tap(r.x + 60, r.y + 150); await s.click('.kl-type:has-text("Bryter")'); await s.click('.kl-kurs >> nth=0'); assert.deepEqual(await siste(), [k, k]);
  await s.click('#kl_angre'); assert.deepEqual(await siste(), [k, '']); await s.click('#kl_gjorom'); assert.deepEqual(await siste(), [k, k]);
});

test('El og Rom: en sikring viser hva som henger på den, og veien til kartet', async () => {
  const c = await b.newContext(MOBIL), s = await c.newPage(), feil = vokt(s);
  await s.goto(t.url + '?demo#kurser'); await s.click('.skinne .sikring >> nth=1');
  await s.waitForSelector('.kursark >> text=Alt på samtidig'); await s.click('.kursark >> text=Vis i kartet');
  await s.waitForSelector('.p-punkt'); assert.equal(await s.evaluate(() => location.hash), '#plan'); assert.match(await s.title(), /^Plan/); assert.ok(await s.evaluate(() => window.SV.ui.plan.kurs));
  await s.goto(t.url + '?demo#kurser'); await s.click('.kursrad >> nth=2'); await s.click('.kursark >> text=Slå av og test'); await s.click('text=Jeg er klar'); await s.waitForSelector('.kart-top >> text=Slå av kurs 03'); await s.waitForSelector('.pt-toggle');
  await s.goto(t.url + '?demo#rom'); const hode = s.locator('.rom-hode', { hasText: 'Kjøkken' });
  assert.equal(await hode.getAttribute('aria-expanded'), 'false'); await hode.click(); assert.equal(await hode.getAttribute('aria-expanded'), 'true');
  await s.waitForSelector('.romark .rad.medmerke'); assert.deepEqual(feil, []); await c.close();
});

test('40 rom og 400 punkter: kartet åpnes og flyttes uten å regne ut siden på nytt for hver bevegelse', async () => {
  const c = await b.newContext(MOBIL), s = await c.newPage(), feil = vokt(s);
  await s.goto(t.url + '?demo#oversikt'); await s.waitForSelector('.hero');
  await s.evaluate(() => {
    const SV = window.SV, et = ['Kjeller / sokkel', '1. etasje', '2. etasje', 'Loft'], ty = ['Stikk', 'Lys', 'Bryter', 'Vann'];
    for (let i = 0; i < 40; i++) SV.settRad('rom', 'stor' + i, { navn: 'Rom ' + i, etasje: et[i % 4], plan: { x: (Math.floor(i / 4) % 5) * 3.2, y: Math.floor(i / 20) * 4.2 + 20, b: 3, d: 4 } });
    for (let i = 0; i < 400; i++) SV.settRad('punkter', 'sp' + i, { navn: 'Punkt ' + i, type: ty[i % 4], romId: 'stor' + (i % 40), pos: { x: (i * 7 % 10) / 10 + 0.04, y: (i * 3 % 10) / 10 + 0.04 } });
    location.hash = 'plan';
  });
  await s.waitForSelector('.p-gruppe'); await s.click('.segment >> text=1. etasje'); await s.waitForSelector('.p-gruppe[data-rom=stor1]');
  const k = await s.locator('.planark').boundingBox(), x = k.x + k.width / 2, y = k.y + k.height / 2, cdp = await c.newCDPSession(s);
  await s.evaluate(() => { window.LEST = 0; const f = Element.prototype.getBoundingClientRect; Element.prototype.getBoundingClientRect = function () { window.LEST++; return f.call(this); }; });
  const pek = (type, d) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: d == null ? [] : [{ x: x - d, y, id: 0 }, { x: x + d, y, id: 1 }] }), for_ = await boks(s);
  await pek('touchStart', 30); const start = await s.evaluate(() => window.LEST); for (let d = 34; d < 110; d += 4) await pek('touchMove', d);
  assert.equal(await s.evaluate(() => window.LEST), start, 'ingen måling av siden underveis'); await pek('touchEnd'); await s.waitForTimeout(250);
  assert.ok((await boks(s))[2] < for_[2] * 0.6, 'kartet er zoomet inn'); assert.deepEqual(feil, []); await c.close();
});

test('tomt hus: første rom med mål er tegnet med en gang, neste legges ved siden av', async () => {
  const c = await b.newContext(MOBIL), s = await c.newPage(), feil = vokt(s); await s.goto(t.url + '?demo&tegne=paa#oversikt'); await s.waitForSelector('.hero');
  await s.evaluate(() => { const q = JSON.parse(localStorage.getItem('hus-demo-v1')); q.rader = {}; q.logg = []; localStorage.setItem('hus-demo-v1', JSON.stringify(q)); }); await s.reload();
  const nytt = async (navn, b, d) => { await s.fill('#f_navn', navn); await s.fill('#f_b', b); await s.fill('#f_d', d); await s.click('#dlg button:has-text("Lagre")'); await s.waitForFunction((n) => Object.values(window.SV.S.rom).some((r) => r.navn === n), navn); };
  await s.click('button:has-text("Legg inn rom")'); await nytt('Første', '4', '3,5'); await s.waitForSelector('#toast[data-on] >> text=Vis i kartet');
  await s.evaluate(() => { location.hash = 'rom'; }); await s.click('text=Nytt rom'); await nytt('Andre', '3', '3');
  const p = await s.evaluate(() => Object.values(window.SV.S.rom).map((r) => r.plan)); assert.deepEqual([p[0].x, p[0].b, p[0].d], [0, 4, 3.5]); assert.ok(p[1].x >= 4 && p[1].x < 4.5, JSON.stringify(p[1]));
  await s.evaluate(() => { location.hash = 'plan'; }); await s.waitForFunction(() => document.querySelectorAll('.p-gruppe').length === 2); assert.ok(await s.locator('.kart-et').isHidden(), 'ingen etasjeknapper når det bare er én');
  await s.click('text=Rediger plan'); await s.click('.verktoy >> text=Nytt rom'); await s.selectOption('#f_etasje', '2. etasje'); await nytt('Oppe', '4', '3'); await s.waitForSelector('.ark-hode >> text=Oppe');
  assert.deepEqual(await s.evaluate(() => { const o = Object.values(window.SV.S.rom).find((r) => r.navn === 'Oppe'); return [o.etasje, window.SV.ui.plan.etasje]; }), ['2. etasje', '2. etasje']); assert.ok(await s.locator('.kart-et').isVisible()); assert.deepEqual(feil, []); await c.close();
});

test('fra en annen side: kartet viser rommet, punktet eller kursen over arket', async () => {
  const c = await b.newContext(MOBIL), s = await c.newPage(), feil = vokt(s); await s.goto(t.url + '?demo#rom'); await s.waitForSelector('.rom-hode');
  const over = async (sel) => { await s.waitForTimeout(250); const [q, a] = [await s.locator(sel).first().boundingBox(), await s.locator('.kart-ark').boundingBox()]; assert.ok(q.y > 90 && q.y + q.height <= a.y + 1, sel + ' ' + JSON.stringify([q, a])); };
  await s.click('.rom-hode:has-text("Stue")'); await s.click('.romark >> text=Vis i kartet'); await s.waitForSelector('.kart[data-ark=halv]'); await over('.p-gruppe[data-rom=stue] .p-rom');
  const p = await s.evaluate(() => { const SV = window.SV, i = Object.keys(SV.S.punkter).find((k) => SV.S.punkter[k].pos && SV.S.rom[SV.S.punkter[k].romId].etasje === '2. etasje'); location.hash = 'rom'; setTimeout(() => SV.visITegning('punkter', i), 50); return i; }); await s.waitForSelector(`.p-punkt[data-id="${p}"]`); await over(`.p-punkt[data-id="${p}"]`);
  await s.evaluate(() => { location.hash = 'kurser'; }); await s.click('.kursrad >> nth=8 >> .rad-main', { trial: true }); const k = await s.evaluate(() => { const SV = window.SV, p = Object.values(SV.S.punkter).find((q) => q.kursId && SV.S.rom[q.romId].etasje.startsWith('Kjeller')); SV.visITegning('kurser', p.kursId); return SV.ui.plan.etasje; });
  assert.ok(k.startsWith('Kjeller'), k); assert.deepEqual(feil, []); await c.close();
});

test('bilde av et rom og en sak: tas der du står, vises der, og kan åpnes stort', async () => {
  const s = await side(MOBIL), png = { name: 'b.png', mimeType: 'image/png', buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64') };
  const ta = async (knapp) => { const [v] = await Promise.all([s.waitForEvent('filechooser'), s.click(knapp)]); await v.setFiles(png); };
  await s.evaluate(() => window.SV.apneRom('stue')); await ta('.kart-ark >> text=Ta bilde'); await s.click('.kart-ark .ark-bilder button'); await s.waitForSelector('.bildevisning img'); await s.click('.bildevisning >> text=Lukk');
  await s.evaluate(() => { location.hash = 'saker'; }); const [k1, k2] = [await s.locator('#angre').boundingBox(), await s.locator('#gjorom').boundingBox()]; assert.ok(k1.y === k2.y && k2.x > k1.x, 'angre og gjør om ligger ved siden av hverandre'); await s.click('.sak-rad'); await ta('.sak-bunn >> text=Bilde'); await s.waitForSelector('.bildene .ark-bilder img');
  assert.deepEqual(await s.evaluate(() => { const l = Object.values(window.SV.S.dokumenter).filter((d) => d.kategori === 'Bilde' && d.fil); return [l.length, l.filter((d) => d.sakId).length, l.filter((d) => d.romId === 'stue').length]; }), [2, 1, 1]);
});

test('bare med tastatur: rom, Esc, søk og romlista, uten at fokus blir borte', async () => {
  const s = await side(PC), her = () => s.evaluate(() => { const e = document.activeElement; return e.dataset.rom || e.id || e.getAttribute('aria-label') || e.tagName; });
  await s.focus('.p-gruppe[data-rom=stue]'); await s.keyboard.press('Enter'); await s.waitForSelector('.ark-hode >> text=Stue'); await s.keyboard.press('Escape'); assert.equal(await s.evaluate(() => window.SV.ui.plan.valgt), null); assert.equal(await her(), 'stue');
  await s.keyboard.press('/'); assert.equal(await her(), 'plan_sok'); await s.keyboard.type('komfyr'); await s.keyboard.press('Enter'); await s.waitForFunction(() => window.SV.ui.plan.ting || window.SV.ui.plan.kurs); assert.notEqual(await her(), 'BODY');
  await s.evaluate(() => { location.hash = 'rom'; }); await s.waitForSelector('.rom-hode'); const h = s.locator('.rom-hode:has-text("Kjøkken")'); await h.focus(); const id = await her(); await s.keyboard.press('Enter'); assert.equal(await h.getAttribute('aria-expanded'), 'true'); assert.equal(await her(), id);
});

test('nye kurser: neste nummer er fylt ut, og «Neste kurs» fortsetter i samme skap', async () => {
  const s = await side(MOBIL); await s.evaluate(() => { location.hash = 'kurser'; }); await s.click('text=Ny kurs');
  const nr = await s.inputValue('#f_nr'); assert.match(nr, /^\d+$/); await s.fill('#f_navn', 'Prøvekurs'); await s.click('#dlg >> text=Lagre'); await s.click('#toast >> text=Neste kurs');
  assert.equal(Number(await s.inputValue('#f_nr')), Number(nr) + 1); assert.equal(await s.inputValue('#f_navn'), '');
});

test('ingenting blir usynlig: kurs uten skap, ukjent etasje, og kartet åpner ikke på Ute', async () => {
  const s = await side(MOBIL), W = (...a) => s.evaluate((a) => { window.SV.write(...a); window.SV.render(); }, a);
  await W('kurser', 'los', { navn: 'Løs kurs', skapId: 'finnes-ikke' }); await s.evaluate(() => { location.hash = 'kurser'; }); await s.click('.skap:has-text("Uten sikringsskap") .kursrad'); await s.click('#dlg >> text=Rediger'); await s.click('#dlg >> text=Lagre');
  assert.ok(await s.evaluate(() => !!window.SV.S.skap[window.SV.S.kurser.los.skapId])); assert.equal(await s.locator('text=Uten sikringsskap').count(), 0);
  await W('meta', 'bygg', { omriss: { '1. etasje': [[0, 0], null, 'x'] } });
  await W('rom', 'mellom', { navn: 'Mellomrom', etasje: 'Mellometasje', plan: { x: 0, y: 0, b: 3, d: 3 } }); await s.evaluate(() => { for (const [id, r] of Object.entries(window.SV.S.rom)) if (r.etasje === '2. etasje') window.SV.remove('rom', id); window.SV.ui.plan.etasje = 'x'; location.hash = 'plan'; });
  await s.waitForSelector('.p-gruppe'); assert.notEqual(await s.evaluate(() => window.SV.ui.plan.etasje), 'Ute'); await s.click('.segment >> text=Mellometasje'); await s.waitForSelector('.p-gruppe[data-rom=mellom]');
  await s.click('.segment >> text=1. etasje'); await s.waitForSelector('.p-gruppe[data-rom=stue]');
});

test('en side som feiler, sier hva man gjør, og resten virker', async () => {
  const s = await side(MOBIL); await s.evaluate(() => { console.error = () => {}; window.SV.views.sol = () => { throw new Error('prøvefeil'); }; location.hash = 'sol'; });
  await s.waitForSelector('[role=alert] >> text=Siden kunne ikke vises'); await s.click('text=Se siste endringer'); await s.waitForSelector('h1:has-text("Innstillinger")'); await s.click('#bunn a[href="#plan"]'); await s.waitForSelector('.p-gruppe');
});

test('valgene: lenken virker, huskes på enheten, og kan byttes etterpå', async () => {
  const s = await side(MOBIL), les = () => s.evaluate(() => [document.documentElement.dataset.kart, document.documentElement.dataset.farge, location.search]);
  await s.goto(s.url().replace('?demo', '?demo&kart=blaakopi&farge=skog')); await s.waitForSelector('.p-gruppe'); assert.deepEqual(await les(), ['blaakopi', 'skog', '?demo']); await s.reload(); await s.waitForSelector('.p-gruppe'); assert.equal((await les())[0], 'blaakopi');
  await s.click('#flere_lag'); await s.click('#tegnemate'); await s.click('#valg_kart_flat'); assert.equal((await les())[0], 'flat'); await s.click('#dlg >> text=Ferdig'); await s.goto(s.url().replace('?demo', '?demo&kart=tull')); await s.waitForSelector('.p-gruppe'); assert.equal((await les())[0], 'flat');
  await s.evaluate(() => { location.hash = 'innstillinger'; }); await s.click('#valg_farge_blaa'); assert.equal((await les())[1], 'blaa');
});
test('punkter rett i kartet: to trykk per punkt, med kurs, og angre', async () => {
  const s = await side(MOBIL), P = () => s.evaluate(() => Object.values(window.SV.S.punkter).filter((p) => p.romId === 'bad')); await s.evaluate(() => { window.SV.valg.velg('punkt', 'kart'); window.SV.settUt('bad'); }); await s.waitForSelector('.setterpkt'); await s.waitForTimeout(700); const n = (await P()).length;
  const b = await s.locator('.p-gruppe[data-rom=bad] .p-rom').boundingBox(); await s.touchscreen.tap(b.x + b.width / 2, b.y + 4); /* tegningen er snudd: venstre vegg ligger øverst */ await s.selectOption('.pk-kurs select', { index: 1 }); await s.click('.kart-ark .kl-type:has-text("Stikkontakt")');
  let l = await P(); assert.equal(l.length, n + 1); const ny = l.find((p) => p.type === 'Stikkontakt'); assert.ok(ny.pos.x < 0.02 && Math.abs(ny.pos.y - 0.5) < 0.05, JSON.stringify(ny.pos)); assert.ok(ny.kursId);
  await s.touchscreen.tap(b.x + b.width / 2, b.y + b.height * 0.7); await s.click('.kart-ark .kl-type:has-text("Lys")'); assert.equal((await P()).length, n + 2); await s.click('.kart-ark >> text=Angre'); assert.equal((await P()).length, n + 1); await s.click('.kart-ark >> text=Ferdig'); await s.waitForSelector('.ark-hode >> text=Bad');
});
test('rask liste: ti punkter i ett rom, neste rom, og ingenting går tapt når arket lukkes', async () => {
  const s = await side(MOBIL), P = (r) => s.evaluate((r) => Object.values(window.SV.S.punkter).filter((p) => p.romId === r), r); await s.evaluate(() => { window.SV.valg.velg('punkt', 'liste'); window.SV.settUt('gang'); }); const n = (await P('gang')).length;
  for (let i = 0; i < 6; i++) await s.click('#pk_p0'); for (let i = 0; i < 4; i++) await s.click('#pk_p2'); await s.click('#dlg >> text=Legg inn 10'); const l = await P('gang'); assert.equal(l.length, n + 10); assert.equal(new Set(l.map((p) => p.navn)).size, l.length);
  await s.click('text=Neste rom'); const r = await s.inputValue('#pk_rom'); assert.notEqual(r, 'gang'); const m = (await P(r)).length; await s.click('#pk_p1'); await s.keyboard.press('Escape'); await s.waitForSelector('#toast >> text=lagt inn'); assert.equal((await P(r)).length, m + 1);
});

test('Smart: merket som eksempel, bryter virker, opplåsing krever to trykk, og laget vises i kartet', async () => {
  const s = await side(MOBIL); await s.evaluate(() => { location.hash = 'smart'; }); await s.waitForSelector('.sm-merke >> text=Eksempel'); const pa = (id) => s.getAttribute(id, 'aria-checked');
  const v = '#sm_eks-kontor-lys_onoff', f = await pa(v); await s.click(v); await s.waitForFunction(([v, f]) => document.querySelector(v).getAttribute('aria-checked') !== f, [v, f]);
  const l = '#sm_eks-gang-las_locked'; if (await pa(l) === 'false') { await s.click(l); await s.waitForSelector(l + '[aria-checked=true]'); } await s.click(l); assert.equal(await pa(l), 'true'); await s.click(l); await s.waitForSelector(l + '[aria-checked=false]');
  await s.click('text=Vis i etasjekartet'); await s.waitForSelector('.p-smart'); await s.waitForSelector('.plan-fot >> text=oppdiktet eksempel');
});
test('Drømmen: valget lagres, samles, kan angres, og fast installasjon er merket med elektriker', async () => {
  const s = await side(MOBIL), M = () => s.evaluate(() => (window.SV.S.meta.smart || {}).valg || {}); await s.evaluate(() => { location.hash = 'smart'; }); await s.click('#smf_drom'); assert.deepEqual(await M(), {}); await s.click('summary:has-text("Bad")');
  await s.click('#sv_bad\\:lekkasje_vil'); await s.click('#sv_bad\\:termostat_bestilt'); assert.deepEqual(await M(), { 'bad:lekkasje': 'vil', 'bad:termostat': 'bestilt' }); assert.match(await s.textContent('.sm-samlet:has-text("Bestilt")'), /Elektriker: smart termostat \(bad\)/); await s.waitForSelector('.sm-rad:has-text("vann på gulvet") >> text=Klar');
  await s.click('#sv_bad\\:lekkasje_vil'); assert.deepEqual(await M(), { 'bad:termostat': 'bestilt' }); await s.click('#angre'); assert.equal((await M())['bad:lekkasje'], 'vil');
});
test('Homey i eksempelhuset: nøkkelen tas ikke imot der, for ingen er logget inn. Resten prøves i homeynokkel.test.mjs', async () => {
  const s = await side(MOBIL); await s.evaluate(() => { location.hash = 'innstillinger'; }); await s.waitForSelector('#homey'); assert.equal(await s.locator('#hk_adresse, #hk_nokkel').count(), 0); assert.match(await s.textContent('#homey'), /logget inn i ditt eget hus/);
});
test('søket i planen åpner bare dokumentlenker med https, som dokumentlisten', async () => {
  const s = await side(MOBIL); await s.evaluate(() => { window.APNET = []; window.open = (u) => { window.APNET.push(u); return null; }; for (const [id, lenke] of [['dx1', 'http://eksempel.no/a'], ['dx2', 'javascript:alert(1)'], ['dx3', 'https://eksempel.no/c']]) window.SV.write('dokumenter', id, { tittel: 'Lenkeprøve ' + id, kategori: 'Annet', lenke, notat: '' }); });
  /* en lenke som ikke er https, åpnes ikke: da vises dokumentet i lista i stedet */
  for (const [id, apnes] of [['dx1', false], ['dx2', false], ['dx3', true]]) {
    await s.evaluate(() => { location.hash = 'plan'; }); await s.fill('#plan_sok', 'Lenkeprøve ' + id); await s.waitForSelector('#plan_treff >> text=Lenkeprøve ' + id); await s.press('#plan_sok', 'Enter');
    await s.waitForFunction((a) => (a ? window.APNET.length === 1 : window.SV.ui.view === 'dokumenter'), apnes);
  }
  assert.deepEqual(await s.evaluate(() => window.APNET), ['https://eksempel.no/c']);
});

test('snudd tegning: velges på telefon når huset er bredt, teksten står rett, og veggen følger fingeren', async () => {
  const s = await side(MOBIL), snudd = () => s.evaluate(() => document.querySelector('.planark').classList.contains('snudd')); assert.equal(await snudd(), true);
  const bredde = async () => (await rom(s, 'stue')).height; const h1 = await bredde();
  assert.equal(await s.evaluate(() => { const m = document.querySelector('.p-navn').getScreenCTM(); return Math.abs(m.b) < 1e-6 && m.a > 0; }), true, 'navnet står rett');
  /* et punkt på skjermen er samme sted i huset, og veggen følger fingeren */
  await s.click('text=Rediger plan'); await s.click('.p-gruppe[data-rom=gang]', { position: { x: 40, y: 12 } }); await s.waitForTimeout(700);
  const g = s.locator('.p-grep[data-vegg="1"]'), r0 = await rom(s, 'gang'), f = await g.boundingBox(), p0 = await s.evaluate(() => ({ ...window.SV.S.rom.gang.plan }));
  assert.ok(Math.abs(f.y + f.height / 2 - (r0.y + r0.height)) < 6, 'høyre vegg ligger nederst'); const m = r0.height / p0.b;
  await s.mouse.move(f.x + f.width / 2, f.y + f.height / 2); await s.mouse.down(); for (let i = 1; i <= 8; i++) await s.mouse.move(f.x + f.width / 2, f.y + f.height / 2 + m * i / 8); await s.mouse.up(); await s.waitForTimeout(200);
  const p1 = await s.evaluate(() => window.SV.S.rom.gang.plan); assert.ok(Math.abs(p1.b - p0.b - 1) < 0.12, `${p0.b} til ${p1.b}`); assert.equal(p1.d, p0.d);
  await s.click('#kart_angre'); await s.click('text=Ferdig'); await s.click('[aria-label="Snu tegningen"]'); assert.equal(await snudd(), false); await s.reload(); await s.waitForSelector('.p-gruppe'); assert.equal(await snudd(), false, 'valget huskes'); await s.waitForTimeout(400); assert.ok(h1 > 0);
  const pc = await side(PC); assert.equal(await pc.evaluate(() => document.querySelector('.planark').classList.contains('snudd')), false);
});

test('vegg flyttes forbi et vindu: stopper litt ved kanten, og så følger vinduet med eller kortes', async () => {
  const s = await side(PC), prov = (m, h) => s.evaluate(([m, h]) => { const { S, geo } = window.SV, i = geo.vegger(S.rom.kjokken.plan).findIndex((v) => v.nx > 0.9), u = geo.flyttVegg('kjokken', i, m, h); return { m: u.m, a7: u.apninger.a7, a11: u.apninger.a11, f: u.fulgte }; }, [m, h]);
  assert.equal((await prov(-1.1, 0.35)).m, -1, 'stopper ved kanten av åpningen'); const v = await prov(-2.5, 0.35); assert.equal(v.m, -2.5); assert.deepEqual([v.a11.x1, v.a11.x2], [0, 1.5]); assert.deepEqual([v.a7.x1, v.a7.x2], [0, 1.5]); assert.ok(v.f.some((o) => o.type === 'vindu' && o.kortet));
  const l = await prov(-9); assert.ok(l.a7.x2 - l.a7.x1 >= 0.29, 'det blir alltid igjen et stykke'); assert.equal((await prov(0.5)).f, undefined);
  /* på ekte: dra, og angre alt i ett */
  await s.click('text=Rediger plan'); await s.click('.p-gruppe[data-rom=kjokken]', { position: { x: 30, y: 60 } }); const foer = await s.evaluate(() => JSON.stringify([window.SV.S.rom, window.SV.S.apninger])), i = await s.evaluate(() => window.SV.geo.vegger(window.SV.S.rom.kjokken.plan).findIndex((v) => v.nx > 0.9));
  await drag(s, `.p-grep[data-vegg="${i}"]`, -2.5 * await perMeter(s), 0); await s.waitForSelector('#toast >> text=Vinduet ble kortere'); await s.click('#kart_angre'); assert.equal(await s.evaluate(() => JSON.stringify([window.SV.S.rom, window.SV.S.apninger])), foer);
});

test('bildet på Hjem: tas av huset i 3D, huskes på enheten, og lages på nytt når huset endres', async () => {
  const s = await (await b.newContext(MOBIL)).newPage(); vokt(s, feil); await s.goto(t.url + '?demo#oversikt'); await s.waitForSelector('.hero > svg'); await s.waitForSelector('.hero.eget img', { timeout: 40000 });
  const bilde = () => s.evaluate(() => { const l = JSON.parse(localStorage.getItem('hus-bilde')); return [l.nokkel, (l.dag || l.kveld).length]; }), a = await bilde(); assert.ok(a[1] > 5000); assert.equal(await s.locator('.h3d').count(), 0, 'modellen er ryddet bort');
  await s.reload(); await s.waitForSelector('.hero.eget img', { timeout: 3000 }); assert.equal(await s.getAttribute('.hero-lenke', 'href'), '#3d');
  await s.evaluate(() => { const { S, write } = window.SV; write('rom', 'stue', { ...S.rom.stue, plan: { ...S.rom.stue.plan, d: 5.5 } }); window.SV.render(); }); await s.waitForFunction((n) => JSON.parse(localStorage.getItem('hus-bilde')).nokkel !== n, a[0], { timeout: 40000 });
  /* uten rom: tegningen, og ingenting tas */
  await s.evaluate(() => { const { S, write } = window.SV; for (const i of Object.keys(S.rom)) write('rom', i, null); window.SV.render(); }); await s.waitForSelector('.hero > svg');
});

test('mange punkter uten plass blir ett merke med antall, og langt unna vises bare antallet', async () => {
  const s = await side(PC); await s.evaluate(() => { const { write } = window.SV; for (let i = 0; i < 5; i++) write('punkter', 'u' + i, { navn: 'Løs ' + i, type: 'Lys', romId: 'gang' }); window.SV.render(); });
  await s.waitForSelector('.p-antall.los[data-antall="5"]'); assert.equal(await s.locator('.p-punkt[data-id=u0]').count(), 0);
  await s.click('text=Rediger plan'); await s.waitForSelector('.p-punkt[data-id=u0]'); await s.click('text=Ferdig');
  await s.locator('.planark').focus(); for (let i = 0; i < 4; i++) { await s.keyboard.press('-'); await s.waitForTimeout(260); } await s.waitForFunction(() => document.querySelectorAll('.p-antall:not(.los)').length > 2); assert.equal(await s.locator('.p-tekst[data-navn=gang]').count(), 1);
});

test('flere slike: etter det første stikket er det ett trykk per stikk, med samme kurs, og alt kan angres', async () => {
  const s = await side(MOBIL); await s.evaluate(() => { location.hash = 'kartlegg/bad'; }); await s.waitForSelector('.kl-rom-gulv'); await s.waitForTimeout(300); const k = await s.locator('.kl-rom-gulv').boundingBox(), P = () => s.evaluate(() => Object.values(window.SV.S.punkter).filter((p) => p.romId === 'bad' && /^Stikkontakt/.test(p.navn))), sett = (x, y) => s.touchscreen.tap(k.x + k.width * x, k.y + k.height * y);
  await sett(0.2, 0.5); await s.tap('.kl-type:has-text("Stikkontakt")'); await s.selectOption('#kl_kurs', { index: 1 }); await s.tap('text=Flere slike'); for (const x of [0.25, 0.45, 0.65]) { await sett(x, 0.8); await s.waitForTimeout(120); }
  let l = await P(); assert.equal(l.length, 4); assert.equal(new Set(l.map((p) => p.kursId)).size, 1); assert.ok(l[0].kursId); assert.equal(new Set(l.map((p) => p.navn)).size, 4); await s.waitForSelector('text=3 satt ut');
  await s.tap('#kl_angre'); assert.equal((await P()).length, 3); await s.tap('.kl-hode >> text=Ferdig'); await sett(0.5, 0.3); await s.waitForSelector('text=Hva er her?'); assert.equal((await P()).length, 3);
});

test('Eksempelmøbler slås på med ett trykk, sier at de er eksempler, står inne i rommene sine og fanger ikke trykk', async () => {
  const s = await side(MOBIL); const bytt = (n) => s.evaluate((n) => { document.getElementById('flere_lag').click(); [...document.querySelectorAll('#dlg .lagknapp')].find((k) => k.textContent === n).click(); document.getElementById('dlg').close(); }, n); assert.equal(await s.locator('.p-mobel').count(), 0); await bytt('Møbler'); await s.waitForSelector('.p-mobel');
  await bytt('Eksempelmøbler'); await s.waitForFunction(() => !document.querySelector('.p-mobel')); await s.reload(); await s.waitForSelector('.p-gruppe'); await s.click('.segment >> text=1. etasje'); await s.waitForTimeout(400); assert.equal(await s.locator('.p-mobel').count(), 0, 'valget huskes'); await bytt('Møbler'); await s.waitForSelector('.p-mobel');
  assert.equal(await s.locator('.kart-lag .lagknapp', { hasText: 'Eksempelmøbler' }).count(), 1);
  const ut = await s.evaluate(() => { const r = [...document.querySelectorAll('.p-gruppe .p-rom')].map((e) => e.getBoundingClientRect()); return [...document.querySelectorAll('.p-mobel')].filter((e) => { const b = e.getBoundingClientRect(); return !r.some((q) => b.left >= q.left - 2 && b.right <= q.right + 2 && b.top >= q.top - 2 && b.bottom <= q.bottom + 2); }).map((e) => e.dataset.mobel); });
  assert.deepEqual(ut, []);
  const seng = await s.locator('.p-mobel[data-mobel=sofa]').boundingBox(); await s.mouse.click(seng.x + 12, seng.y + seng.height - 8); await s.waitForSelector('.p-gruppe[data-rom=stue].valgt');
  await s.reload(); await s.waitForSelector('.p-gruppe'); await s.click('.segment >> text=1. etasje'); await s.waitForSelector('.p-mobel');
  await s.context().close();
});

test('Overgangene rydder opp etter seg ved raske bytter, og er borte med redusert bevegelse', async () => {
  const s = await side({ ...MOBIL, reducedMotion: 'no-preference' }), gamle = () => s.evaluate(() => document.querySelectorAll('.p-gammel').length);
  const trykk = (id) => s.evaluate((i) => document.querySelector(`.p-gruppe[data-rom=${i}]`).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })), id);
  await s.waitForFunction(() => !document.querySelector('.p-gammel'));
  await trykk('bad'); assert.equal(await gamle(), 1); await trykk('stue'); await trykk('gang'); assert.equal(await gamle(), 1);
  await s.click('.kart-ark [aria-label=Lukk]'); for (const e of ['2. etasje', 'Sokkel', '1. etasje']) await s.evaluate((n) => [...document.querySelectorAll('.kart-et button')].find((k) => k.textContent.startsWith(n)).click(), e);
  await s.waitForFunction(() => !document.querySelector('.p-gammel')); assert.equal(await s.locator('.p-etasje').count(), 1); assert.equal(await s.locator('.p-gruppe[data-rom=bad]').count(), 1);
  await s.context().close();
  const r = await side(MOBIL); await r.evaluate(() => document.querySelector('.p-gruppe[data-rom=bad]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))); assert.equal(await r.locator('.p-gammel').count(), 0);
  await r.context().close();
});


test('Søket hjelper når det haster, finner alt som er lagt inn, og lar deg legge til det som mangler', async () => {
  const s = await side(MOBIL), sok = async (q) => { await s.fill('#plan_sok', q); return s.locator('#plan_treff').innerText(); };
  assert.match(await sok('stoppekran'), /Hovedkran\nPå vaskeromsveggen/); assert.match(await sok('lekkasje'), /Rørlegger/); assert.match(await sok('hovedskap'), /Hovedskap\nKjellergangen/);
  assert.match(await sok('samsvar'), /Samsvarserklæring/); assert.match(await sok('takrenne'), /Vedlikehold/);
  await s.evaluate(() => { window.SV.S.meta.nod = {}; }); assert.match(await sok('stoppekran'), /Ikke skrevet inn ennå/); await s.keyboard.press('Enter'); await s.waitForSelector('dialog[open] >> text=Hvis noe skjer'); await s.keyboard.press('Escape');
  await sok('utekran nord'); await s.click('text=Legg til som punkt'); assert.equal(await s.inputValue('#f_navn'), 'Utekran nord'); assert.equal(await s.inputValue('#f_type'), 'Vann'); await s.context().close();
});

test('En ny sak er åpen uten at du må velge det', async () => {
  const s = await side(MOBIL); await s.evaluate(() => { location.hash = 'oversikt'; }); await s.click('button:has-text("Ny sak")'); assert.equal(await s.locator('#f_status').count(), 0);
  await s.fill('#f_tittel', 'Drypp under vasken'); await s.click('dialog >> text=Lagre'); await s.waitForFunction(() => Object.values(window.SV.S.saker).some((x) => x.tittel === 'Drypp under vasken' && x.status === 'åpen')); await s.context().close();
});

test('Rett i kartet: med typen valgt først er hvert trykk et ferdig punkt, og kartet får plassen', async () => {
  const s = await side(MOBIL), antall = () => s.evaluate(() => Object.values(window.SV.S.punkter).filter((p) => p.romId === 'bad' && p.type === 'Stikkontakt').length);
  await s.evaluate(() => { window.SV.valg.sett ? window.SV.valg.sett('punkt', 'kart') : null; const les = window.SV.valg.les; window.SV.valg.les = (k) => (k === 'punkt' ? 'kart' : les(k)); window.SV.settUt('bad'); }); await s.waitForSelector('.kl-type'); await s.waitForTimeout(300);
  const for0 = (await rom(s, 'bad')).height, n = await antall(); await s.click('.kl-type:has-text("Stikkontakt")'); await s.waitForTimeout(500); const b1 = await rom(s, 'bad'); assert.ok(b1.height >= for0);
  for (let i = 0; i < 4; i++) { await s.touchscreen.tap(b1.x + b1.width * (0.2 + i * 0.18), b1.y + b1.height * 0.75); await s.waitForTimeout(120); }
  assert.equal(await antall(), n + 4); await s.click('text=Bytt type'); await s.waitForSelector('.kl-type'); await s.click('.kart-ark >> text=Ferdig'); assert.equal(await s.locator('.kl-type').count(), 0); await s.context().close();
});

test('Fra toppen av Hjem er det ett trykk til hovedkranen, og til skjemaet når den ikke er fylt ut', async () => {
  const s = await side(MOBIL); await s.evaluate(() => { location.hash = 'oversikt'; }); await s.click('.haster >> text=Stopp vannet'); await s.waitForTimeout(200);
  const b = await s.locator('#nod-hovedkran').boundingBox(); assert.ok(b.y > 60 && b.y + b.height < 780); await s.evaluate(() => { window.SV.S.meta.nod = {}; window.SV.render(); scrollTo(0, 0); });
  await s.click('.haster >> text=Slå av strømmen'); await s.click('dialog[open] >> .btn:text-is("Skriv det ned")'); await s.waitForSelector('dialog[open] >> text=Hvis noe skjer'); await s.context().close();
});

test('Romnavn viker for eksempelmøbler, eller får en bunn når rommet er for trangt', async () => {
  for (const C of [MOBIL, PC]) {
    const s = await side(C); await s.evaluate(() => { window.SV.ui.plan.lag.mobler = true; const r = window.SV.S.rom.sov2; r.plan = { ...r.plan, b: 2.3, d: 2.4 }; delete r.plan.hjorner; window.SV.dataNr++; window.SV.render(); }); await s.waitForSelector('.p-mobel');
    let fri = 0, bunn = 0; for (const e of ['2. etasje', '1. etasje', 'Sokkel']) { await s.click('.kart-et >> text=' + e); await s.waitForTimeout(250);
      for (const r of await s.evaluate(() => [...document.querySelectorAll('.p-tekst')].filter((t) => t.querySelector('text')).map((t) => { const b = t.querySelector('.p-navn').getBoundingClientRect(), paa = [...document.querySelectorAll('.p-mobel')].some((m) => { const q = m.getBoundingClientRect(); return b.left < q.right - 2 && b.right > q.left + 2 && b.top < q.bottom - 2 && b.bottom > q.top + 2; }); return [t.dataset.navn, paa, !!t.querySelector('.p-navnbunn')]; }))) { assert.ok(!r[1] || r[2], r.join()); if (r[2]) bunn++; else fri++; } }
    assert.ok(fri > bunn, `${fri} fri, ${bunn} med bunn`); await s.context().close();
  }
});

test('«Skriv ut plan»: ett ark per etasje i riktig målestokk, også som PDF', async () => {
  const s = await side(PC, '&vis=alt'); await s.evaluate(() => { window.print = () => {}; window.SV.skrivUtPlan('1. etasje'); }); await s.waitForSelector('.visark .p-mobel');
  const maal = () => s.evaluate(() => { const a = document.querySelector('.visark'), b = a.getBoundingClientRect(), m = a.querySelector('.p-rom').getBoundingClientRect(), q = window.SV.liste('rom').find((r) => r.etasje === '1. etasje').plan, mm = a.viewBox.baseVal.width / b.width; return { n: +a.dataset.n, b: m.width * mm, vent: q.b * 1000 / +a.dataset.n, inne: [...a.querySelectorAll('.p-rom,.p-mur')].every((e) => { const r = e.getBoundingClientRect(); return r.left > b.left && r.right < b.right && r.top > b.top; }), W: a.viewBox.baseVal.width }; });
  await s.evaluate(() => { window.SV.ui.plan.etasje = 'Ute'; window.SV.skrivUtPlan(''); }); await s.waitForSelector('.visark'); assert.equal(await s.getAttribute('#va_etasje_Ute', 'aria-pressed'), 'false', 'åpner ikke på Ute av seg selv');
  await s.evaluate(() => window.SV.skrivUtPlan('1. etasje')); await s.waitForTimeout(100);
  for (const ark of ['A4', 'A3']) { await s.click('#va_ark_' + ark); const m = await maal(); assert.ok(Math.abs(m.b - m.vent) < 0.6, JSON.stringify(m)); assert.ok(m.inne); }
  /* stor terrasse på den øverste etasjen: innenfor rammen når den er med, og av når huset ellers blir lite */
  await s.click('#va_ark_A4'); const terrasse = (l) => s.evaluate((x) => { const S = window.SV.S; S.meta.bygg = { ...S.meta.bygg, etasjer: [{ navn: 'Kjeller / sokkel', gulv: 0 }, { navn: '1. etasje', gulv: 2.6 }, { navn: '2. etasje', gulv: 5.2 }] }; const f = S.rom.sov1.plan; S.uteplasser.stor = { navn: 'Stor terrasse', type: 'terrasse', hoyde: 5.2, hjorner: [[f.x - x, f.y - 6], [f.x, f.y - 6], [f.x, f.y + 6], [f.x - x, f.y + 6]] }; window.SV.dataNr++; window.SV.skrivUtPlan('2. etasje'); window.SV.render(); }, l);
  const innenfor = () => s.evaluate(() => { const a = document.querySelector('.visark'), k = a.querySelector('.va-ramme').getBoundingClientRect(), f = a.querySelector('.va-felt').getBoundingClientRect(); return [...a.querySelectorAll('.va-hus path,.va-hus text')].filter((e) => !e.closest('defs')).every((e) => { const r = e.getBoundingClientRect(); return r.left >= k.left - 1 && r.right <= k.right + 1 && r.top >= k.top - 1 && r.bottom <= f.top + 1; }); });
  await terrasse(9); await s.waitForTimeout(150); assert.equal(await s.getAttribute('#va_ute', 'aria-pressed'), 'true'); assert.ok(await innenfor(), 'terrassen stikker ut av rammen');
  await terrasse(17); await s.waitForTimeout(150); const n0 = (await maal()).n; assert.equal(await s.getAttribute('#va_ute', 'aria-pressed'), 'false'); assert.equal(await s.locator('.visark [data-ute=stor]').count(), 0); assert.ok(await innenfor()); await s.click('#va_ute'); assert.ok((await maal()).n > n0); assert.equal(await s.locator('.visark [data-ute=stor]').count(), 1); assert.ok(await innenfor(), 'terrassen stikker ut av rammen');
  await s.evaluate(() => { delete window.SV.S.uteplasser.stor; window.SV.dataNr++; window.SV.skrivUtPlan('1. etasje'); });
  await s.click('#va_ark_A4'); await s.fill('#va_adresse', 'Eksempelveien 1'); await s.keyboard.press('Enter'); assert.match(await s.locator('.visark').textContent(), /Eksempelveien 1/);
  assert.equal(await s.evaluate(() => JSON.stringify(window.SV.S).includes('Eksempelveien 1')), false, 'adressen skal ikke inn i dataene');
  await s.click('#va_etasje_alle'); await s.click('text=Skriv ut eller lagre PDF'); const pdf = (await s.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1');
  assert.equal(pdf.match(/\/Type\s*\/Page\b/g).length, 3); await s.evaluate(() => dispatchEvent(new Event('afterprint'))); assert.equal(await s.locator('.va-sider .visark').count(), 3); assert.equal(await s.locator('#papir').count(), 0);
  await s.evaluate(() => { for (const r of Object.values(window.SV.S.rom)) delete r.plan; window.SV.S.uteplasser = {}; window.SV.dataNr++; window.SV.render(); }); await s.waitForSelector('text=Ingen rom har mål ennå'); await s.context().close();
});

test('«Ark til håndverker» viser punktene i kartet og i tabellen, og lagrer ingenting', async () => {
  const s = await side(MOBIL), les = () => s.evaluate(() => JSON.stringify(window.SV.S)), for_ = await les(); await s.evaluate(() => { window.print = () => {}; location.hash = 'saker'; });
  await s.click('text=Sikringen til vaskerommet'); await s.click('text=Ark til håndverker'); await s.waitForSelector('.hark .ha-merke');
  const n = await s.locator('.ha-merke').count(); assert.ok(n >= 2); assert.ok(await s.locator('.hark table').first().locator('tbody tr').count() >= n);
  assert.match(await s.locator('.hark').textContent(), /Leste av 20 A[\s\S]*Kurs 04[\s\S]*Slå av strømmen/);
  const fri = await s.evaluate(() => { const c = [...document.querySelectorAll('.ha-merke circle')].map((x) => [x.cx.baseVal.value, x.cy.baseVal.value]); return c.every((a, i) => c.every((b, j) => i === j || Math.hypot(a[0] - b[0], a[1] - b[1]) > 5)); }); assert.ok(fri, 'merkene dekker hverandre');
  const form = await s.evaluate(() => { const a = document.querySelector('.ha-kart'), b = a.getBoundingClientRect(), v = a.viewBox.baseVal; return b.width / b.height / (v.width / v.height); }); assert.ok(Math.abs(form - 1) < 0.03, 'kartet er klemt: ' + form);
  await s.fill('#ha_beskjed', 'Ring før dere kommer'); await s.locator('#ha_beskjed').blur(); await s.waitForSelector('.hark >> text=Ring før dere kommer'); assert.equal(await les(), for_);
  await s.click('text=Skriv ut eller lagre PDF'); assert.equal(await s.locator('#papir .hark').count(), 1); await s.evaluate(() => dispatchEvent(new Event('afterprint'))); await s.waitForSelector('#view .hark');
  await s.evaluate(() => { location.hash = 'handverker/rom/finnes-ikke'; }); await s.waitForSelector('text=finnes ikke lenger'); await s.context().close();
});

test('«Kveld» er mørk, slår av lys inne og låser, men låser aldri en dør som står åpen', async () => {
  const s = await side({ ...MOBIL, timezoneId: 'Europe/Oslo' }, '&vis=alt'), sm = (f, a) => s.evaluate(async ([k, x]) => { const m = await import('/hus/js/smart.js'); if (k === 'sett') return m.sett(...x); const g = (i) => m.enheter().find((e) => e.id === 'eks-' + i).evner; return { lys: g('stue-lys').onoff, ute: g('ute-lys').onoff, las: g('gang-las').locked }; }, [f, a]);
  await s.clock.setFixedTime(new Date('2026-12-28T19:00:00Z')); await sm('sett', ['eks-gang-las', 'locked', false]); await sm('sett', ['eks-stue-lys', 'onoff', true]); await sm('sett', ['eks-ute-lys', 'onoff', true]);
  const dor = (v) => s.evaluate(async (x) => { const { _test } = await import('/hus/js/smart.js'); for (let i = 0; i < 200; i++) { const d = new Date(Date.UTC(2026, 11, 28, 19, i / 2)); _test.klokke(() => d); const m = await import('/hus/js/smart.js'); if (m.enheter().find((e) => e.id === 'eks-gang-dor').evner.alarm_contact === x) return true; } return false; }, v);
  assert.ok(await dor(true)); await s.evaluate(() => { location.hash = 'smart/kveld'; }); await s.waitForSelector('text=lukk døra først'); assert.ok(await s.evaluate(() => { const [r, g, b] = getComputedStyle(document.body).backgroundColor.match(/\d+/g).map(Number); return r + g + b < 60; }));
  await s.click('#kv_natt'); await s.waitForTimeout(150); assert.deepEqual(await sm('les'), { lys: false, ute: true, las: false });
  assert.ok(await dor(false)); await s.evaluate(() => window.SV.render()); await s.click('#kv_natt'); await s.waitForTimeout(150); assert.deepEqual(await sm('les'), { lys: false, ute: true, las: true });
  await s.click('#smf_naa'); await s.waitForSelector('text=Strøm nå'); assert.equal(await s.evaluate(() => document.documentElement.classList.contains('kveld')), false); await s.context().close();
});

test('færre trykk: utført fra Hjem, varsel åpner kursen, ny sak gjetter system og sted', async () => {
  const s = await side(MOBIL); await s.goto(t.url + '?demo#oversikt'); await s.waitForSelector('.hjem .oppg');
  await s.locator('.hjem .oppg >> text=Utført').first().click(); await s.waitForSelector('dialog[open]'); await s.keyboard.press('Escape');
  await s.click('.hjem >> text=/^Vis alle/'); await s.locator('.hjem .rad', { hasText: 'hvis alt går samtidig' }).first().click(); await s.waitForSelector('.kursark'); await s.keyboard.press('Escape');
  await s.goto(t.url + '?demo#saker'); await s.click('text=Ny sak'); const felt = () => s.evaluate(() => [document.getElementById('f_system').value, window.SV.S.rom[document.getElementById('f_romId').value]?.navn || '']);
  await s.fill('#f_tittel', 'Det drypper på badet'); assert.deepEqual(await felt(), ['VVS', 'Bad']);
  await s.fill('#f_tittel', 'Rart'); assert.deepEqual(await felt(), ['El', '']);
  /* det du velger selv, blir stående */
  await s.selectOption('#f_system', 'Bygg'); await s.fill('#f_tittel', 'Det drypper på badet'); assert.deepEqual(await felt(), ['Bygg', 'Bad']);
  await s.keyboard.press('Escape'); await s.goto(t.url + '?demo#innstillinger'); await s.click('.hopp-rad >> text=Siste endringer'); await s.waitForTimeout(700);
  const y = await s.evaluate(() => [...document.querySelectorAll('#view h2')].find((x) => x.textContent === 'Siste endringer').getBoundingClientRect().top); assert.ok(y > 44 && y < 844, 'overskriften er ikke synlig: ' + y); await s.context().close();
});

test('små rom: tallet for punktene dekker ikke romnavnet, og rom kan filtreres', async () => {
  const s = await side(MOBIL); await s.evaluate(() => { const S = window.SV.S; for (let i = 0; i < 12; i++) S.rom['x' + i] = { navn: 'Rom ' + i, etasje: '1. etasje', plan: { x: 12 + (i % 6) * 3.1, y: i < 6 ? 0 : 3.2, b: 3, d: 3, h: 2.4 } }; for (let i = 0; i < 24; i++) S.punkter['x' + i] = { navn: 'Stikk ' + i, type: 'Stikk', romId: 'x' + (i % 12) }; window.SV.dataNr++; window.SV.render(); }); await s.click('[aria-label="Vis hele etasjen"]'); await s.waitForTimeout(500);
  const over = await s.evaluate(() => [...document.querySelectorAll('.p-tekst[data-navn^=x] .p-navn')].filter((n) => { const a = n.getBoundingClientRect(); return [...document.querySelectorAll('.p-antall circle')].some((c) => { const b = c.getBoundingClientRect(); return Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3; }); }).map((n) => n.textContent)); assert.ok(await s.locator('.p-antall').count() > 5); assert.deepEqual(over, []);
  await s.evaluate(() => { location.hash = 'rom'; }); await s.waitForSelector('#romSok'); await s.fill('#romSok', 'stikk 14'); assert.equal(await s.locator('.romark:visible').count(), 1); assert.match(await s.locator('.romark:visible').innerText(), /Rom 2[\s\S]*Stikk 14/);
  await s.evaluate(() => window.SV.render()); await s.waitForTimeout(50); assert.equal(await s.locator('.romark:visible').count(), 1);
  await s.fill('#romSok', 'finnesikke'); assert.ok(await s.isVisible('#romTomt')); await s.fill('#romSok', ''); assert.ok(await s.locator('.romark:visible').count() > 12); await s.context().close();
});

test('utskrift venter på bildene på håndverkerarket', async () => {
  const s = await side(MOBIL, '&vis=alt'); let slipp; const port = new Promise((ok) => { slipp = ok; });
  await s.route('**/sakte.svg', async (r) => { await port; await r.fulfill({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="40" height="30"><rect width="40" height="30"/></svg>' }); });
  await s.evaluate(() => { const SV = window.SV, id = Object.keys(SV.S.saker)[0]; window.skrevet = 0; window.print = () => { window.skrevet++; }; SV.S.dokumenter.b1 = { tittel: 'Bilde', sakId: id, fil: 'f1', filtype: 'image/svg+xml' }; SV.filUrl = () => 'sakte.svg'; SV.dataNr++; location.hash = 'handverker/sak/' + id; });
  await s.waitForSelector('.hark img', { state: 'attached' }); await s.click('text=Skriv ut eller lagre PDF'); await s.waitForTimeout(200); assert.equal(await s.evaluate(() => window.skrevet), 0); slipp();
  await s.waitForFunction(() => window.skrevet === 1); assert.ok(await s.evaluate(() => document.querySelector('.hark img').naturalWidth) > 0); await s.context().close();
});

test('Akvarell og Natt: malingen blir i rommet, og bare rom med lys på gløder', async () => {
  const s = await side(PC); await s.evaluate(() => window.SV.valg.velg('kart', 'akvarell')); await s.waitForSelector('.p-akv');
  const ut = await s.evaluate(() => [...document.querySelectorAll('.p-gruppe')].flatMap((g) => { const r = g.querySelector('.p-rom').getBBox(); return [...g.querySelectorAll('.p-akv,.p-blyant')].filter((e) => { const b = e.getBBox(); return b.x < r.x - 1 || b.y < r.y - 1 || b.x + b.width > r.x + r.width + 1 || b.y + b.height > r.y + r.height + 1 || b.width < r.width * 0.8; }); }).length); assert.equal(ut, 0);
  assert.equal(await s.evaluate(() => { const d = () => document.querySelector('.p-akv').getAttribute('d'), a = d(); window.SV.dataNr++; window.SV.render(); return a === d(); }), true);
  const lys = (paa) => s.evaluate(async (v) => { const m = await import('/hus/js/smart.js'); for (const e of m.enheter()) if (['lys', 'dimmer'].includes(e.type)) await m.sett(e.id, 'onoff', v); window.SV.smartNr = (window.SV.smartNr || 0) + 1; window.SV.render(); }, paa);
  await s.evaluate(() => window.SV.valg.velg('kart', 'natt')); await lys(true); const n = await s.locator('.p-glod').count(); assert.ok(n > 0 && n < await s.locator('.p-gruppe').count()); assert.match(await s.locator('.plan-fot').innerText(), /oppdiktet/);
  await lys(false); assert.equal(await s.locator('.p-glod').count(), 0);
  /* i et ekte hus uten Homey skal ingenting gløde */
  await lys(true); await s.evaluate(() => { window.SV.ui.demo = false; window.SV.render(); }); assert.equal(await s.locator('.p-glod').count(), 0); assert.match(await s.locator('.plan-fot').innerText(), /Homey/); assert.equal(await s.locator('.p-smart').count(), 0);
  /* der kan rommene tennes for å se hvordan det blir, uten at noe lagres */
  const for_ = await s.evaluate(() => JSON.stringify(window.SV.S)); await s.locator('.p-gruppe').first().focus(); await s.keyboard.press('Enter'); assert.equal(await s.locator('.p-glod').count(), 1); await s.keyboard.press('Enter'); assert.equal(await s.locator('.p-glod').count(), 0); assert.equal(await s.evaluate(() => JSON.stringify(window.SV.S)), for_); await s.context().close();
});

test('Hvor er det: en ting finnes med vanlige ord, vises i kartet, og kan legges inn fra søket', async () => {
  const s = await side(MOBIL, '&vis=alt'), sok = async (q) => { await s.fill('#plan_sok', q); return s.locator('#plan_treff').innerText(); };
  await s.click('#plan_sok'); assert.match(await s.locator('#plan_treff').innerText(), /Støvsuger/);
  assert.match(await sok('Hvor er støvsugeren?'), /Støvsuger\s+Bod/); await s.press('#plan_sok', 'Enter');
  await s.waitForSelector('.p-funnet'); assert.equal(await s.evaluate(() => window.SV.ui.plan.etasje), 'Kjeller / sokkel');
  /* en ting i en liste finnes alene, uten at stedet gjentas */
  assert.match(await sok('julepynt'), /^Julepynt\s+Esker på loftet · Kaldtloft/); assert.equal(await s.locator('#plan_treff [role=option]').count(), 1);
  /* sikringsskapet vises i rommet teksten nevner */
  await sok('hovedskap'); await s.press('#plan_sok', 'Enter'); await s.waitForSelector('.p-funnet.rommet'); assert.equal(await s.evaluate(() => window.SV.ui.plan.valgt), 'kjellergang');
  await s.click('.ark-hode [aria-label^="Lukk"]'); await s.waitForFunction(() => !document.querySelector('.p-funnet'));
  /* ny ting, så rett i kartet */
  await sok('hvor er hageslangen'); await s.click('text=Legg inn hvor «hageslangen» ligger'); assert.equal(await s.inputValue('#f_navn'), 'Hageslangen'); await s.selectOption('#f_romId', 'gang'); await s.click('#dlg button[type=submit]');
  await s.waitForSelector('.ting-kort >> text=Hageslangen'); await s.waitForSelector('.p-funnet.rommet'); await s.click('.ting-kort >> text=Sett i kartet'); await s.waitForSelector('.kl-flate');
  const b = await s.locator('.kl-flate').boundingBox(); await s.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await s.waitForFunction(() => Object.values(window.SV.S.punkter).some((p) => p.navn === 'Hageslangen' && p.type === 'Annet' && p.pos)); await s.context().close();
});

test('Årshjulet viser neste jobb, bytter når den er utført, og åpner en måned', async () => {
  const s = await side(MOBIL); await s.evaluate(() => { location.hash = 'vedlikehold'; }); await s.waitForSelector('.hjul');
  const forst = await s.locator('.hjul-midt b').innerText(), rett = await s.evaluate(() => window.SV.oppgaver().filter((o) => o.f).map((o) => o.tittel)); assert.equal(forst, rett[0]);
  /* hver jobb med frist innen et år har sin plass */
  assert.equal(await s.locator('.hjul-p.neste').count(), 1);
  await s.click('.hjul-midt >> text=Utført'); await s.click('#dlg button[type=submit]'); await s.waitForFunction((f) => document.querySelector('.hjul-midt b').textContent !== f, forst); assert.equal(await s.locator('.hjul-midt b').innerText(), rett[1]);
  const m = s.locator('.hjul-m[role]').first(); await m.focus(); await s.keyboard.press('Enter'); assert.equal(await s.locator('.hjul-m.valgt').count(), 1); assert.ok(await s.locator('.hjul-liste p').count() > 0);
  assert.match(await m.getAttribute('aria-label'), /\d{4}: \S/); await s.keyboard.press('Enter'); assert.equal(await s.locator('.hjul-m.valgt').count(), 0); await s.context().close();
});

test('Liggende telefon og nettbrett: tegningen får plass, og knappene ligger ikke oppå hverandre', async () => {
  for (const [width, height] of [[667, 375], [844, 390], [768, 1024], [1024, 768]]) {
    const s = await side({ viewport: { width, height }, hasTouch: true, isMobile: true }); await s.waitForTimeout(200);
    const over = await s.evaluate(() => { const l = [...document.querySelectorAll('.kart-et,.kart-knapper > *,.kart-kompass,.kart-sok,.kart-lag')].map((e) => [e.className, e.getBoundingClientRect()]).filter(([, r]) => r.width && r.height); return l.flatMap(([a, p], i) => l.slice(i + 1).filter(([, q]) => p.left < q.right - 1 && q.left < p.right - 1 && p.top < q.bottom - 1 && q.top < p.bottom - 1).map(([c]) => a + ' / ' + c)); });
    assert.deepEqual(over, [], `${width}×${height}`);
    await s.evaluate(() => { location.hash = 'kartlegg/stue'; }); const b = await s.locator('.kl-flate').boundingBox(); assert.ok(b.height > height * 0.5 && b.width > 280, `${width}×${height}: ${b.width}×${b.height}`); assert.ok(await s.evaluate(() => [...document.querySelectorAll('.kl-bunn .btn')].every((e) => e.getBoundingClientRect().right <= innerWidth)), 'knappene nederst er kuttet'); await s.context().close();
  }
});

test('Husboka: alt som er lagt inn er med, kapitler kan velges bort, og hver del får sin side på papiret', async () => {
  const s = await side(PC, '&vis=alt'); await s.evaluate(() => { location.hash = 'husboka'; }); await s.waitForSelector('.bok-forside'); const tekst = await s.locator('.bok').innerText();
  for (const x of await s.evaluate(() => { const { S } = window.SV; return [...Object.values(S.punkter), ...Object.values(S.nett)].map((q) => q.navn).concat([...Object.values(S.saker), ...Object.values(S.vedlikehold), ...Object.values(S.dokumenter)].map((q) => q.tittel), Object.values(S.kurser).map((k) => k.navn)); })) assert.ok(tekst.includes(x), x + ' mangler');
  const antall = await s.locator('.bok-kap').count(); await s.click('#bok_v_saker'); assert.equal(await s.locator('.bok-kap').count(), antall - 1); assert.equal(await s.locator('#bok_saker').count(), 0);
  await s.evaluate(() => { window.print = () => {}; window.SV.skrivUt(); }); await s.waitForSelector('#papir .hark', { state: 'attached' }); const pdf = (await s.pdf({ preferCSSPageSize: true, printBackground: true })).toString('latin1'); assert.ok(pdf.match(/\/Type\s*\/Page\b/g).length >= antall);
  await s.evaluate(() => dispatchEvent(new Event('afterprint'))); assert.equal(await s.locator('#view .bok-kap').count(), antall - 1);
  /* et tomt hus sier fra i stedet for å vise ei tom bok */
  await s.evaluate(() => { const { S } = window.SV; for (const c of Object.keys(S)) if (c !== 'meta') S[c] = {}; S.meta.nod = {}; window.SV.dataNr++; window.SV.render(); }); assert.equal(await s.locator('.bok-kap,.bok-forside,.bok-valg').count(), 0); assert.equal(await s.locator('.empty').count(), 1); await s.context().close();
});

test('Lapper: hver kode har en adresse som åpner riktig sted, lapper kan tas bort, og tilbake går til Hjem', async () => {
  /* fasiten er lest tilbake med en uavhengig leser (jsQR) da den ble laget */
  const { qr } = await import('../js/qr.js'), { createHash } = await import('node:crypto'); assert.equal(createHash('sha256').update(qr('https://tobiasjondahl.no/hus/#plan/rom/stue').flat().join('')).digest('hex').slice(0, 16), '195b6d185cc2b4b9'); assert.throws(() => qr('x'.repeat(214)));
  const s = await side(PC, '&vis=alt'), til = async (x) => { await s.evaluate((v) => { location.hash = v; }, x); await s.waitForFunction(() => !location.hash.startsWith('#lapp/')); await s.waitForTimeout(150); };
  await s.evaluate(() => { location.hash = 'lapper'; }); await s.waitForSelector('.lapp'); const n = await s.locator('.lapp').count(), rom = await s.evaluate(() => Object.keys(window.SV.S.rom).length); assert.ok(n > rom);
  await s.locator('[id="lapp_rom/stue"]').click(); assert.equal(await s.locator('.lapp.av').count(), 1); await s.click('#lapp_viktig'); assert.equal(await s.locator('.lapp:not(.av)').count(), n - rom);
  await til('lapp/rom/stue'); assert.equal(await s.evaluate(() => location.hash + window.SV.ui.plan.valgt), '#planstue'); await s.goBack(); await s.waitForFunction(() => location.hash === '#oversikt');
  await til('lapp/vann'); assert.equal(await s.evaluate(() => document.activeElement.id), 'nod-hovedkran');
  const skap = await s.evaluate(() => Object.keys(window.SV.S.skap)[0]); await til('lapp/skap/' + skap); assert.equal(await s.evaluate(() => location.hash), '#kurser');
  await s.evaluate(() => { location.hash = 'lapp/rom/finnesikke'; }); await s.waitForSelector('text=Lappen passer ikke lenger'); await s.context().close();
});

test('Bilder fra runden: mange på en gang, sorteres på rom og punkt, og det kan angres', async () => {
  const s = await side(MOBIL); await s.evaluate(() => { location.hash = 'bilder'; }); await s.waitForSelector('#bilder_fil', { state: 'attached' }); const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
  await s.setInputFiles('#bilder_fil', [1, 2, 3, 4].map((n) => ({ name: n + '.png', mimeType: 'image/png', buffer: png }))); await s.waitForFunction(() => document.querySelectorAll('.bi').length === 4);
  const bilder = () => s.evaluate(() => Object.values(window.SV.S.dokumenter).filter((d) => d.fil).map((d) => [d.romId, d.punktId || '', d.tittel])); assert.equal(await s.locator('.bi-panel').count(), 0);
  await s.locator('.bi').nth(0).click(); await s.locator('.bi').nth(1).click(); assert.ok(await s.locator('#bi_legg').isDisabled()); await s.selectOption('#bi_rom', 'stue'); const p = await s.evaluate(() => Object.entries(window.SV.S.punkter).find(([, q]) => q.romId === 'stue')); await s.selectOption('#bi_punkt', p[0]); await s.click('#bi_legg');
  assert.equal(await s.locator('.bi').count(), 2); assert.deepEqual((await bilder()).filter((x) => x[0]), [['stue', p[0], p[1].navn], ['stue', p[0], p[1].navn]]);
  await s.click('#toast button'); await s.waitForFunction(() => document.querySelectorAll('.bi').length === 4); assert.ok((await bilder()).every((x) => !x[0] && !x[1] && /^Bilde \d\d\.\d\d$/.test(x[2])));
  await s.locator('.bi').nth(0).click(); await s.locator('.bi').nth(1).click(); await s.locator('.bi').nth(2).click(); assert.equal(await s.inputValue('#bi_rom'), 'stue'); await s.click('#bi_legg'); assert.equal(await s.locator('.bi.valgt').count(), 1); assert.equal(await s.inputValue('#bi_rom'), 'stue'); await s.locator('.bi').click(); assert.equal(await s.locator('.bi.valgt').count(), 0); await s.click('#toast button'); await s.waitForFunction(() => document.querySelectorAll('.bi').length === 4);
  await s.locator('.bi-dag .btn:has-text("Velg alle")').click(); await s.selectOption('#bi_rom', '-'); await s.click('#bi_legg'); assert.equal(await s.locator('.bi').count(), 0); assert.equal((await bilder()).length, 4); await s.context().close();
});

test('Husboka tåler lange notater, tomme rom og manglende kurser uten at noe deles eller ligger oppå hverandre', async () => {
  const s = await side(PC, '&vis=alt'), lang = 'Merkingen i skapet stemmer ikke, og det må måles hva som henger på kursen før noen gjør noe her. ';
  await s.evaluate((lang) => {
    const SV = window.SV, S = SV.S; Object.values(S.kurser).forEach((k, i) => { k.notat = lang.repeat(1 + i % 5); if (i % 3 === 0) { k.kar = 'Ukjent'; k.ampere = 16; } }); S.skap.tom = { navn: 'Tomt skap' }; for (let n = 0; n < 12; n++) S.rom['t' + n] = { navn: 'Tomt rom ' + n, etasje: 'Loft' };
    for (const x of Object.values(S.saker)) x.logg = [1, 2, 3].map((n) => ({ id: 'l' + n, dato: `2026-0${n}-14`, tekst: lang.repeat(n) })); SV.dataNr++; location.hash = 'husboka';
  }, lang); await s.waitForSelector('.bok'); const tekst = await s.locator('.bok').innerText(); assert.ok(tekst.includes('16 A (type ukjent)') && !/Ukjent16/.test(tekst)); assert.ok(tekst.includes('Ikke kartlagt ennå.'));
  assert.ok(await s.locator('.bok-tomme li').count() >= 12); assert.equal(await s.locator('.bok-rom h3:has-text("Tomt rom")').count(), 0); assert.equal(await s.locator('.bok table:not(:has(tbody tr))').count(), 0);
  await s.evaluate(() => { window.print = () => {}; window.SV.skrivUt(); }); await s.waitForSelector('#papir .hark', { state: 'attached' }); await s.emulateMedia({ media: 'print' }); await s.setViewportSize({ width: 695, height: 1000 });
  /* ingen ord deles i de smale kolonnene, og notatet går over hele bredden */
  assert.deepEqual(await s.evaluate(() => { const ut = []; for (const td of document.querySelectorAll('#papir .t-jobb td:nth-child(n+2),#papir .t-kurs tr:not(.notat) td:nth-child(n+2),#papir th')) { const w = document.createTreeWalker(td, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) for (const m of n.data.matchAll(/\S+/g)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); if (new Set([...r.getClientRects()].map((q) => Math.round(q.top))).size > 1) ut.push(m[0]); } } return ut; }), []);
  assert.ok(await s.evaluate(() => { const n = document.querySelector('#papir .notat td').getBoundingClientRect(), t = document.querySelector('#papir .t-kurs').getBoundingClientRect(); return n.width > t.width * 0.98; })); await s.context().close();
});

test('Små lapper og kursfortegnelse: grupper kan slås av, valgene blandes ikke, og utestede kurser er merket', async () => {
  const s = await side(PC, '&vis=alt'); await s.evaluate(() => { location.hash = 'lapper/smaa'; }); await s.waitForSelector('.smaa'); const n = await s.locator('.smaa').count();
  await s.locator('.bok-valg .btn:has-text("Kurser")').click(); const av = await s.locator('.smaa.av').count(); assert.ok(av > 5 && av < n); await s.click('#lappf_store'); await s.waitForSelector('.lapp'); assert.equal(await s.locator('.lapp.av').count(), 0); await s.click('#lapp_viktig'); await s.click('#lapp_alle'); await s.click('#lappf_smaa'); await s.waitForSelector('.smaa'); assert.equal(await s.locator('.smaa.av').count(), av);
  await s.click('#lappf_skap'); await s.waitForSelector('.t-fort'); const k = await s.evaluate(() => Object.values(window.SV.S.kurser)); assert.equal(await s.locator('.t-fort tbody tr').count(), k.length); assert.equal(await s.locator('.t-fort em:has-text("ikke testet")').count(), k.filter((x) => !['bekreftet', 'planlagt'].includes(x.status)).length); assert.equal(await s.locator('.fort-lapp').count(), k.length);
  await s.evaluate(() => { location.hash = 'lapp/kurs/k4'; }); await s.waitForSelector('#dlg[open] >> text=Vaskerom'); await s.context().close();
});

test('Færre trykk: ny stikkontakt på tre trykk fra Hjem, kursen står i søketreffet, og dokumentet gjetter kategori og rom', async () => {
  const s = await side(MOBIL), antall = () => s.evaluate(() => Object.values(window.SV.S.punkter).filter((p) => p.romId === 'stue' && p.type === 'Stikkontakt').length); await s.evaluate(() => { location.hash = 'oversikt'; }); const foer = await antall();
  await s.click('.hjem-sok'); await s.waitForSelector('.hvor-tom'); await s.keyboard.type('stikk ved vin'); await s.waitForSelector('#treff_0 >> text=Kurs 03'); assert.equal(await s.locator('[role=option]').count(), 1); await s.locator('.kart-sok input').fill('ny stikkontakt i stua'); await s.click('[role=option]:has-text("Ny stikkontakt i Stue")'); await s.waitForTimeout(700);
  const b = await s.locator('[data-rom=stue] .p-rom, .p-gruppe[aria-label^="Stue"] .p-rom').first().boundingBox(); await s.mouse.click(b.x + b.width * 0.3, b.y + b.height * 0.5); await s.waitForTimeout(200); assert.equal(await antall(), foer + 1);
  await s.evaluate(() => { location.hash = 'dokumenter'; }); await s.click('.btn:has-text("Legg til lenke")'); await s.fill('#f_tittel', 'Kvittering for kran på badet'); assert.deepEqual([await s.inputValue('#f_kategori'), await s.inputValue('#f_romId')], ['Kvittering', 'bad']);
  await s.selectOption('#f_kategori', 'Garanti'); await s.fill('#f_tittel', 'Kvittering stue'); assert.deepEqual([await s.inputValue('#f_kategori'), await s.inputValue('#f_romId')], ['Garanti', 'stue']); await s.context().close();
});

test('Bokstaver skrevet rett etter «Hvor er …» går ikke tapt, og å forlate Plan avslutter innleggingen', async () => {
  const s = await side(MOBIL); await s.evaluate(() => { location.hash = 'oversikt'; }); await s.waitForSelector('.hjem-sok'); assert.equal(await s.evaluate(() => { document.querySelector('.hjem-sok').click(); return document.activeElement.id; }), 'plan_sok');
  await s.keyboard.type('ny stikkontakt i stua'); assert.equal(await s.inputValue('#plan_sok'), 'ny stikkontakt i stua'); await s.click('[role=option]:has-text("Ny stikkontakt")'); await s.waitForSelector('.btn:has-text("Bytt type")');
  await s.evaluate(() => { location.hash = 'oversikt'; }); await s.waitForSelector('.hjem-sok'); await s.click('.hjem-sok'); await s.keyboard.type('komf'); assert.equal(await s.inputValue('#plan_sok'), 'komf'); assert.equal(await s.locator('.btn:has-text("Bytt type")').count(), 0); await s.context().close();
});

test('Rom, kurs og punkt uten navn, etasje eller mål: hver side står, uten «undefined»', async () => {
  const s = await side(MOBIL); await s.evaluate(() => { const { S } = window.SV; for (const k of Object.keys(S)) if (k !== 'meta') S[k] = {}; Object.assign(S, { meta: {}, rom: { a: { navn: 'Stue', etasje: '1. etasje' }, b: { etasje: '1. etasje', plan: { x: 0, y: 0, b: 3, d: 2 } }, c: {} }, skap: { h: {} }, kurser: { k: { skapId: 'h' } }, punkter: { p: { romId: 'a', type: 'Stikkontakt', kursId: 'k' }, r: { romId: 'b' } } }); });
  for (const v of ['oversikt', 'plan', 'rom', 'kurser', 'husboka', 'lapper', 'lapper/smaa', 'lapper/skap', 'utskrift', 'kartlegg', 'kartlegg/b']) { await s.evaluate((x) => { location.hash = x; }, v); await s.waitForTimeout(80); const x = await s.evaluate(() => { const e = document.getElementById('view'); return e.innerText + [...e.querySelectorAll('[aria-label]')].map((a) => a.getAttribute('aria-label')).join(' '); }); assert.ok(x.length > 30 && !/undefined|NaN|kunne ikke vises/.test(x), v + ': ' + (/.{0,40}(undefined|NaN|kunne ikke vises)/.exec(x) || [''])[0]); }
  await s.context().close();
});

test('Kartlegging: et trykk rett etter at rommet åpnes, går ikke tapt selv om nettleseren er sen med å tegne', async () => {
  const s = await side(MOBIL); await s.evaluate(() => { window.requestAnimationFrame = (f) => setTimeout(() => f(performance.now()), 400); window.SV.hvor.flytt('p18'); }); await s.waitForSelector('.kl-flate'); const b = await s.locator('.kl-flate').boundingBox(); await s.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await s.waitForFunction(() => window.SV.S.punkter.p18.pos, null, { timeout: 1500 }); await s.context().close();
});
