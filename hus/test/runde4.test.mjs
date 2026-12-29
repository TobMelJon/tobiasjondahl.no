// Virkelige veggtykkelser gjennom plan, kartlegging og målestokk, og punkter ute. node hus/test/runde4.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, tjener, vokt, MOBIL, PC } from './hjelp.mjs';

const t = await tjener(), b = await chromium.launch(), feil = [];
after(async () => { await b.close(); t.stopp(); });
const S = (s, vei) => s.evaluate((v) => v.split('.').reduce((a, k) => a && a[k], window.SV.S) ?? null, vei);
const naer = (a, e, d = 0.011) => assert.ok(Math.abs(a - e) <= d, `${a} skulle vært nær ${e}`);
/* Oppdiktet hus med innvendige mål. y = yttervegg, i = innervegg. Origo er husets ytre hjørne, og åpningene ligger midt i veggen. */
const hus = (y, i, malt = false) => {
  const r = (navn, x, yy, b1, d) => ({ navn, etasje: '1. etasje', del: 'Hoveddel', notat: '', plan: { x, y: yy, b: b1, d, malt } }), n = (v) => Math.round(v * 1000) / 1000, x2 = n(y + 4 + i), B = n(x2 + 3 + y), D = n(2 * y + 5), h = y / 2, a = (type, x1, y1, xx, yy) => ({ etasje: '1. etasje', type, x1: n(x1), y1: n(y1), x2: n(xx), y2: n(yy), bunn: type === 'dør' ? 0 : 0.9, topp: 2.1, notat: '' });
  return { meta: { bygg: { etasjer: [{ navn: '1. etasje', gulv: 0, hoyde: 2.4 }], yttervegg: y, innervegg: i, omriss: { '1. etasje': [[0, 0], [B, 0], [B, D], [0, D]] } } }, rom: { v: r('Vest', y, y, 4, 5), o: r('Øst', x2, y, 3, 5) },
    apninger: { vestvindu: a('vindu', h, y + 1, h, y + 2.2), forside: a('dør', y + 1, D - h, y + 2, D - h), mellom: a('dør', y + 4 + i / 2, y + 2, y + 4 + i / 2, y + 2.9), ostvindu: a('vindu', B - h, y + 3, B - h, y + 4), bak: a('vindu', x2 + 1, h, x2 + 2, h) }, punkter: { p: { navn: 'Stikk', romId: 'v', type: 'Stikkontakt', kursId: '', bekreftet: false, watt: null, notat: '', pos: { x: 0.01, y: 0.5 } } } };
};
async function side(data, valg = PC, vei = 'plan') {
  const s = await (await b.newContext(valg)).newPage(); vokt(s, feil); await s.goto(t.url + '?demo&tegne=paa#oversikt'); await s.waitForSelector('body:not(.stengt)');
  if (data) await s.evaluate((d) => { const { S, write } = window.SV; for (const c of ['rom', 'punkter', 'apninger', 'uteplasser', 'nett', 'kurser', 'skap', 'saker', 'nettmal', 'vedlikehold', 'dokumenter']) for (const id of Object.keys(S[c] || {})) if (!(d[c] || {})[id]) write(c, id, null); for (const [c, o] of Object.entries(d)) for (const [id, x] of Object.entries(o)) write(c, id, x); }, data);
  await s.waitForTimeout(100); await s.evaluate((v) => { location.hash = v; }, vei); await s.waitForSelector(vei.startsWith('plan') ? '.planark' : '.kl-rom-gulv'); return s;
}
const treff = (s, rom) => s.evaluate((rom) => { const { S, geo } = window.SV; return Object.keys(S.apninger).filter((k) => geo.vegger(S.rom[rom].plan).some((v) => geo.paaVegg(S.apninger[k], v))).sort(); }, rom);
const utenfor = (s, id, rom) => s.evaluate(([id, rom]) => { const { S, geo } = window.SV, a = S.apninger[id], v = geo.vegger(S.rom[rom].plan).find((w) => geo.paaVegg(a, w)); return v ? (a.x1 - v.x1) * v.nx + (a.y1 - v.y1) * v.ny : null; }, [id, rom]);

