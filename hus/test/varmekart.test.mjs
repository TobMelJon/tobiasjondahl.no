/* Varmekartet på Plan. Alt er oppdiktet. Kjøres med: node --test hus/test/varmekart.test.mjs */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { tjener, chromium, MOBIL, PC, vokt } from './hjelp.mjs';

let t, b; const feil = [];
before(async () => { t = await tjener(); b = await chromium.launch(); });
after(async () => { await b.close(); t.stopp(); assert.deepEqual(feil, []); });
const side = async (valg, q = '') => { const c = await b.newContext(valg), s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '?demo' + q + '#plan'); await s.waitForSelector('.p-gruppe'); await s.click('.segment >> text=1. etasje'); return s; };
/* Som det ekte huset: 15 punkter i flere rom, ingen satt på plass, uten watt, målinger, saker eller husets retning */
const tomt = (s) => s.evaluate(() => { const V = window.SV, S = V.S; for (const c of ['nett', 'nettmal', 'saker', 'vedlikehold']) for (const k of Object.keys(S[c])) V.remove(c, k); V.write('meta', 'sol', {}); Object.keys(S.punkter).forEach((k, n) => { if (n > 14) return V.remove('punkter', k); const x = { ...S.punkter[k] }; for (const f of ['pos', 'watt', 'kursId', 'testet']) delete x[f]; V.write('punkter', k, x); }); V.render(); });
/* Fargen midt i et sted i huset (meter), lest av lerretet */
const farge = (s, x, y) => s.evaluate(([x, y]) => { const l = document.querySelector('.kart-varme'), v = document.querySelector('.p-scene').getScreenCTM(), r = l.getBoundingClientRect(), M = window.SV.kart.M, p = new DOMPoint(x * M, y * M).matrixTransform(v), f = l.width / r.width; const k = document.createElement('canvas').getContext('2d', { willReadFrequently: true }); k.drawImage(l, -Math.round((p.x - r.x) * f), -Math.round((p.y - r.y) * f)); return [...k.getImageData(0, 0, 1, 1).data]; }, [x, y]);
const lys = (f) => f[0] + f[1] + f[2];

