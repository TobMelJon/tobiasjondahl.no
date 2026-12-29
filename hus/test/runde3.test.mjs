// Kartleggingsrunden, målestokken og uteplassene, i demomodus: node hus/test/runde3.test.mjs
// Uten nett mot Supabase testes i nettleser.test.mjs.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium, tjener, vokt, MOBIL, PC } from './hjelp.mjs';
globalThis.window = { SV: { S: {}, clone: (o) => JSON.parse(JSON.stringify(o)) } };
await import('../js/geometri.js');
const { juster } = await import('../js/malestokk.js'), { flate, etasjerFor, lesPunkter } = await import('../js/ute.js');

const t = await tjener(), b = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] }), feil = [];
after(async () => { await b.close(); t.stopp(); });
async function side(valg = MOBIL, vei = 'oversikt') { const s = await (await b.newContext(valg)).newPage(); vokt(s, feil); await s.goto(t.url + '?demo&tegne=paa#' + vei); await s.waitForSelector('body:not(.stengt)'); return s; }
const S = (s, vei) => s.evaluate((v) => v.split('.').reduce((a, k) => a && a[k], window.SV.S) ?? null, vei);
const nye = (s, c, rom) => s.evaluate(([c, rom]) => Object.values(window.SV.S[c]).filter((x) => x.romId === rom), [c, rom]);
/* Trykk i rommet: x og y fra 0 til 1 innenfor rammen */
async function trykk(s, x, y) { const r = await s.evaluate(() => { const p = document.querySelector('.kl-rom-gulv'), q = p.getBBox(), m = p.getScreenCTM(); return { x: q.x * m.a + m.e, y: q.y * m.d + m.f, b: q.width * m.a, h: q.height * m.d }; }); await s.touchscreen.tap(r.x + r.b * x, r.y + r.h * y); }
const naer = (a, e, d = 0.02) => assert.ok(Math.abs(a - e) <= d, `${a} skulle vært nær ${e}`);