for (const [y, i] of [[0.15, 0.08], [0.25, 0.1], [0.4, 0.15]]) test(`yttervegg ${y} m: åpningene følger rommet, tegnes i kartleggingen, og tåler skjema og målestokk`, async () => {
  const s = await side(hus(y, i)); assert.deepEqual(await treff(s, 'v'), ['forside', 'mellom', 'vestvindu']); assert.deepEqual(await treff(s, 'o'), ['bak', 'mellom', 'ostvindu']);
  await s.click('text=Rediger plan');
  /* skjemaet beholder plassen midt i veggen, og en ny åpning havner der også */
  await s.click('.apn-rad:has-text("Vindu, Vest")'); await s.click('.ark-acts >> text=Alle mål'); assert.equal(await s.inputValue('#f_fra'), '1'); await s.fill('#f_fra', '1,5'); await s.click('#dlg .btn.primary'); naer(await S(s, 'apninger.vestvindu.x1'), y / 2); naer(await S(s, 'apninger.vestvindu.y1'), y + 1.5); await s.click('.ark-hode [aria-label="Lukk"]');
  for (const [vegg, fra, ventet] of [['v#0', '2', { y1: y / 2 }], ['v#1', '4', { x1: y + 4 + i / 2 }]]) { const foer = await s.evaluate(() => Object.keys(window.SV.S.apninger)); await s.click('text=Ny dør eller vindu'); await s.selectOption('#f_vegg', vegg); await s.fill('#f_fra', fra); await s.click('#dlg .btn.primary'); const ny = (await s.evaluate(() => Object.keys(window.SV.S.apninger))).find((k) => !foer.includes(k)); for (const [k, v] of Object.entries(ventet)) naer(await S(s, `apninger.${ny}.${k}`), v); await s.evaluate((id) => window.SV.remove('apninger', id), ny); }
  /* målestokk: veggene blir ikke tykkere, og ingen åpning mister rommet sitt */
  await s.click('text=Juster målestokken'); assert.match(await s.textContent('#ms_valg'), /Hele etasjen utvendig, fra venstre til høyre/); await s.selectOption('#ms_valg', 'v#0'); await s.fill('#ms_mal', '6'); assert.equal(await s.locator('.ms .flag.warn').count(), 0); await s.click('text=Lagre nye mål');
  naer(await S(s, 'rom.v.plan.b'), 6); assert.deepEqual(await treff(s, 'v'), ['forside', 'mellom', 'vestvindu']); assert.deepEqual(await treff(s, 'o'), ['bak', 'mellom', 'ostvindu']); naer(await utenfor(s, 'vestvindu', 'v'), y / 2, 0.02); naer(await utenfor(s, 'ostvindu', 'o'), y / 2, 0.02);
  await s.evaluate(() => { location.hash = 'kartlegg/v'; }); await s.waitForSelector('.kl-rom-gulv'); await s.waitForFunction(() => document.querySelectorAll('.kl-flate .p-apning').length >= 3);
  const paa = await s.evaluate(() => { const g = document.querySelector('.kl-rom-gulv').getBBox(); return [...document.querySelectorAll('.kl-hull')].every((l) => { const n = (k) => Number(l.getAttribute(k)), i = (v, a, c) => Math.abs(v - a) < 1 || Math.abs(v - c) < 1; return (n('x1') === n('x2') && i(n('x1'), g.x, g.x + g.width)) || i(n('y1'), g.y, g.y + g.height); }); }); assert.ok(paa, 'åpningene tegnes på veggstreken'); await s.close();
});
test('målt rom med tykke vegger: åpningene i ytterveggen flyttes med rommet, døra mellom rommene blir værende', async () => {
  const s = await side(hus(0.25, 0.1, true)); await s.click('text=Rediger plan'); const foer = await S(s, 'apninger'), g = await s.locator('.p-gruppe[data-rom=o]').boundingBox(), m = await s.evaluate(() => document.querySelector('.planark').getScreenCTM().a * 40);
  await s.mouse.move(g.x + g.width / 2, g.y + g.height / 2); await s.mouse.down(); await s.mouse.move(g.x + g.width / 2 + 1 * m, g.y + g.height / 2, { steps: 5 }); await s.mouse.up(); const dx = await S(s, 'rom.o.plan.x') - 4.35; assert.ok(dx > 0.8); naer(await S(s, 'apninger.ostvindu.x1'), foer.ostvindu.x1 + dx); naer(await S(s, 'apninger.bak.x1'), foer.bak.x1 + dx); assert.equal(await S(s, 'apninger.mellom.x1'), foer.mellom.x1);
  /* dras det tilbake, blir det plass til veggen imellom */
  const h = await s.locator('.p-gruppe[data-rom=o]').boundingBox(); await s.mouse.move(h.x + h.width / 2, h.y + h.height / 2); await s.mouse.down(); await s.mouse.move(h.x + h.width / 2 - (dx + 0.06) * m, h.y + h.height / 2, { steps: 5 }); await s.mouse.up(); naer(await S(s, 'rom.o.plan.x'), 4.35); await s.close();
});
test('hus tegnet vegg i vegg fungerer som før: åpninger på streken, og rommene helt inntil hverandre', async () => {
  const s = await side(null); await s.click('.segment >> text=2. etasje'); await s.click('text=Rediger plan'); const n = Object.keys(await S(s, 'apninger')); await s.click('text=Ny dør eller vindu'); await s.selectOption('#f_vegg', 'gjest#1'); await s.fill('#f_fra', '1'); await s.click('#dlg .btn.primary'); const a = Object.entries(await S(s, 'apninger')).find(([k]) => !n.includes(k))[1]; assert.equal(a.x1, 10); await s.close();
});