const slaaPaa = async (s) => { await s.click('#flere_lag'); await s.click('#flere_varmekart'); };
test('slås på med ett trykk: cellene lyser ved punktet, stopper ved veggen, og bare kartflaten blir mørk', async () => {
  const s = await side(MOBIL); const for_ = await s.evaluate(() => getComputedStyle(document.body).backgroundColor); await slaaPaa(s); await s.click('#varme_strom'); await s.waitForSelector('.kart.varme'); await s.waitForTimeout(600);
  const p = await s.evaluate(() => { const V = window.SV, q = V.liste('punkter').filter((x) => x.romId === 'kjokken' && x.watt > 1000 && V.sted(x))[0], r = V.S.rom.kjokken.plan; return { ...V.sted(q), r }; });
  const her = await farge(s, p.x + (p.r.x + p.r.b / 2 - p.x) * 0.2, p.y + (p.r.y + p.r.d / 2 - p.y) * 0.2); assert.ok(lys(her) > 350, 'lyser: ' + her);
  assert.equal((await farge(s, p.r.x - 1.2, p.r.y - 3))[3], 0, 'ingenting utenfor huset');
  const g = await s.evaluate(() => { const r = window.SV.S.rom.gang.plan; return [r.x + r.b * 0.2, r.y + r.d * 0.2]; }); assert.ok(lys(await farge(s, ...g)) < 160, 'gangen har ingenting');
  const bg = (v) => s.evaluate((v) => getComputedStyle(document.querySelector(v)).backgroundColor, v); assert.equal(await bg('body'), for_); assert.equal(await bg('.kart-flate'), 'rgb(11, 13, 14)'); assert.equal(await bg('.kart-ark'), 'rgb(255, 255, 255)');
  assert.equal(await s.locator('.p-mobel, .p-punkt').count(), 0); await s.click('#varmekart'); await s.waitForSelector('.p-punkt'); assert.equal(await s.locator('.kart.varme').count(), 0); await s.context().close();
});
test('et hus med tegnet omriss: ingenting av tegningen ligger over cellene', async () => {
  const s = await side(PC), midt = await s.evaluate(() => { const V = window.SV, l = V.liste('rom').filter((r) => r.etasje === '1. etasje' && V.geo.harPlan(r)).map((r) => r.plan), x0 = Math.min(...l.map((p) => p.x)) - 0.3, y0 = Math.min(...l.map((p) => p.y)) - 0.3, x1 = Math.max(...l.map((p) => p.x + p.b)) + 0.3, y1 = Math.max(...l.map((p) => p.y + p.d)) + 0.3; V.write('meta', 'bygg', { ...V.S.meta.bygg, yttervegg: 0.25, innervegg: 0.1, omriss: { '1. etasje': [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] } }); return V.S.rom.kjokken.plan; });
  await s.waitForSelector('.p-ukjent', { state: 'attached' }); await slaaPaa(s); await s.click('#varme_strom'); await s.waitForSelector('.kart.varme');
  /* alt som er tegnet midt i rommet over lerretet, må være gjennomsiktig */
  const over = await s.evaluate((r) => { const M = window.SV.kart.M, x = (r.x + r.b * 0.23) * M, y = (r.y + r.d * 0.27) * M; return [...document.querySelectorAll('.p-scene path, .p-scene rect, .p-scene polygon')].filter((e) => { const c = getComputedStyle(e); if (!e.getClientRects().length || c.visibility === 'hidden' || c.fill === 'none' || c.fill === 'transparent' || c.fill === 'rgba(0, 0, 0, 0)' || +c.fillOpacity === 0 || e.closest('clipPath, defs')) return false; const p = new DOMPoint(x, y).matrixTransform(document.querySelector('.p-scene').getScreenCTM()).matrixTransform(e.getScreenCTM().inverse()); return e.isPointInFill(p); }).map((e) => e.getAttribute('class')); }, midt);
  assert.deepEqual(over, []); await s.context().close();
});
test('sekskanter er standard, mønsteret byttes med ett trykk, og valgene huskes', async () => {
  const s = await side(PC); await slaaPaa(s); assert.equal(await s.getAttribute('#varme_form', 'aria-label'), 'Bytt til ruter'); const sum = () => s.evaluate(() => { return document.querySelector('.kart-varme').toDataURL(); });
  await s.click('#varme_punkter'); await s.waitForTimeout(600); const a = await sum(); await s.click('#varme_form'); await s.waitForTimeout(200); assert.notEqual(await sum(), a);
  await s.reload(); await s.waitForSelector('.kart.varme'); assert.equal(await s.getAttribute('#varme_form', 'aria-label'), 'Bytt til sekskanter'); assert.equal(await s.getAttribute('#varme_punkter', 'aria-pressed'), 'true'); await s.context().close();
});
test('et hus uten data: hvert lag sier hva som mangler, kartet blir ikke mørkt, og ingen tall er diktet opp', async () => {
  const s = await side(MOBIL); await tomt(s); await slaaPaa(s);
  for (const [k, tekst, knapp] of [['strom', 'Ingen punkter har watt ennå.', 'Legg inn watt'], ['nett', 'Nettet er ikke målt i noe rom ennå.', 'Ny måling'], ['sol', 'Husets retning er ikke lagt inn ennå.', 'Sett retningen'], ['saker', 'Ingen åpne saker eller frister er knyttet til et rom.', 'Ny sak']]) {
    await s.click('#varme_' + k); assert.equal(await s.locator('.varme-tekst p').innerText(), tekst); assert.equal(await s.locator('.varme-tekst .btn').innerText(), knapp); assert.equal(await s.locator('.kart.varme').count(), 0); assert.equal(await s.evaluate((k) => window.SV.varme._.LAG[k].lag().rom.size, k), 0);
  }
  /* «Strøm nå» bygger på eksempelet når Homey ikke er koblet til, og finnes derfor ikke i et ekte hus */
  assert.equal(await s.evaluate(() => { window.SV.ui.demo = false; const k = window.SV.smartStrom.kan(); window.SV.ui.demo = true; return k; }), false);
  await s.click('#varme_strom'); await s.click('.varme-tekst .btn'); const id = await s.evaluate(() => document.querySelector('#dlg label').textContent); await s.fill('#f_w0', '1500'); await s.click('#dlg button[type=submit]');
  await s.waitForSelector('.kart.varme'); assert.equal(await s.evaluate(() => Object.values(window.SV.S.punkter).filter((p) => p.watt === 1500).length), 1, id); assert.match(await s.locator('.varme-tekst').innerText(), /1 av \d+ punkter har watt/); await s.context().close();
});
test('punkter uten fast plass fyller rommet jevnt, og teller like mye som om de sto der', async () => {
  const s = await side(MOBIL); await tomt(s); await slaaPaa(s); await s.click('#varme_punkter'); await s.waitForSelector('.kart.varme'); assert.match(await s.locator('.varme-tekst').innerText(), /spredt jevnt i rommet/);
  const r = await s.evaluate(() => { const V = window.SV, d = V.varme._.data(), [id, o] = [...d.rom].find(([id]) => V.S.rom[id].etasje === '1. etasje'), p = V.S.rom[id].plan, v = V.varme._.styrke(o, d, V.geo.areal(p)); let sum = 0; const fast = V.varme._.styrke({ jevn: 0, pkt: [[0, 0, 1]] }, { maks: 1 }, 1); for (let x = -4; x < 4; x += 0.1) for (let y = -4; y < 4; y += 0.1) sum += fast(x, y) ** 2 * 0.01; return { lik: v(p.x + 0.3, p.y + 0.3) === v(p.x + p.b / 2, p.y + p.d / 2), n: +o.tekst, i: V.liste('punkter').filter((q) => q.romId === id && ['Lys', 'Stikkontakt'].includes(q.type)).length, over: v(p.x + 1, p.y + 1) ** 2 * d.maks * V.geo.areal(p), sum }; });
  assert.ok(r.lik); assert.equal(r.n, r.i); assert.ok(Math.abs(r.over - r.n * r.sum) < 0.1, JSON.stringify(r)); await s.context().close();
});
test('trykk åpner rommet, tallene står på rommene, og en skjermleser får dem med', async () => {
  const s = await side(MOBIL); await slaaPaa(s); await s.click('#varme_strom'); await s.waitForTimeout(600);
  const sum = await s.evaluate(() => window.SV.liste('punkter').filter((p) => p.romId === 'bad' && window.SV.erEl(p.type)).reduce((a, p) => a + (p.watt || 0), 0)), n = await s.locator('.p-tekst[data-navn=bad] .p-areal').textContent();
  assert.equal(n, sum >= 1000 ? String(Math.round(sum / 100) / 10).replace('.', ',') + ' kW' : sum + ' W'); assert.match(await s.getAttribute('.p-gruppe[data-rom=bad]', 'aria-label'), new RegExp('Strøm: ' + n + ' påstemplet')); assert.match(await s.getAttribute('.p-gruppe[data-rom=gang]', 'aria-label'), /Strøm: ingenting/);
  const k = await s.locator('.p-gruppe[data-rom=bad] .p-rom').boundingBox(); await s.mouse.click(k.x + k.width * 0.3, k.y + k.height * 0.3); await s.waitForSelector('.ark-hode h2:text-is("Bad")'); assert.equal(await s.locator('.kart.varme').count(), 1);
  /* skal du sette ut punkter, er kartet vanlig igjen */
  await s.evaluate(() => window.SV.settUt('bad')); await s.waitForFunction(() => !document.querySelector('.kart.varme')); await s.context().close();
});
test('sol og nett følger dataene: timer regnes av retning og vinduer, og bare målte rom lyser', async () => {
  const s = await side(PC), r = await s.evaluate(() => { const V = window.SV, L = V.varme._.LAG, a = [...L.sol.lag().rom.values()].map((x) => x.fast), n = L.nett.lag().rom, m = V.liste('rom').filter((x) => V.nett.sisteFor(x.id)).map((x) => x.id).sort(); const hus = V.S.meta.sol; V.write('meta', 'sol', { ...hus, hinder: Array(8).fill(89) }); const b = [...L.sol.lag().rom.values()].map((x) => x.fast); return { a, b, nett: [...n.keys()].sort(), m }; });
  assert.ok(r.a.length && r.a.some((x) => x > 0) && r.a.every((x) => x <= 1)); assert.ok(r.b.every((x) => x === 0), 'fjell rundt hele huset gir ingen sol'); assert.deepEqual(r.nett, r.m); await s.context().close();
});
test('cellene kan hentes uten å tegne: i meter, inne i rommet, med farge, og tomt lag sier hva som mangler', async () => {
  const s = await side(PC), hent = () => s.evaluate(() => { const V = window.SV, a = V.varme.celler('1. etasje', { lag: 'strom' }), b = V.varme.celler('1. etasje', { lag: 'nett', form: 'ruter' }); return { n: a.celler.length, inne: a.celler.every((c) => V.geo.inni(V.S.rom[c.rom].plan, c.x, c.y)), v: a.celler.every((c) => c.verdi === null || (c.verdi > 0 && c.verdi <= 1)), slukket: a.celler.some((c) => c.verdi === null), lys: a.celler.some((c) => c.verdi > 0.5), f: [V.varme.farge(1, 'strom'), V.varme.farge(null)], b: { n: b.celler.length, tom: b.tom, knapp: b.knapp && b.knapp[0] }, lag: V.varme.lagene().map((x) => x[0]), paa: V.varme.st.paa }; });
  const r = await hent(); assert.ok(r.n > 300 && r.inne && r.v && r.slukket && r.lys, JSON.stringify(r)); assert.deepEqual(r.f, ['rgb(255,242,204)', '#1b2023']); assert.ok(r.b.n > 300 && !r.b.tom); assert.ok(r.lag.includes('saker')); assert.equal(r.paa, false);
  await tomt(s); const q = await hent(); assert.deepEqual([q.b.n, q.b.tom, q.b.knapp], [0, 'Nettet er ikke målt i noe rom ennå.', 'Ny måling']); await s.context().close();
});
test('40 rom og 400 punkter: kartet flyttes uten at cellene regnes ut på nytt', async () => {
  const s = await side(MOBIL); await s.evaluate(() => { const V = window.SV; for (let i = 0; i < 40; i++) { V.S.rom['z' + i] = { navn: 'Rom ' + i, etasje: '1. etasje', plan: { x: 12 + (i % 8) * 4, y: Math.floor(i / 8) * 4, b: 3.8, d: 3.8 } }; for (let j = 0; j < 10; j++) V.S.punkter[`z${i}_${j}`] = { navn: 'P', type: 'Stikkontakt', romId: 'z' + i, watt: 100 * j, pos: { x: j / 10, y: 0.5 } }; } V.dataNr++; V.render(); });
  await slaaPaa(s); await s.click('#varme_strom'); await s.waitForTimeout(700);
  const m = await s.evaluate(async () => { const e = CanvasRenderingContext2D.prototype, g = e.clip; let klipp = 0; e.clip = function (...a) { klipp++; return g.apply(this, a); }; const v = document.querySelector('.planark'), r = v.getBoundingClientRect(), ev = (t, x) => v.dispatchEvent(new PointerEvent(t, { bubbles: true, pointerId: 1, isPrimary: true, button: 0, buttons: 1, clientX: r.x + 150 + x, clientY: r.y + 350 })); const l = document.querySelector('.kart-varme'), bilde = () => l.toDataURL(), rute = () => new Promise(requestAnimationFrame); const a = bilde(), t0 = performance.now(); ev('pointerdown', 0); for (let i = 1; i <= 60; i++) { ev('pointermove', i * 2); await rute(); } const ms = performance.now() - t0, c = bilde(); ev('pointerup', 120); e.clip = g; return { klipp, ms, flyttet: a !== c }; });
  assert.ok(m.flyttet); assert.equal(m.klipp, 0); assert.ok(m.ms < 6000, m.ms + ' ms for 60 bilder'); console.log('60 bilder:', Math.round(m.ms), 'ms'); await s.context().close();
});