const hus = () => ({
  meta: { bygg: { etasjer: [{ navn: 'A', gulv: 0, hoyde: 2.4 }], omriss: { A: [[0, 0], [10, 0], [10, 4], [0, 4]] }, pipe: { x: 10, y: 2, b: 0.6, d: 0.6, topp: 7 }, yttervegg: 0.2, tak: { vinkel: 20, utstikk: 0.5 } } },
  rom: { a: { navn: 'A', etasje: 'A', plan: { x: 0, y: 0, b: 3.33, d: 4, malt: false, hoyde: 2.4 } }, b: { navn: 'B', etasje: 'A', plan: { x: 3.33, y: 0, b: 3.34, d: 4, malt: false, hjorner: [[3.33, 0], [6.67, 0], [6.67, 4], [5, 4], [5, 2], [3.33, 2]] } }, c: { navn: 'C', etasje: 'A', plan: { x: 6.67, y: 0, b: 3.33, d: 4, malt: false } }, u: { navn: 'U', etasje: 'A' } },
  punkter: { p: { romId: 'a', pos: { x: 0.5, y: 0.1, z: 1.1 } } }, apninger: { d: { etasje: 'A', type: 'dør', x1: 1, y1: 0, x2: 1.9, y2: 0, bunn: 0, topp: 2.05 }, e: { etasje: 'A', type: 'vindu', x1: 10, y1: 1, x2: 10, y2: 2, bunn: 0.9, topp: 2.1 } },
  uteplasser: { t: { type: 'terrasse', hoyde: 2.5, hjorner: [[-2, 0], [0, 0], [0, 4], [-2, 4]], stolper: [[-1.9, 0]], rekkverk: [{ fra: [-2, 0], til: [-2, 4], hoyde: 1, tett: true }] }, s: { type: 'trapp', fra: [-3, 0, 0], til: [-3, 3, 2.5], bredde: 1 } }, plan: { x: { bilde: 'f', x: 0, y: 0, b: 10, styrke: 0.5 } }
});
test('målestokk: alt i planet følger med, høyder røres ikke, og vegg i vegg forblir vegg i vegg', () => {
  const D = hus(), foer = JSON.stringify(D), r = juster(D, 1.037), n = Object.fromEntries(r.endringer.map(([c, id, d]) => [c + '/' + id, d])); assert.equal(JSON.stringify(D), foer, 'dataene inn endres ikke');
  const { a, b: bb, c } = Object.fromEntries(['a', 'b', 'c'].map((x) => [x, n['rom/' + x].plan])); assert.equal(+(a.x + a.b).toFixed(2), bb.x); assert.equal(+(bb.x + bb.b).toFixed(2), c.x); assert.equal(+(c.x + c.b).toFixed(2), 10.37); assert.equal(a.hoyde, 2.4); assert.deepEqual(bb.hjorner[1], [6.92, 0]); assert.equal(bb.hjorner[1][0], c.x);
  assert.deepEqual(n['apninger/d'], { ...D.apninger.d, x1: 1.04, x2: 1.97 }); assert.deepEqual(n['uteplasser/t'], { type: 'terrasse', hoyde: 2.5, hjorner: [[-2.07, 0], [0, 0], [0, 4.15], [-2.07, 4.15]], stolper: [[-1.97, 0]], rekkverk: [{ fra: [-2.07, 0], til: [-2.07, 4.15], hoyde: 1, tett: true }] });
  assert.deepEqual(n['uteplasser/s'], { type: 'trapp', fra: [-3.11, 0, 0], til: [-3.11, 3.11, 2.5], bredde: 1.04 });
  const y = n['meta/bygg']; assert.deepEqual(y.omriss.A[2], [10.37, 4.15]); assert.deepEqual(y.pipe, { x: 10.37, y: 2.07, b: 0.62, d: 0.62, topp: 7 }); assert.deepEqual([y.etasjer, y.yttervegg, y.tak], [D.meta.bygg.etasjer, 0.2, D.meta.bygg.tak]); assert.equal(n['plan/x'].b, 10.37);
  assert.ok(!n['rom/u'] && !n['punkter/p']); assert.deepEqual(r.advarsler, []);
});
test('målestokk: målte rom beholder målene, og hull og overlapp meldes', () => {
  const D = hus(); D.rom.c.plan.malt = true; let r = juster(D, 1.1), n = Object.fromEntries(r.endringer.map(([c, id, d]) => [c + '/' + id, d])); assert.deepEqual([n['rom/c'].plan.b, n['rom/c'].plan.d, n['rom/c'].plan.x], [3.33, 4, 7.34]); assert.deepEqual(r.advarsler, []);
  assert.deepEqual([n['apninger/e'].x1, n['apninger/e'].y1, n['apninger/e'].y2], [10.67, 1, 2], 'vinduet følger det målte rommet');
  D.rom.b.plan.malt = true; r = juster(D, 1.1); assert.deepEqual(r.advarsler, [], 'målte naboer flyttes samlet');
  D.rom.b.plan.malt = D.rom.c.plan.malt = false; D.rom.a.plan.malt = true; r = juster(D, 1.1); assert.deepEqual(r.advarsler, [{ type: 'hull', a: 'A', b: 'B', m: 0.33 }]); r = juster(D, 0.9); assert.deepEqual(r.advarsler, [{ type: 'overlapp', a: 'A', b: 'B', m: 0.33 }]);
});
test('uteplasser: form, etasje og lesing av hjørner', () => {
  const e = [{ navn: 'S', gulv: 0 }, { navn: '2', gulv: 2.7 }]; assert.deepEqual(etasjerFor({ type: 'terrasse', hoyde: 2.55 }, e), ['2']); assert.deepEqual(etasjerFor({ type: 'trapp', fra: [0, 0, 0], til: [0, 3, 2.6] }, e), ['S', '2']); assert.deepEqual(etasjerFor({ type: 'terrasse', hoyde: null }, e), []);
  assert.deepEqual(flate({ type: 'trapp', fra: [0, 0, 0], til: [0, 3, 2], bredde: 1 }).map((p) => p.map((v) => v + 0)), [[-0.5, 0], [-0.5, 3], [0.5, 3], [0.5, 0]]); assert.equal(flate({ type: 'terrasse', hjorner: [[0, 0]] }), null);
  assert.deepEqual(lesPunkter('-2,5  0\n3 1.25\n\n'), [[-2.5, 0], [3, 1.25]]); for (const x of ['1', '1 2 3', 'a b', '1,2,3 4']) assert.equal(lesPunkter(x), null, x);
});

