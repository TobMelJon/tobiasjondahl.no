/* Dra, klype og gå videre i Kartlegg, og prikken i målerunden. Alt er oppdiktet. Kjøres med: node --test hus/test/dra.test.mjs */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { tjener, chromium, MOBIL, PC, vokt } from './hjelp.mjs';

let t, b; const feil = [];
before(async () => { t = await tjener(); b = await chromium.launch(); });
after(async () => { await b.close(); t.stopp(); assert.deepEqual(feil, []); });
const side = async (valg, hash) => { const c = await b.newContext(valg), s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '?demo#oversikt'); await s.waitForSelector('.kl-kort');
  await s.evaluate(() => { const V = window.SV, S = V.S; for (const c2 of ['punkter', 'nett']) for (const [k, x] of Object.entries(S[c2])) if (x.romId === 'stue') V.remove(c2, k); V.write('punkter', 'p1', { navn: 'Prøvestikk', type: 'Stikkontakt', romId: 'stue', kursId: '', notat: 'n', pos: { x: 0.3, y: 0.7, z: 0.4 } }); V.write('punkter', 'p2', { navn: 'Prøvelys', type: 'Lys', romId: 'stue', kursId: '', pos: { x: 0.7, y: 0.8 } }); });
  await s.evaluate((x) => window.SV.go(x), hash); return s; };
const pkt = (s, id) => s.evaluate((i) => { const c = document.querySelector(`[data-ting="${i}"] circle`).getBoundingClientRect(); return { x: c.x + c.width / 2, y: c.y + c.height / 2 }; }, id);
const iRom = (s, rom, x, y) => s.evaluate(([r, u, v]) => { const g = document.querySelector('.kl-hus3').getScreenCTM(), p = window.SV.S.rom[r].plan, q = new DOMPoint((p.x + p.b * u) * 40, (p.y + p.d * v) * 40).matrixTransform(g); return { x: q.x, y: q.y }; }, [rom, x, y]);
const pos = (s, id) => s.evaluate((i) => window.SV.S.punkter[i].pos, id), bilde = (s) => s.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok))));
/* en finger eller mus, etter hva siden er åpnet med */
const peker = async (s, touch) => { if (!touch) return { ned: async (p) => { await s.mouse.move(p.x, p.y); await s.mouse.down(); }, til: (p) => s.mouse.move(p.x, p.y, { steps: 4 }), opp: () => s.mouse.up() };
  const c = await s.context().newCDPSession(s), send = (type, l) => c.send('Input.dispatchTouchEvent', { type, touchPoints: l.map((p, id) => ({ ...p, id })) }); let sist; return { ned: (p) => { sist = p; return send('touchStart', [p]); }, til: async (p) => { for (let i = 1; i < 5; i++) await send('touchMove', [{ x: sist.x + (p.x - sist.x) * i / 4, y: sist.y + (p.y - sist.y) * i / 4 }]); sist = p; }, opp: () => send('touchEnd', []), avbryt: () => send('touchCancel', []), send }; };