/* ---------- ute ---------- */
const ute = { meta: hus(0.2, 0.1).meta, rom: { ...hus(0.2, 0.1).rom, ute: { navn: 'Ute', etasje: 'Ute', del: 'Hoveddel', notat: '' } }, uteplasser: { t: { navn: 'Terrasse', type: 'terrasse', hoyde: 2.5, hjorner: [[-3, 0], [0, 0], [0, 5], [-3, 5]], rekkverk: [], stolper: [], farge: null, notat: '' }, c: { navn: 'Carport', type: 'carport', hoyde: 0, hjorner: [[-3, 3], [0, 3], [0, 7], [-3, 7]], rekkverk: [], stolper: [], farge: null, notat: '' } },
  punkter: { l1: { navn: 'Utelys', romId: 'ute', type: 'Lys', kursId: '', bekreftet: false, watt: null, notat: '' }, l2: { navn: 'Utestikk', romId: 'ute', type: 'Stikkontakt', kursId: '', bekreftet: false, watt: null, notat: '' } } };
for (const [navn, valg] of [['mobil', MOBIL], ['PC', PC]]) test('ute i planen på ' + navn + ': ingen stiplet boks, og de uplasserte samles på terrassen', async () => {
  const s = await side(ute, valg); await s.click('.segment >> text=Ute'); await s.waitForSelector('.p-losse', { state: 'attached' }); assert.equal(await s.locator('.p-rom').count(), 0); const fot = await s.textContent('.plan-fot'); assert.ok(!/rom med stiplet|Ingen rom/.test(fot), fot); assert.match(fot, /2 punkter med stiplet kant/); assert.ok(!(await s.textContent('#view')).includes('ikke plassert'));
  const inne = await s.evaluate(() => { const r = document.querySelector('.p-losse').getBoundingClientRect(), t = document.querySelector('[data-ute=t] .p-uteflate').getBoundingClientRect(); return r.x >= t.x - 1 && r.y >= t.y - 1 && r.x + r.width <= t.x + t.width + 1 && r.y + r.height <= t.y + t.height + 1; }); assert.ok(inne); await s.waitForSelector('h2:has-text("Ute")');
  assert.equal(await s.evaluate(() => [...document.querySelectorAll('[data-ute]')].map((x) => x.dataset.ute).join()), 'c,t', 'terrassen ligger over carporten');
  await s.screenshot({ path: `${process.env.BILDER || '/tmp'}/r4-ute-${navn}.png`, fullPage: true }); await s.close();
});
const trykk = async (s, id, x, y) => { const r = await s.evaluate((id) => { const { x, y, width, height } = document.querySelector(`[data-flate=${id}]`).getBoundingClientRect(); return { x, y, width, height }; }, id); await s.touchscreen.tap(r.x + r.width * x, r.y + r.height * y); };
test('kartlegging ute: to trykk, valg når flater ligger over hverandre, plassering, angring og ferdig', async () => {
  const s = await side(ute, MOBIL, 'kartlegg/ute'); await s.click('text=Noe annet'); await s.waitForSelector('.kl-hint'); await trykk(s, 't', 0.5, 0.25); await s.waitForSelector('.kl-hode >> text=Terrasse'); await s.click('.kl-type:has-text("Bryter")'); let p = Object.values(await S(s, 'punkter')).find((x) => x.type === 'Bryter'); assert.equal(p.uteplassId, 't'); naer(p.pos.x, 0.5, 0.02); naer(p.pos.y, 0.25, 0.02);
  await trykk(s, 't', 0.5, 0.8); await s.waitForSelector('[aria-label="Hvilken flate?"]'); assert.equal(await s.getAttribute('.kl-chips button:has-text("Terrasse")', 'aria-pressed'), 'true'); await s.screenshot({ path: `${process.env.BILDER || '/tmp'}/r4-kart.png` }); await s.click('.kl-chips button:has-text("Carport")'); await s.click('.kl-chips button:has-text("Utelys")'); p = await S(s, 'punkter.l1'); assert.equal(p.uteplassId, 'c'); naer(p.pos.y, 0.25, 0.02);
  await s.click('#kl_angre'); p = await S(s, 'punkter.l1'); assert.ok(!p.pos && !p.uteplassId); await s.click('.kl-chips >> text=Utelys'); await trykk(s, 'c', 0.5, 0.9); await s.waitForSelector('text=Trykk der Utestikk er'); await trykk(s, 't', 0.02, 0.1); await s.waitForSelector('text=3 plassert'); p = await S(s, 'punkter.l2'); assert.equal(p.uteplassId, 't'); assert.ok(p.pos.x < 0.05);
  await s.click('text=Ute er ferdig'); assert.ok(await S(s, 'rom.ute.kartlagt')); await s.close();
});
test('punkter ute følger flaten når den flyttes, justeres eller slettes, og kan dras fra flate til flate', async () => {
  const d = structuredClone(ute); Object.assign(d.punkter.l1, { uteplassId: 't', pos: { x: 0.5, y: 0.2 } }); const s = await side(d); await s.click('.segment >> text=Ute'); const sted = (id) => s.evaluate((id) => window.SV.sted(window.SV.S.punkter[id]), id); assert.deepEqual(await sted('l1'), { x: -1.5, y: 1 });
  await s.click('.plan-liste >> text=Terrasse'); await s.fill('#f_x', '-4'); await s.click('#dlg .btn.primary'); assert.deepEqual(await sted('l1'), { x: -2.5, y: 1 });
  await s.click('text=Rediger plan'); const dra = async (fra, x, y) => { const q = await s.locator(`[data-ting][data-id=${fra}]`).boundingBox(), til = await s.evaluate(([x, y]) => { const m = document.querySelector('.planark').getScreenCTM(); return [x * 40 * m.a + m.e, y * 40 * m.d + m.f]; }, [x, y]); await s.mouse.move(q.x + q.width / 2, q.y + q.height / 2); await s.mouse.down(); await s.mouse.move(...til, { steps: 6 }); await s.mouse.up(); };
  await dra('l1', -1.5, 6.5); assert.equal(await S(s, 'punkter.l1.uteplassId'), 'c'); let p = await sted('l1'); naer(p.x, -1.5, 0.05); naer(p.y, 6.5, 0.05); await dra('l2', -3, 1); assert.equal(await S(s, 'punkter.l2.uteplassId'), 't'); assert.equal(await s.locator('.p-losse').count(), 0); await s.click('#kart_angre'); assert.equal(await S(s, 'punkter.l2.uteplassId'), null); assert.equal(await sted('l2'), null);
  await s.evaluate(() => window.SV.remove('uteplasser', 'c')); assert.equal(await sted('l1'), null); await s.waitForSelector('.p-losse', { state: 'attached' }); await s.close();
});
test('uten uteplasser vises «Ute» som før, og flyttes et punkt til et annet rom, blir plasseringen borte', async () => {
  const d = structuredClone(ute); d.uteplasser = {}; const s = await side(d); await s.click('.segment >> text=Ute'); assert.equal(await s.locator('.p-rom.ghost').count(), 1);
  const e = structuredClone(ute); Object.assign(e.punkter.l1, { uteplassId: 't', pos: { x: 0.5, y: 0.2 } }); const q = await side(e); await q.evaluate(() => window.SV.redigerPunkt('l1')); await q.selectOption('#f_romId', 'v'); await q.click('#dlg .btn.primary'); const p = await S(q, 'punkter.l1'); assert.ok(!p.pos && !p.uteplassId && p.romId === 'v'); await s.close(); await q.close();
});
test('ingen feil i konsollen', () => assert.deepEqual(feil, []));
test('ytterkanten av huset følger med når en yttervegg flyttes, og går tilbake når den flyttes tilbake', async () => {
  const s = await side(hus(0.25, 0.1)), om = () => S(s, 'meta.bygg.omriss').then((o) => o['1. etasje']), foer = await om(), B = foer[1][0];
  const flytt = (id, i, m) => s.evaluate(([id, i, m]) => { const SV = window.SV, u = SV.geo.flyttVegg(id, i, m); for (const c of ['rom', 'apninger', 'meta']) for (const [k, x] of Object.entries(u[c] || {})) SV.write(c, k, x); return u.m; }, [id, i, m]);
  assert.equal(await flytt('o', 1, 1), 1); let n = await om(); assert.equal(n.length, 4); naer(n[1][0], B + 1); naer(n[2][0], B + 1); naer(n[0][0], foer[0][0]);
  await flytt('o', 1, -1); assert.deepEqual(await om(), foer);
  /* bare det ene rommet: kanten får et hopp ved veggen mellom rommene */
  await flytt('o', 0, 0.5); n = await om(); assert.deepEqual(n, [[0, 0], [4.1, 0], [4.1, -0.5], [B, -0.5], ...foer.slice(2)]);
  await flytt('o', 0, -0.5); assert.deepEqual(await om(), foer); await flytt('o', 0, -0.5); n = await om(); assert.deepEqual(n, [[0, 0], [4.5, 0], [4.5, 0.5], [B, 0.5], ...foer.slice(2)]);
  /* en vegg inne i huset rører ikke ytterkanten */
  await flytt('o', 0, 0.5); assert.deepEqual(await om(), foer); await flytt('v', 1, 0.3); assert.deepEqual(await om(), foer); await s.close();
});
