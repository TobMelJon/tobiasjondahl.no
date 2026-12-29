/* Veggmaterialer, målepunkter og målerunden på telefon. Alt er oppdiktet. Kjøres med: node --test hus/test/malerunde.test.mjs */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { tjener, chromium, MOBIL, PC, vokt } from './hjelp.mjs';
import { flett } from '../js/flett.js';

let t, b; const feil = [];
before(async () => { t = await tjener(); b = await chromium.launch(); });
after(async () => { await b.close(); t.stopp(); assert.deepEqual(feil, []); });
const side = async (valg, hash = 'nett') => { const c = await b.newContext(valg), s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '?demo#' + hash); await s.waitForSelector(hash === 'plan' ? '.p-gruppe' : '.nk'); return s; };
const kjor = (s, fn, ...a) => s.evaluate(`(() => { const V = window.SV, S = V.S; const r = (${fn})(V, S, V.nettkart.modell, ...${JSON.stringify(a)}); V.render(); return r; })()`);
const bredde = (s) => s.evaluate(() => document.documentElement.scrollWidth - innerWidth);
/* en ren etasje: tre rom på rad med vegger imellom, noden lengst til venstre, og ingen andre etasjer */
const RAD = `(V, S) => { for (const k of Object.keys(S.apninger)) V.remove('apninger', k); for (const k of Object.keys(S.nettmal)) V.remove('nettmal', k); for (const k of Object.keys(S.nett)) V.remove('nett', k); for (const k of Object.keys(S.rom)) V.remove('rom', k);
  V.write('meta', 'bygg', { ...S.meta.bygg, omriss: undefined }); ['a', 'b', 'c'].forEach((k, i) => V.write('rom', k, { navn: 'Rom ' + k, etasje: '1. etasje', plan: { x: i * 4.1, y: 0, b: 4, d: 4, malt: true } })); V.write('nett', 'n', { navn: 'Node', type: 'Wifi-node', romId: 'a', merke: '00:01', forelderId: '', pos: { x: 0.25, y: 0.5 } }); }`;