test('kartlegging: rom fra Hjem, to trykk per punkt, vegg og gulv, og angre', async () => {
  const s = await side(); await s.click('.kl-kort'); await s.click('.rad[data-rom=sov1]'); await s.waitForSelector('.kl-rom-gulv');
  await trykk(s, 0.02, 0.8); await s.waitForSelector('text=Venstre vegg'); await s.click('.kl-type:has-text("Bryter")'); await s.waitForSelector('text=Bryter Lagret'); // høyden er den vanlige
  let p = (await nye(s, 'punkter', 'sov1')).find((x) => x.type === 'Bryter'); naer(p.pos.x, 0.01, 0.001); naer(p.pos.y, 0.8); assert.ok(!('z' in p.pos)); assert.equal(p.kursId, ''); assert.equal(p.bekreftet, false);
  await trykk(s, 0.5, 0.45); await s.waitForSelector('text=På gulvet eller i taket'); await s.click('.kl-type:has-text("Wifi-node")'); const w = (await nye(s, 'nett', 'sov1'))[0]; naer(w.pos.x, 0.5); naer(w.pos.y, 0.45); assert.equal(w.status, 'antatt');
  await s.click('[aria-label="10 cm høyere"]'); await s.click('[aria-label="10 cm høyere"]'); assert.equal((await nye(s, 'nett', 'sov1'))[0].pos.z, 1);
  await s.fill('#kl_navn', 'Node oppe'); await trykk(s, 0.3, 0.97); await s.waitForSelector('.kl-type'); assert.equal((await nye(s, 'nett', 'sov1'))[0].navn, 'Node oppe'); await s.click('text=Avbryt');
  await s.click('#kl_angre'); assert.equal((await nye(s, 'nett', 'sov1'))[0].navn, 'Wifi-node'); await s.click('#kl_angre'); assert.equal((await nye(s, 'nett', 'sov1'))[0].pos.z, undefined, 'høyden angres samlet'); await s.click('#kl_angre'); assert.equal((await nye(s, 'nett', 'sov1')).length, 0); await s.click('#kl_angre'); assert.equal((await nye(s, 'punkter', 'sov1')).length, 1); assert.ok(await s.isDisabled('#kl_angre'));
  await s.goBack(); await s.waitForSelector('h1:has-text("Kartlegg huset")'); assert.ok(await s.isVisible('#bunn'));
});
test('kartlegging: det som er lagt inn før, plasseres med ett trykk hver', async () => {
  const s = await side(MOBIL, 'kartlegg'); await s.evaluate(() => { for (const i of [1, 2]) window.SV.write('punkter', 'los' + i, { navn: 'Gammelt stikk ' + i, romId: 'bod', type: 'Stikkontakt', kursId: 'k4', bekreftet: true, watt: 5, notat: 'n' }); });
  await s.click('text=Fortsett med Bod >> visible=true').catch(() => s.click('text=Start med Bod')); await s.waitForSelector('text=Trykk der Gammelt stikk 1 er'); await trykk(s, 0.4, 0.01); await s.waitForSelector('text=Trykk der Gammelt stikk 2 er'); await trykk(s, 0.99, 0.5);
  await s.waitForSelector('text=2 plassert'); assert.deepEqual(await S(s, 'punkter.los2'), { navn: 'Gammelt stikk 2', romId: 'bod', type: 'Stikkontakt', kursId: 'k4', bekreftet: true, watt: 5, notat: 'n', pos: await S(s, 'punkter.los2.pos') }); naer(await S(s, 'punkter.los2.pos.x'), 0.987, 0.002);
  await trykk(s, 0.4, 0.03); await s.waitForSelector('#kl_navn'); assert.equal(await s.inputValue('#kl_navn'), 'Gammelt stikk 1', 'et trykk på merket åpner det'); await s.click('text=Slett'); assert.equal(await S(s, 'punkter.los1'), null); await s.click('#kl_angre'); assert.equal(await S(s, 'punkter.los1.kursId'), 'k4');
});
test('kartlegging: en endring fra nettet mens fingeren er nede, tar ikke trykket', async () => {
  const s = await side(MOBIL, 'kartlegg/sov2'); await s.click('text=Noe annet'); await s.waitForSelector('.kl-hint'); const c = await s.context().newCDPSession(s), r = await s.locator('.kl-rom-gulv').boundingBox(), p = [{ x: r.x + r.width / 2, y: r.y + r.height / 3 }], lapp = () => s.evaluate(() => document.querySelector('.kl-rom')?.dataset.lapp);
  await s.evaluate(() => { document.querySelector('.kl-rom').dataset.lapp = '1'; }); await c.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: p }); await s.evaluate(() => { window.SV.S.rom.sov2.notat = 'x'; window.SV.scheduleRender(); }); await s.waitForTimeout(80); assert.equal(await lapp(), '1', 'tegnes ikke om under fingeren');
  await c.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await s.waitForSelector('text=På gulvet eller i taket'); assert.equal(await lapp(), undefined); assert.equal(await s.evaluate(() => window.SV.ui.laas), false);
});
test('kartlegging: ferdig, neste rom og framdrift. Rom uten mål kan ikke gjettes på plass', async () => {
  const s = await side(MOBIL, 'kartlegg/bod'); await s.click('text=Rommet er ferdig'); await s.waitForSelector('h1:has-text("Kjellergang")'); assert.match(await S(s, 'rom.bod.kartlagt'), /^\d{4}-\d\d-\d\d$/); await s.click('text=Neste rom'); await s.waitForSelector('h1:has-text("Vaskerom")');
  await s.click('.kl-topp .btn'); await s.waitForSelector('text=1 av 15 rom er ferdige'); await s.click('.rad[data-rom=kaldtloft]'); await s.waitForSelector('h2:has-text("Mål: Kaldtloft")'); await s.click('text=Avbryt');
  await s.reload(); await s.waitForSelector('text=1 av 15 rom er ferdige'); await s.click('#bunn a[href="#oversikt"]'); await s.waitForSelector('.kl-kort >> text=1 av 15 rom er ferdige'); assert.match(await s.textContent('.systemer'), /13 av 14 rom plassert/);
});
test('kartlegging i et rom med hjørner: trykk utenfor formen festes til nærmeste vegg eller avvises', async () => {
  const s = await side(MOBIL, 'kartlegg/stue'); await s.waitForSelector('.kl-rom-gulv'); await trykk(s, 0.85, 0.1); await s.waitForTimeout(150); const sted = await s.evaluate(() => window.SV.ui.runde.sted);
  if (sted) assert.ok(await s.evaluate((q) => { const p = window.SV.S.rom.stue.plan; return window.SV.geo.inni(p, p.x + q.x * p.b, p.y + q.y * p.d); }, sted)); await trykk(s, 0.8, 0.7); await s.waitForSelector('text=På gulvet eller i taket');
});
for (const [navn, o] of [['liten telefon', { ...MOBIL, viewport: { width: 360, height: 600 } }], ['telefon', MOBIL]]) test('alt i runden får plass på ' + navn + ', og knappene er store nok', async () => {
  const s = await side(o, 'kartlegg/sov2'); await s.click('text=Noe annet'); await s.waitForSelector('.kl-hint'); await trykk(s, 0.5, 0.4);
  const r = await s.evaluate(() => { const i = document.querySelector('.kl-innhold'); return { rull: i.scrollHeight - i.clientHeight, bredt: document.documentElement.scrollWidth - innerWidth, sma: [...document.querySelectorAll('.kl-type,.kl-bunn .btn')].filter((x) => { const q = x.getBoundingClientRect(); return q.height < 48 || q.width < 48 || q.bottom > innerHeight; }).length }; }); assert.deepEqual(r, { rull: 0, bredt: 0, sma: 0 });
});