for (const [navn, valg] of [['telefon', MOBIL], ['PC', PC]]) test(`${navn}: et merke dras dit det skal stå, fester seg til veggen, og angres i ett steg`, async () => {
  const s = await side(valg, 'kartlegg/stue'); await s.waitForSelector('[data-ting=p1]'); const f = await peker(s, valg === MOBIL), fra = await pkt(s, 'p1'), til = await iRom(s, 'stue', 0.02, 0.6);
  await f.ned(fra); await f.til(til); await bilde(s); assert.deepEqual(await pos(s, 'p1'), { x: 0.3, y: 0.7, z: 0.4 }, 'lagres ikke før fingeren slippes'); assert.equal(await s.locator('.kl-merke.dras').count(), 1); assert.equal(await s.evaluate(() => window.SV.ui.laas), true);
  /* en endring fra nettet tar ikke draget */
  await s.evaluate(() => { document.querySelector('.kl-rom').dataset.lapp = '1'; window.SV.S.rom.stue.notat = 'fra nettet'; window.SV.scheduleRender(); }); await bilde(s); assert.equal(await s.evaluate(() => document.querySelector('.kl-rom').dataset.lapp), '1');
  await f.opp(); await s.waitForSelector('#kl_navn'); const p = await pos(s, 'p1'), v = await s.evaluate(() => window.SV.S.rom.stue.plan.b); assert.ok(Math.abs(p.x * v - 0.04) < 0.011, 'på veggen ' + p.x * v); assert.ok(Math.abs(p.y - 0.6) < 0.03); assert.equal(p.z, 0.4, 'høyden står'); assert.equal(await s.evaluate(() => window.SV.S.punkter.p1.notat), 'n'); assert.equal(await s.evaluate(() => window.SV.ui.laas), false);
  await s.click('#kl_angre'); assert.deepEqual(await pos(s, 'p1'), { x: 0.3, y: 0.7, z: 0.4 });
  /* utenfor rommet blir det på veggen i sitt eget rom */
  await f.ned(await pkt(s, 'p1')); const ut = await iRom(s, 'stue', -0.1, 0.5); await f.til({ x: Math.max(4, ut.x), y: ut.y }); await f.opp(); await s.waitForSelector('#kl_navn'); const q = await pos(s, 'p1'); assert.ok(q.x >= 0 && q.x < 0.02, JSON.stringify(q)); assert.equal(await s.evaluate(() => window.SV.S.punkter.p1.romId), 'stue'); await s.context().close();
});
test('et trykk på merket velger som før, og et avbrutt drag endrer ingenting', async () => {
  const s = await side(MOBIL, 'kartlegg/stue'); await s.waitForSelector('[data-ting=p1]'); const f = await peker(s, true), p = await pkt(s, 'p1'); await f.ned(p); await f.til({ x: p.x + 4, y: p.y + 3 }); await f.opp(); await s.waitForSelector('#kl_navn'); assert.equal(await s.inputValue('#kl_navn'), 'Prøvestikk'); assert.deepEqual(await pos(s, 'p1'), { x: 0.3, y: 0.7, z: 0.4 });
  await f.ned(await pkt(s, 'p2')); await f.til(await iRom(s, 'stue', 0.4, 0.6)); await f.avbryt(); await bilde(s); assert.deepEqual(await pos(s, 'p2'), { x: 0.7, y: 0.8 }); assert.equal(await s.locator('.kl-merke.dras').count(), 0); assert.equal(await s.evaluate(() => window.SV.ui.laas), false); await s.context().close();
});
test('også mens noe annet venter på plass, kan et merke dras, og det som venter står klart etterpå', async () => {
  const s = await side(MOBIL, 'oversikt'); await s.evaluate(() => { window.SV.write('punkter', 'los', { navn: 'Løst stikk', type: 'Stikkontakt', romId: 'stue', kursId: '' }); window.SV.go('kartlegg/stue'); }); await s.waitForSelector('text=Trykk der Løst stikk er'); const f = await peker(s, true); await f.ned(await pkt(s, 'p2')); await f.til(await iRom(s, 'stue', 0.45, 0.6)); await f.opp(); await s.waitForSelector('text=Prøvelys er flyttet'); assert.ok(Math.abs((await pos(s, 'p2')).x - 0.45) < 0.02);
  const g = await iRom(s, 'stue', 0.2, 0.85); await f.ned(g); await f.opp(); await s.waitForFunction(() => window.SV.S.punkter.los.pos); await s.context().close();
});
test('tom flate flytter kartet, to fingre zoomer, og et trykk i naborommet bytter til det', async () => {
  const s = await side(MOBIL, 'kartlegg/stue'); await s.waitForSelector('[data-ting=p1]'); const f = await peker(s, true), a = await iRom(s, 'stue', 0.5, 0.6), foer = await pkt(s, 'p1'); assert.equal(await s.isVisible('#kl_hele'), false);
  await f.ned(a); await f.til({ x: a.x + 5, y: a.y + 90 }); await f.opp(); await bilde(s); const etter = await pkt(s, 'p1'); assert.ok(Math.abs(etter.y - foer.y - 90) < 2 && Math.abs(etter.x - foer.x - 5) < 2, JSON.stringify([foer, etter])); assert.equal(await s.evaluate(() => window.SV.ui.runde.sted), null, 'ikke noe nytt punkt');
  const mal = () => s.evaluate(() => document.querySelector('.kl-hus3').getScreenCTM().a), m0 = await mal(), k = await s.locator('.kl-flate').boundingBox(), cx = k.x + k.width / 2, cy = k.y + k.height / 2;
  await f.send('touchStart', [{ x: cx - 80, y: cy }, { x: cx + 80, y: cy }]); await f.send('touchMove', [{ x: cx - 60, y: cy }, { x: cx + 60, y: cy }]); await f.send('touchMove', [{ x: cx - 40, y: cy }, { x: cx + 40, y: cy }]); await f.send('touchEnd', []); await bilde(s); assert.ok(Math.abs((await mal()) / m0 - 0.5) < 0.03, 'zoomet ut'); assert.equal(await s.evaluate(() => window.SV.ui.runde.sted), null);
  const n = await iRom(s, 'kjokken', 0.5, 0.5); await f.ned(n); await f.opp(); await s.waitForSelector('h1:has-text("Kjøkken")'); assert.equal(await s.evaluate(() => location.hash), '#kartlegg/kjokken'); assert.equal(await s.isVisible('#kl_hele'), false, 'det nye rommet vises helt');
  await s.click('#kl_inn'); await bilde(s); await s.waitForSelector('#kl_hele'); await s.click('#kl_hele'); assert.equal(await s.isVisible('#kl_hele'), false); assert.equal(await s.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); await s.context().close();
});
test('PC: hjulet zoomer der musa er, og tegningen kan ikke forsvinne', async () => {
  const s = await side(PC, 'kartlegg/stue'); await s.waitForSelector('[data-ting=p1]'); const p = await pkt(s, 'p1'); await s.mouse.move(p.x, p.y); await s.mouse.wheel(0, -200); await bilde(s); const q = await pkt(s, 'p1'); assert.ok(Math.hypot(p.x - q.x, p.y - q.y) < 3, 'punktet under musa står'); const a = await iRom(s, 'stue', 0.5, 0.6), f = await peker(s, false);
  for (let i = 0; i < 6; i++) { await f.ned(a); await f.til({ x: a.x - 400, y: a.y }); await f.opp(); } await bilde(s); const [g, k] = await s.evaluate(() => ['.kl-hus3', '.kl-flate'].map((x) => { const r = document.querySelector(x).getBoundingClientRect(); return [r.left, r.right]; })); assert.ok(g[1] > k[0] + 100 && g[0] < k[1], JSON.stringify([g, k])); await s.context().close();
});
test('tastatur: Enter velger merket, og pilene flytter det 5 cm med ett angresteg', async () => {
  const s = await side(PC, 'kartlegg/stue'); await s.waitForSelector('[data-ting=p1]'); const pl = await s.evaluate(() => window.SV.S.rom.stue.plan); await s.focus('[data-ting=p1]'); await s.keyboard.press('Enter'); await s.waitForSelector('#kl_navn'); assert.equal(await s.evaluate(() => document.activeElement.dataset.ting), 'p1');
  for (const k of ['ArrowRight', 'ArrowRight', 'ArrowDown']) { await s.keyboard.press(k); await bilde(s); } const p = await pos(s, 'p1'); assert.ok(Math.abs((p.x - 0.3) * pl.b - 0.1) < 0.012 && Math.abs((p.y - 0.7) * pl.d - 0.05) < 0.012, JSON.stringify(p)); assert.equal(await s.evaluate(() => document.activeElement.dataset.ting), 'p1');
  await s.click('#kl_angre'); assert.deepEqual(await pos(s, 'p1'), { x: 0.3, y: 0.7, z: 0.4 }); await s.context().close();
});
test('bare lese: merket kan åpnes og naborommet nås, men ingenting flyttes', async () => {
  const s = await side(PC, 'kartlegg/stue'); await s.waitForSelector('[data-ting=p1]'); await s.evaluate(() => { window.SV.ui.readOnly = true; window.SV.render(); }); await bilde(s); const f = await peker(s, false); await f.ned(await pkt(s, 'p1')); await f.til(await iRom(s, 'stue', 0.5, 0.6)); await f.opp(); await bilde(s); assert.deepEqual(await pos(s, 'p1'), { x: 0.3, y: 0.7, z: 0.4 });
  await s.evaluate(() => document.querySelector('#kl_hele').click()); await bilde(s); await f.ned(await pkt(s, 'p1')); await f.opp(); await s.waitForSelector('.kl-hode >> text=Prøvestikk'); assert.equal(await s.locator('#kl_navn').count(), 0); await s.context().close();
});
test('målerunden: prikken dras, også inn i et annet rom, og siden ruller ellers som vanlig', async () => {
  const s = await side(MOBIL, 'nett/runde'); await s.waitForSelector('#malerunde'); await s.evaluate(() => { window.SV.ui.malerunde.etasje = '1. etasje'; window.SV.render(); }); await s.focus('#nk_stue'); await s.keyboard.press('Enter'); await s.waitForSelector('#mr_prikk'); await s.fill('#mr_dbm', '58'); await s.evaluate(() => document.querySelector('#mr_kart').scrollIntoView({ block: 'start' })); await bilde(s);
  const f = await peker(s, true), midt = async (x) => { const r = await s.locator(x).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; }, sted = () => s.evaluate(() => window.SV.ui.malerunde.sted), p = await midt('#mr_prikk'), y0 = await s.evaluate(() => scrollY), foer = await sted();
  await f.ned(p); await f.til({ x: p.x - 20, y: p.y + 60 }); await f.opp(); assert.equal(await s.evaluate(() => scrollY), y0, 'siden står mens prikken dras'); const etter = await sted(), n = await midt('#mr_prikk'); assert.equal(etter.romId, 'stue'); assert.notDeepEqual(etter.pos, foer.pos); assert.ok(Math.hypot(n.x - p.x + 20, n.y - p.y - 60) < 3, JSON.stringify([p, n]));
  const kj = await midt('#nk_kjokken'); await f.ned(n); await f.til(kj); await f.opp(); assert.equal((await sted()).romId, 'kjokken'); assert.match(await s.innerText('.mr-skjema h3'), /Kjøkken/); assert.equal(await s.inputValue('#mr_dbm'), '58');
  await s.focus('#mr_prikk'); const a = (await sted()); await s.keyboard.press('ArrowDown'); await bilde(s); const c = await sted(); assert.ok(Math.abs(Math.hypot(c.x - a.x, c.y - a.y) - 0.05) < 0.002); assert.equal(await s.evaluate(() => document.activeElement.id), 'mr_prikk');
  /* et drag på kartet utenfor prikken ruller siden */
  const g = await midt('#nk_stue'); await f.ned(g); await f.til({ x: g.x, y: g.y - 160 }); await f.opp(); await s.waitForFunction((y) => scrollY > y + 40, y0); assert.equal((await sted()).romId, 'kjokken'); await s.click('#mr_lagre'); assert.equal(await s.evaluate(() => Object.values(window.SV.S.nettmal).find((x) => x.dbm === -58 && x.pos).romId), 'kjokken'); await s.context().close();
});