test('tettere vegg gir svakere signal bak, og unntaket for én vegg gjelder foran det vanlige i etasjen', async () => {
  const s = await side(PC); await kjor(s, RAD); const r = await kjor(s, `(V, S, m) => { const n = () => { const a = m(); return a.niva(a.noder[0], '1. etasje', 6, 2); }, ut = { ingen: n() }; V.write('meta', 'bygg', { ...S.meta.bygg, veggtype: { '1. etasje': 'gips' } }); ut.gips = n(); V.vegg.sett('b', 'a', 'betong'); ut.betong = n(); ut.db = V.vegg.DB; ut.rom = [S.rom.a.veggtyper, S.rom.b.veggtyper]; ut.begge = [V.vegg.type('a', 'b'), V.vegg.type('b', 'a'), V.vegg.type('b', 'c')]; V.vegg.sett('a', 'b', ''); ut.felt = 'veggtyper' in S.rom.a; return ut; }`);
  const naer = (a, x) => assert.ok(Math.abs(a - x) < 1e-6, a + ' ' + x); naer(r.ingen - r.gips, r.db.gips - r.db.vegg); naer(r.gips - r.betong, r.db.betong - r.db.gips);
  assert.deepEqual(r.rom, [{ b: 'betong' }, undefined], 'ett svar, alltid på samme rom'); assert.deepEqual(r.begge, ['betong', 'betong', 'gips']); assert.equal(r.felt, false, 'feltet forsvinner når unntaket tas bort'); await s.context().close();
});
test('åpning og dør demper lite, og dekket mellom etasjene følger materialet', async () => {
  const s = await side(PC); await kjor(s, RAD); const r = await kjor(s, `(V, S, m) => { V.vegg.sett('a', 'b', 'betong'); const n = (e = '1. etasje') => { const a = m(); return a.niva(a.noder[0], e, 6, 2); }, ut = { vegg: n() }, hull = (type) => V.write('apninger', 'h', { etasje: '1. etasje', type, x1: 4.05, y1: 1.5, x2: 4.05, y2: 2.5 }); hull('åpning'); ut.apning = n(); hull('dør'); ut.dor = n(); hull('vindu'); ut.vindu = n();
    V.write('rom', 'opp', { navn: 'Oppe', etasje: '2. etasje', plan: { x: 0, y: 0, b: 12, d: 4 } }); ut.dekke = n('2. etasje'); V.write('meta', 'bygg', { ...S.meta.bygg, dekketype: { '2. etasje': 'tre' } }); ut.tre = n('2. etasje'); V.write('meta', 'bygg', { ...S.meta.bygg, dekketype: { '2. etasje': 'betong' } }); ut.betong = n('2. etasje'); ut.db = V.vegg.DB; return ut; }`);
  const lik = (a, x, m) => assert.ok(Math.abs(a - x) < 1e-6, m + ' ' + a); lik(r.apning - r.vegg, r.db.betong - r.db.apning, 'åpning'); lik(r.dor - r.vegg, r.db.betong - r.db.dor, 'dør'); lik(r.vindu, r.vegg, 'vindu'); lik(r.tre - r.dekke, r.db.dekke - r.db['dekke-tre'], 'tre'); lik(r.tre - r.betong, r.db['dekke-betong'] - r.db['dekke-tre'], 'betong'); await s.context().close();
});
test('Plan: trykk på veggen, velg materiale fra begge sider, og angre', async () => {
  const s = await side(PC, 'plan'); await s.evaluate(() => { Object.assign(SV.ui.plan, { etasje: '1. etasje', rediger: true, valgt: null }); SV.valg.velg('tegne', 'paa'); }); await s.waitForTimeout(500);
  const pkt = await s.evaluate(() => { const o = SV.vegg.mellom('1. etasje').find((x) => x.a === 'bad' && x.b === 'stue'), [x1, y1, x2, y2] = o.linjer[0], m = document.querySelector('.p-etasje:not(.p-gammel)').getScreenCTM(), p = new DOMPoint((x1 + (x2 - x1) * 0.3) * 40, (y1 + (y2 - y1) * 0.3) * 40).matrixTransform(m); return [p.x, p.y]; });
  await s.mouse.click(...pkt); assert.match(await s.textContent('.ark-hode'), /Veggen mellom Bad og Stue/); assert.equal(await s.locator('.p-veggvalgt').count() > 0, true); await s.click('#vegg_betong'); assert.deepEqual(await s.evaluate(() => SV.S.rom.bad.veggtyper), { stue: 'betong' }); assert.equal(await s.getAttribute('#vegg_betong', 'aria-pressed'), 'true');
  await s.evaluate(() => { SV.ui.plan.vegg = null; SV.ui.plan.valgt = 'stue'; SV.render(); }); assert.match(await s.textContent('#veggrad_bad'), /Mot Bad.*Betong/); await s.click('#veggrad_bad'); await s.click('#vegg_mur'); assert.deepEqual(await s.evaluate(() => [SV.S.rom.bad.veggtyper, SV.S.rom.stue.veggtyper]), [{ stue: 'mur' }, undefined]);
  await s.evaluate(() => SV.steg.bak()); assert.deepEqual(await s.evaluate(() => SV.S.rom.bad.veggtyper), { stue: 'betong' }); await s.context().close();
});
test('skjemaet for det vanlige i hver etasje lagrer bare det som er valgt, og rører ikke resten av bygget', async () => {
  const s = await side(MOBIL); const foer = await s.evaluate(() => SV.S.meta.bygg); await s.click('text=Vegger og dekker'); await s.selectOption('#f_v1', 'trepanel'); await s.selectOption('#f_d1', 'betong'); await s.click('#dlg button[type=submit]');
  assert.deepEqual(await s.evaluate(() => SV.S.meta.bygg), { ...foer, veggtype: { '1. etasje': 'trepanel' }, dekketype: { '1. etasje': 'betong' } }); await s.click('text=Vegger og dekker'); await s.selectOption('#f_v1', ''); await s.selectOption('#f_d1', ''); await s.click('#dlg button[type=submit]'); assert.deepEqual(await s.evaluate(() => SV.S.meta.bygg), foer); await s.context().close();
});
test('flere målinger i samme rom gjelder der de er tatt, og en ny samme sted overtar', async () => {
  const s = await side(PC); await kjor(s, RAD); const r = await kjor(s, `(V, S, m) => { const mal = (id, x, dbm, dato = '2026-01-01') => V.write('nettmal', id, { sted: 'Rom c', romId: 'c', dbm, dato, ...(x == null ? {} : { pos: { x, y: 0.5 } }) }); mal('uten', null, -60); const ut = { uten: m().verdi('1. etasje', 10.2, 2) }; mal('v', 0.1, -55, '2026-01-02'); mal('h', 0.9, -75, '2026-01-02'); const a = m(); ut.v = a.verdi('1. etasje', 8.6, 2); ut.h = a.verdi('1. etasje', 11.8, 2); ut.antall = a.malt.length; mal('h2', 0.92, -70, '2026-01-03'); ut.ny = m().verdi('1. etasje', 11.88, 2); ut.antall2 = m().malt.length; return ut; }`);
  assert.deepEqual(r, { uten: -60, v: -55, h: -75, antall: 2, ny: -70, antall2: 2 }); assert.match(await s.getAttribute('#nk_c', 'aria-label'), /2 målinger, fra .70 dBm til .55 dBm/); assert.equal(await s.locator('.nk-maalt').count(), 2);
  await s.focus('#nk_c'); await s.keyboard.press('Enter'); assert.equal(await s.locator('#nk_panel li').count(), 2); await s.click('#nk_panel li >> nth=0 >> text=Rediger'); await s.selectOption('#f_romId', 'b'); await s.click('#dlg button[type=submit]'); assert.equal(await s.evaluate(() => Object.values(SV.S.nettmal).some((x) => x.romId === 'b' && x.pos)), false, 'stedet hører til det gamle rommet'); await s.context().close();
});
test('stedet for målingen ligger fast når en vegg flyttes, og feltene flettes', async () => {
  const s = await side(PC); const r = await kjor(s, `(V, S) => { V.write('nettmal', 'm1', { ...S.nettmal.m1, pos: { x: 0.5, y: 0.5 } }); const p = S.rom.stue.plan, i = V.geo.vegger(p).findIndex((v) => v.nx < -0.9), u = V.geo.flyttVegg('stue', i, 1), n = u.rom.stue.plan; return [p.x + p.b / 2, n.x + u.nettmal.m1.pos.x * n.b, u.m]; }`); assert.ok(Math.abs(r[2]) > 0.3 && Math.abs(r[0] - r[1]) < 0.01, JSON.stringify(r)); await s.context().close();
  assert.deepEqual(flett({ navn: 'A' }, { navn: 'A', veggtyper: { b: 'mur' } }, { navn: 'A2' }), { data: { navn: 'A2', veggtyper: { b: 'mur' } }, konflikter: [] });
});
test('dempingen tilpasses først med seks målinger, og finner da en vegg som demper mer enn tabellen', async () => {
  const s = await side(PC); await kjor(s, RAD); const r = await kjor(s, `(V, S, m) => { V.write('meta', 'bygg', { ...S.meta.bygg, veggtype: { '1. etasje': 'mur' } }); const sann = 14, n = { x: 1, y: 2 }, ut = [], steder = [['a', .75, .5], ['b', .25, .3], ['b', .75, .7], ['c', .25, .3], ['c', .75, .6], ['a', .5, .9], ['b', .5, .1], ['c', .5, .9]];
    steder.forEach(([rom, x, y], i) => { const p = S.rom[rom].plan, d = Math.hypot(p.x + x * p.b - n.x, y * p.d - n.y), vegger = { a: 0, b: 1, c: 2 }[rom]; V.write('nettmal', 'x' + i, { sted: rom, romId: rom, node: '00:01', dato: '2026-01-0' + (i + 1), dbm: Math.round(-40 - 24 * Math.log10(Math.max(1, d)) - vegger * sann), pos: { x, y } }); const a = m(); ut.push([a.tilpasset, a.db.mur]); }); return { ut, tabell: V.vegg.DB.mur }; }`);
  assert.deepEqual(r.ut.slice(0, 5), Array(5).fill([0, r.tabell])); assert.equal(r.ut[5][0], 6); assert.ok(r.ut[7][1] > 11 && r.ut[7][1] < 16, 'mur ' + r.ut[7][1]); assert.match(await s.locator('.nk-om').innerText(), /tilpasset etter 8 målinger/); await s.context().close();
});
test('målerunden på telefon: forslag, trykk på kartet, skriv tallet, lagre og neste', async () => {
  const s = await side(MOBIL); await s.click('text=Målerunde'); await s.waitForSelector('#malerunde'); await s.click('#malerunde .segment >> text=1. etasje'); assert.ok(await s.locator('.nk-forslag').count() > 0); assert.equal(await bredde(s), 0);
  /* det første forslaget er langt fra det som alt er målt */
  const f = await s.evaluate(() => { const l = SV.malerunde.forslag('1. etasje'), a = SV.nettkart.modell(); return { u: l.map((o) => o.u), n: l.length, m: a.malt.filter((x) => x.e === '1. etasje').map((m) => Math.hypot(m.x - l[0].x, m.y - l[0].y)) }; }); assert.ok(f.n >= 1 && f.n <= 3 && f.m.every((d) => d > 2.5), JSON.stringify(f));
  const n = await s.evaluate(() => Object.keys(SV.S.nettmal).length), k = await s.locator('#nk_stue').boundingBox(); await s.touchscreen.tap(k.x + k.width * 0.3, k.y + k.height * 0.8); await s.waitForSelector('#mr_dbm'); assert.match(await s.locator('.mr-skjema h3').innerText(), /Her i Stue/); assert.equal(await s.evaluate(() => document.activeElement.id), 'mr_dbm');
  await s.click('#mr_lagre'); assert.match(await s.innerText('#mr_feil'), /Skriv signalet/); await s.fill('#mr_dbm', '58'); await s.selectOption('#mr_node', '00:01'); await s.fill('#mr_ned', '210,5'); assert.equal(await bredde(s), 0); await s.click('#mr_lagre'); await s.waitForFunction(() => !document.querySelector('#mr_dbm'));
  const m = await s.evaluate(() => Object.values(SV.S.nettmal).find((x) => x.dbm === -58)); assert.deepEqual([m.romId, m.sted, m.node, m.ned, m.ping], ['stue', 'Stue', '00:01', 210.5, null]); assert.ok(m.pos.x >= 0 && m.pos.x <= 1 && m.pos.y >= 0 && m.pos.y <= 1 && !(m.pos.x === 0.5 && m.pos.y === 0.5), JSON.stringify(m.pos)); assert.equal(await s.evaluate(() => Object.keys(SV.S.nettmal).length), n + 1);
  /* stedet er der fingeren var, også når kartet er lagt på høykant */
  const v = await s.evaluate(() => { const c = document.querySelector('.nk-maalt circle').getBoundingClientRect(); return [c.x + c.width / 2, c.y + c.height / 2]; }), k2 = await s.locator('#nk_stue').boundingBox(); assert.ok(Math.abs(v[0] - k2.x - k2.width * 0.3) < 4 && Math.abs(v[1] - k2.y - k2.height * 0.8) < 4, JSON.stringify([v, k2]));
  await s.click('#toast button'); assert.equal(await s.evaluate(() => Object.keys(SV.S.nettmal).length), n, 'angret'); await s.context().close();
});
test('målerunden med tastatur, og hjelpen om hvor tallet står', async () => {
  const s = await side(PC, 'nett/runde'); await s.focus('#nk_forslag_1'); await s.keyboard.press('Enter'); await s.waitForSelector('#mr_dbm'); await s.keyboard.type('-61'); await s.keyboard.press('Enter'); await s.waitForFunction(() => Object.values(SV.S.nettmal).some((x) => x.dbm === -61 && x.pos)); await s.click('#mr_hvor summary'); assert.match(await s.innerText('#mr_hvor'), /WiFiman[\s\S]*AirPort Utility/); await s.click('text=Ferdig'); await s.waitForSelector('#nettkart'); await s.context().close();
});
test('sikkerhetskopien har med materialene og målestedene', async () => {
  const s = await side(PC); const r = await kjor(s, `(V, S) => { V.vegg.sett('stue', 'bad', 'betong'); V.write('meta', 'bygg', { ...S.meta.bygg, dekketype: { '2. etasje': 'tre' } }); V.write('nettmal', 'm1', { ...S.nettmal.m1, pos: { x: 0.2, y: 0.3 } }); const k = JSON.parse(V.jsonKopi()); return [k.rom.bad.veggtyper, k.meta.bygg.dekketype, k.nettmal.m1.pos]; }`); assert.deepEqual(r, [{ stue: 'betong' }, { '2. etasje': 'tre' }, { x: 0.2, y: 0.3 }]); await s.context().close();
});
test('«Koblet til» viser slutten av adressen, og signalet kan stå tomt når ping og ned er fylt ut', async () => {
  const s = await side(MOBIL); await s.evaluate(() => { const S = SV.S; SV.write('nett', 'n3', { ...S.nett.n3, merke: 'Eksempel, 02:00:00:AA:BB:0C' }); SV.write('nett', 'n4', { ...S.nett.n4, merke: '' }); SV.ui.malerunde.etasje = '1. etasje'; SV.go('nett/runde'); });
  await s.focus('#nk_stue'); await s.keyboard.press('Enter'); await s.waitForSelector('#mr_dbm'); const v = await s.locator('#mr_node option').allInnerTexts(); assert.ok(v.includes('Node i stua (bb:0c)') && v.includes(await s.evaluate(() => SV.S.nett.n4.navn)), v.join('|'));
  await s.fill('#mr_ping', '7'); await s.click('#mr_lagre'); assert.match(await s.innerText('#mr_feil'), /både ping og ned/); await s.fill('#mr_ned', '183'); await s.click('#mr_lagre'); await s.waitForFunction(() => !document.querySelector('#mr_dbm'));
  const r = await s.evaluate(() => { const m = Object.values(SV.S.nettmal).find((x) => x.ned === 183); return [m.dbm, m.ping, SV.nett.sisteFor('stue').dbm]; }); assert.deepEqual(r, [null, 7, -46], 'signalet fra før gjelder fortsatt');
  await s.evaluate(() => { SV.remove('nettmal', 'm1'); Object.assign(SV.ui.plan, { etasje: '1. etasje' }); SV.ui.plan.lag.nett = true; SV.go('plan'); }); await s.waitForSelector('.p-gruppe'); assert.doesNotMatch(await s.locator('#view, main').first().textContent(), /null|NaN|undefined/); await s.context().close();
});
test('forslagene i målerunden ligger ikke oppå romnavn eller tall', async () => {
  for (const valg of [MOBIL, PC]) { const s = await side(valg, 'nett/runde'); for (const e of await s.evaluate(() => SV.nettkart.etasjer().filter((x) => x !== 'Ute'))) {
    await s.evaluate((x) => { SV.ui.malerunde.etasje = x; SV.render(); }, e); const r = await s.evaluate(() => { const bx = (x) => x.getBoundingClientRect(), ut = []; for (const f of document.querySelectorAll('.nk-forslag > circle:not(.nk-treff)')) for (const n of document.querySelectorAll('.nk-tekst, .nk-navn')) { const a = bx(f), b = bx(n), w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top); if (w > 3 && h > 3) ut.push(n.textContent + ' ' + w.toFixed() + 'x' + h.toFixed()); } return ut; }); assert.deepEqual(r, [], e); } await s.context().close(); }
});