test('målestokk i planen: gammelt og nytt vises, ingenting lagres før det trykkes, og alt angres samlet', async () => {
  const s = await side(PC, 'plan'); await s.click('text=Rediger plan'); await s.click('text=Juster målestokken'); const foer = await s.evaluate(() => JSON.stringify(window.SV.S)); await s.selectOption('#ms_valg', 'gjest#0'); await s.fill('#ms_mal', '35'); await s.waitForSelector('text=Det er langt unna'); await s.fill('#ms_mal', '3,85');
  await s.waitForSelector('text=Alt blir 10 % større'); await s.waitForSelector('.ms-tab >> text=3,85 × 4,4'); await s.waitForSelector('text=/Hull på .* og Gjesterom|Hull på .* Gjesterom og/'); assert.equal(await s.evaluate(() => JSON.stringify(window.SV.S)), foer);
  await s.click('text=Lagre nye mål'); assert.equal(await S(s, 'rom.gjest.plan.b'), 3.85); assert.equal(await S(s, 'rom.stue.plan.b'), 10); assert.equal(await S(s, 'uteplasser.carport.hjorner.0.0'), 11); await s.click('#toast button'); await s.waitForSelector('text=Angret:'); assert.deepEqual(JSON.parse(await s.evaluate(() => JSON.stringify(window.SV.S))), JSON.parse(foer));
});
test('uteplasser: tegnes, legges inn og flyttes med skjema, også med negative mål og hjørner', async () => {
  const s = await side(PC, 'plan'); await s.click('.segment >> text=Ute'); await s.waitForSelector('[data-ute=carport]:not(.dempet)'); await s.click('text=Ny flate'); for (const [k, v] of Object.entries({ navn: 'Platting', hoyde: '0,1', x: '-3', y: '1', b: '2,5', d: '3' })) await s.fill('#f_' + k, v); await s.selectOption('#f_type', 'platting'); await s.click('#dlg .btn.primary');
  const id = await s.evaluate(() => Object.entries(window.SV.S.uteplasser).find((x) => x[1].navn === 'Platting')[0]); assert.deepEqual(await S(s, `uteplasser.${id}.hjorner`), [[-3, 1], [-0.5, 1], [-0.5, 4], [-3, 4]]); await s.click('.plan-liste >> text=Platting'); await s.fill('#f_hj', '-3 1\n-1 1\nfeil'); await s.click('#dlg .btn.primary'); await s.waitForSelector('text=Skriv minst tre hjørner'); await s.fill('#f_hj', '-3 1\n-1 1\n-1 4,5'); await s.click('#dlg .btn.primary'); assert.deepEqual(await S(s, `uteplasser.${id}.hjorner`), [[-3, 1], [-1, 1], [-1, 4.5]]);
  await s.click('.plan-liste >> text=Carport'); await s.fill('#f_x', '11'); await s.click('#dlg .btn.primary'); assert.deepEqual(await S(s, 'uteplasser.carport.stolper'), [[13.9, 1.6], [13.9, 6.9]]);
  await s.click('text=Ny trapp'); for (const [k, v] of Object.entries({ navn: 'Kjellertrapp', fra: '3 10 0', til: '3 8 2,6', bredde: '0,9' })) await s.fill('#f_' + k, v); await s.click('#dlg .btn.primary'); await s.waitForSelector('.p-trinn', { state: 'attached' });
  await s.click('.segment >> text=Sokkel'); assert.equal(await s.locator('.p-ute.dempet').count(), 3); await s.click('.segment >> text=2. etasje'); assert.equal(await s.locator('.p-ute').count(), 0);
});
test('Z-formet rom der midten er utenfor: navn og areal står inne i rommet', async () => {
  for (const o of [MOBIL, PC]) { const s = await side(o, 'plan'); await s.evaluate(() => { const { S, write } = window.SV; for (const p of ['p19', 'p20']) write('punkter', p, null); write('rom', 'kontor', { ...S.rom.kontor, plan: { x: 6.5, y: 0, b: 3.5, d: 4, malt: true, hjorner: [[6.5, 0], [8, 0], [8, 2.6], [10, 2.6], [10, 4], [7.4, 4], [7.4, 1.2], [6.5, 1.2]] } }); });
    await s.waitForFunction(() => /6,3/.test(document.querySelector('.p-tekst[data-navn=kontor]')?.textContent));
    const ut = await s.evaluate(() => { const g = document.querySelector('.p-tekst[data-navn=kontor]'), p = window.SV.S.rom.kontor.plan; return { tekst: g.textContent, ute: [...g.children].flatMap((x) => { const b = x.getBBox(), m = document.querySelector('.p-scene').getScreenCTM().inverse().multiply(x.getScreenCTM()); return [[b.x + 2, b.y + b.height / 2], [b.x + b.width / 2, b.y + b.height / 2], [b.x + b.width - 2, b.y + b.height / 2]].map(([u, v]) => { const p = new DOMPoint(u, v).matrixTransform(m); return [p.x, p.y]; }); }).filter(([x, y]) => !window.SV.geo.inni(p, x / 40, y / 40)).length }; }); assert.match(ut.tekst, /^Kontor/); assert.equal(ut.ute, 0); }
});
test('meldingen med Angre forsvinner når du bytter side', async () => {
  const s = await side(MOBIL, 'innstillinger'); await s.setInputFiles('#imp_fil', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ rom: { ny: { navn: 'Ny', etasje: 'Loft' } } })) }); await s.click('text=Hent inn 1 rad'); await s.waitForSelector('#toast[data-on=knapp]'); await s.waitForTimeout(700); await s.click('#bunn a[href="#plan"]'); await s.waitForSelector('.planark'); assert.equal(await s.locator('#toast[data-on]').count(), 0);
});
test('den ekte 3D-modulen åpnes med dataene, og ryddes opp', async () => {
  const n = feil.length, s = await side(MOBIL, '3d'); await s.waitForSelector('.segment button:enabled', { timeout: 20000 }); assert.equal(await s.locator('.tre-d canvas').count(), 1); await s.click('#bunn a[href="#plan"]'); await s.waitForSelector('.planark'); assert.equal(await s.locator('canvas:not(.kart-varme)').count(), 0);
  assert.deepEqual(feil.splice(n).filter((x) => !/GPU stall|swiftshader/i.test(x)), []);
});
/* Uten service worker er det som ved Ctrl+Shift+R, som går utenom den */
for (const serviceWorkers of ['block', 'allow']) test('en ny utgave av 3D-huset vises med en gang, selv om nettleseren husker den gamle (service worker: ' + serviceWorkers + ')', async () => {
  let utgave = 'gammel'; const q = await tjener({ husk: true }); after(() => q.stopp()); q.styr.bytt['/hus/3d/ute.js'] = (x) => x + '\n// utgave: ' + utgave;
  const s = await (await b.newContext({ ...MOBIL, serviceWorkers })).newPage(), klar = () => s.waitForSelector('.segment button:enabled', { timeout: 20000 }), lest = () => s.evaluate(async () => (await (await fetch('3d/ute.js', { cache: 'force-cache' })).text()).split('utgave: ')[1]);
  await s.goto(q.url + '?demo#3d'); await klar(); assert.equal(await lest(), 'gammel'); utgave = 'ny'; await s.reload(); await klar(); assert.equal(await lest(), 'ny');
});
test('ingen feil i konsollen', () => assert.deepEqual(feil, []));

test('15 punkter uten plass i åtte rom: ett trykk per punkt og ett per rom, uten å innom rommene som ikke har noe', async () => {
  const s = await side(MOBIL, 'rom'); await s.waitForSelector('h1'); const inn = await s.evaluate(() => { const V = window.SV, S = V.S; for (const c of ['punkter', 'nett']) for (const k of Object.keys(S[c])) V.remove(c, k); const rom = V.romSortert().filter((r) => r.plan && r.etasje !== 'Ute').slice(0, 8); for (let i = 0; i < 15; i++) V.write('punkter', 'p' + i, { navn: 'Stikk ' + (i + 1), type: 'Stikkontakt', romId: rom[i % 8].id, kursId: '', bekreftet: false }); V.render(); return rom.length; }); assert.equal(inn, 8);
  let trykkN = 1; await s.click('.sett-ut .btn'); await s.waitForSelector('.kl-rom'); const igjen = () => s.evaluate(() => Object.values(window.SV.S.punkter).filter((x) => !window.SV.sted(x)).length);
  for (let n = 15; n > 0;) { await s.waitForSelector('.kl-hode >> text=Trykk der'); await trykk(s, 0.5, 0.5); trykkN++; n--; assert.equal(await igjen(), n); if (n && await s.locator('.kl-rest').count()) { await s.click('.kl-rest'); trykkN++; } }
  assert.equal(trykkN, 1 + 15 + 7); assert.equal(await s.locator('.kl-rest').count(), 0); await s.context().close();
});
test('knappen på Kartlegg starter i første rom med noe å sette ut, og ellers i første rom som ikke er ferdig', async () => {
  const s = await side(MOBIL, 'kartlegg'); await s.waitForSelector('.vhead .btn.primary'); const alle = await s.evaluate(() => { const V = window.SV, S = V.S; for (const c of ['punkter', 'nett']) for (const k of Object.keys(S[c])) V.remove(c, k); V.render(); return [...document.querySelectorAll('.rad[data-rom]')].map((x) => x.dataset.rom).filter((id) => S.rom[id].plan); });
  const start = () => s.textContent('.vhead .btn.primary'), navn = (id) => S(s, `rom.${id}.navn`); assert.equal(await start(), 'Start med ' + await navn(alle[0]));
  await s.evaluate((id) => { window.SV.write('punkter', 'ny', { navn: 'Stikk', type: 'Stikkontakt', romId: id, kursId: '' }); window.SV.render(); }, alle[3]); assert.equal(await start(), 'Start med ' + await navn(alle[3])); await s.click('.vhead .btn.primary'); await s.waitForSelector('text=Trykk der Stikk er'); await s.context().close();
});
