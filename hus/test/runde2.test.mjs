// Import, plantegning og inngangen til 3D, i demomodus: node hus/test/runde2.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { chromium, tjener, vokt, MOBIL, PC } from './hjelp.mjs';
globalThis.window ||= { SV: {} };
const { vurder } = await import('../js/import.js');
import { demoData } from '../js/demo-data.js';

const t = await tjener(), b = await chromium.launch(), feil = [];
after(async () => { await b.close(); t.stopp(); });
const SAMLINGER = ['meta', 'skap', 'kurser', 'rom', 'punkter', 'apninger', 'uteplasser', 'saker', 'vedlikehold', 'plan', 'nett', 'nettmal', 'dokumenter'];
async function side(valg = PC, vei = 'oversikt', modul = null) {
  const c = await b.newContext(valg), s = await c.newPage(); vokt(s, feil);
  if (modul) await c.route('**/hus/3d/hus3d.js*', (r) => (modul === 'nett' ? r.abort() : r.fulfill({ contentType: 'text/javascript', body: modul })));
  await s.goto(t.url + '?demo&tegne=paa&mobler=1#' + vei); await s.waitForSelector('body:not(.stengt)'); return s;
}
const S = (s, vei) => s.evaluate((v) => v.split('.').reduce((a, k) => a && a[k], window.SV.S) ?? null, vei);
const fyll = async (s, felt) => { for (const [k, v] of Object.entries(felt)) { const e = s.locator('#f_' + k); if (await e.evaluate((x) => x.tagName === 'SELECT')) await e.selectOption(v); else await e.fill(v); } };
const lagre = (s) => s.click('#dlg .btn.primary');

/* En kopi slik den gamle appen lager den: uten samlingen apninger, og med id-er og felt vi ikke kjenner */
const gammel = { eksportert: '2030-01-02', meta: { hus: { navn: 'Eksempelhuset', farge: 'Rød', fakta: 'annet' }, veiledning: { tekst: 'x' } }, rom: { 'Rom.Ærlig 1': { navn: 'Nytt rom', etasje: 'Loft', del: 'Hoveddel', rart: [1, { a: null }] }, stue: demoData().rom.stue }, saker: {}, dokumenter: { gml: { tittel: 'Gammelt bilde', kategori: 'Bilde', fil: 'gammel-id', filtype: 'image/png', dato: '2029-05-01' } }, ukjent: { x: {} } };

test('vurder: skiller nytt, ulikt og likt, og avviser rot', () => {
  const v = vurder(JSON.stringify(gammel), { ...Object.fromEntries(SAMLINGER.map((c) => [c, {}])), ...demoData() }, SAMLINGER);
  assert.deepEqual(v.nye.map((x) => x.samling + '/' + x.id), ['meta/veiledning', 'rom/Rom.Ærlig 1', 'dokumenter/gml']); assert.deepEqual(v.ulike.map((x) => x.id), ['hus']); assert.equal(v.like, 1); assert.equal(v.utenFil, 1); assert.deepEqual(v.ukjente, ['ukjent']);
  for (const x of ['tull', '[]', '{}', '{"rom":[]}']) assert.ok(vurder(x, {}, SAMLINGER).feil, x);
  assert.deepEqual(vurder('{"rom":{"a/b":{},"c":3}}', { rom: {} }, SAMLINGER).ugyldige, ['rom/a/b', 'rom/c']);
  /* navn alle objekter har fra før, er ikke rader: de tas ikke inn, og «constructor» regnes ikke som en rad som finnes */
  const lurt = vurder('{"rom":{"__proto__":{"navn":"x"},"constructor":{"navn":"y"},"prototype":{"navn":"z"},"toString":{"navn":"Bod"}}}', { rom: {} }, SAMLINGER);
  assert.deepEqual(lurt.ugyldige, ['rom/__proto__', 'rom/constructor', 'rom/toString']); assert.deepEqual(lurt.nye.map((r) => r.id), ['prototype']); assert.equal(lurt.ulike.length, 0); assert.equal({}.navn, undefined);
});

test('import: forhåndsvisning lagrer ingenting, id-ene beholdes, ingenting slettes, og alt kan angres', async () => {
  const s = await side(MOBIL, 'innstillinger'), foer = await s.evaluate(() => JSON.stringify(window.SV.S));
  const velg = () => s.setInputFiles('#imp_fil', { name: 'huset.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(gammel)) });
  await velg(); await s.waitForSelector('text=Hent inn 3 rader'); assert.equal(await s.evaluate(() => JSON.stringify(window.SV.S)), foer);
  if (process.env.BILDER) await s.screenshot({ path: process.env.BILDER + '/import.png', fullPage: true });
  await s.click('text=Hent inn 3 rader');
  assert.deepEqual(await s.evaluate(() => window.SV.S.rom['Rom.Ærlig 1']), gammel.rom['Rom.Ærlig 1']); assert.notEqual(await S(s, 'meta.hus.fakta'), 'annet'); assert.equal(await s.evaluate(() => Object.keys(window.SV.S.rom).length), 16);
  await velg(); await s.click('#imp_bytt'); await s.click('text=Hent inn 1 rad'); assert.equal(await S(s, 'meta.hus.fakta'), 'annet');
  await s.goto(t.url + '?demo#dokumenter'); await s.waitForSelector('text=Filen ligger ikke her');
  await s.goto(t.url + '?demo#innstillinger'); await s.locator('.endr .btn').first().click(); await s.waitForSelector('text=angret en endring'); await s.locator('.endr .btn').nth(1).click();
  await s.waitForFunction(() => !window.SV.S.meta.veiledning); assert.deepEqual(JSON.parse(await s.evaluate(() => JSON.stringify(window.SV.S))).rom, JSON.parse(foer).rom);
});

test('eksport og import er samme format: en nedlastet kopi er helt lik', async () => {
  const s = await side(PC, 'ai'); const [fil] = await Promise.all([s.waitForEvent('download'), s.click('text=Last ned som .json')]);
  const tekst = await readFile(await fil.path(), 'utf8'), k = JSON.parse(tekst); assert.deepEqual(Object.keys(k), ['eksportert', ...SAMLINGER]);
  const v = vurder(tekst, await s.evaluate(() => window.SV.S), SAMLINGER); assert.equal(v.nye.length + v.ulike.length, 0); assert.ok(v.like > 90);
});

/* Et stort, oppdiktet hus: 22 rom, noen med hjørner, 44 åpninger og en terrasse med negative mål */
const stort = () => {
  const k = { eksportert: '2030-02-03', meta: { hus: { navn: 'Prøvehuset' }, bygg: { etasjer: [{ navn: '1. etasje', gulv: 0, hoyde: 2.4 }], omriss: { '1. etasje': [[0, 0], [12, 0], [12, 7.55], [0, 7.55]] }, tak: { form: 'sal', mone: 'x', vinkel: 22.5, utstikk: 0.5, farge: '#5b4a3f' }, fasade: { '1. etasje': { type: 'mur', farge: '#ececea' } }, pipe: { x: 12.2, y: 3.6, b: 0.6, d: 0.6, topp: 7.4 }, terreng: { hoyder: [0, 0, 1.2, 0.6] }, malt: false } }, rom: {}, punkter: {}, apninger: {}, uteplasser: { t1: { navn: 'Terrasse', type: 'terrasse', hoyde: 2.55, hjorner: [[-3.2, -1.5], [0, -1.5], [0, 6], [-3.2, 6]], rekkverk: [{ fra: [-3.2, -1.5], til: [-3.2, 6], hoyde: 1, tett: true }], stolper: [[-3, -1.3]], notat: '' }, t2: { navn: 'Trapp', type: 'trapp', fra: [-3.2, 2, 0], til: [-5, 2, 2.55], bredde: 0.9 } } };
  for (let i = 0; i < 22; i++) { const x = (i % 6) * 2.35, y = Math.floor((i % 12) / 6) * 3.15, id = 'rom' + i, e = i < 12 ? '1. etasje' : '2. etasje';
    k.rom[id] = { navn: 'Prøverom nummer ' + i, etasje: e, del: 'Hoveddel', notat: '', plan: { x, y, b: 2.35, d: 3.15, ...(i % 4 ? {} : { hjorner: [[x, y], [x + 2.35, y], [x + 2.35, y + 1.6], [x + 1.2, y + 1.6], [x + 1.2, y + 3.15], [x, y + 3.15]] }), hoyde: i % 3 ? null : 2.45, malt: false } };
    for (const n of [0, 1]) { k.apninger[`a${i}_${n}`] = { etasje: e, type: n ? 'vindu' : 'dør', x1: x + 0.3, y1: n ? y : y + 3.15, x2: x + 1.1, y2: n ? y : y + 3.15, bunn: n ? 0.9 : 0, topp: 2.1, notat: '' }; k.punkter[`p${i}_${n}`] = { navn: 'Stikk ' + n, romId: id, type: 'Stikkontakt', kursId: null, bekreftet: false, watt: null, notat: '', ...(n ? { pos: { x: 0.25, y: 0.12, z: 0.3 } } : {}) }; } }
  return k;
};
test('stor import: alt er likt etter lagring, omstart, eksport og ny import', async () => {
  const kopi = stort(), s = await side(PC, 'innstillinger'); await s.setInputFiles('#imp_fil', { name: 'stort.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(kopi)) });
  await s.click('#imp_bytt'); await s.click('.btn.primary:has-text("Hent inn")'); await s.reload(); await s.waitForSelector('body:not(.stengt)'); await s.goto(t.url + '?demo#ai');
  const [fil] = await Promise.all([s.waitForEvent('download'), s.click('text=Last ned som .json')]), ut = JSON.parse(await readFile(await fil.path(), 'utf8'));
  for (const c of Object.keys(kopi).filter((x) => x !== 'eksportert')) for (const id of Object.keys(kopi[c])) assert.deepEqual(ut[c][id], kopi[c][id], c + '/' + id);
  const v = vurder(JSON.stringify(kopi), ut, SAMLINGER); assert.deepEqual([v.nye.length, v.ulike.length, v.ugyldige, v.ukjente], [0, 0, [], []]); assert.equal(v.like, 2 + 22 + 44 + 44 + 2);
});
for (const [navn, valg] of [['telefon', MOBIL], ['PC', PC]]) test('romnavn på ' + navn + ': leselige, inne i arket, og ikke dekket av punkter', async () => {
  const s = await side(valg, 'plan'); await s.click('.lagknapp:has-text("Nett")');
  const sjekk = async (hvor) => { const r = await s.evaluate(() => { const ut = [], b = (e) => e.getBoundingClientRect(), merker = [...document.querySelectorAll('.p-punkt circle,.p-nett rect')].map(b);
    for (const g of document.querySelectorAll('.p-tekst')) { const px = parseFloat(getComputedStyle(g.firstChild).fontSize) * g.getScreenCTM().a; if (px < 10.5) ut.push(g.textContent + ' er ' + px.toFixed(1) + ' px');
      for (const x of g.children) { const n = b(x); if (merker.some((m) => m.left < n.right - 1 && m.right > n.left + 1 && m.top < n.bottom - 3 && m.bottom > n.top + 3)) ut.push(x.textContent + ' dekkes'); } } return ut; }); assert.deepEqual(r, [], hvor); };
  for (const e of ['Ute', 'Loft', '2. etasje', '1. etasje', 'Sokkel']) { await s.click('.segment >> text=' + e); await sjekk(e); if (process.env.BILDER) await s.locator('.planflate').screenshot({ path: `${process.env.BILDER}/navn-${navn}-${e[0]}.png` }); }
  await s.evaluate((k) => { for (const [i, r] of Object.entries(k.rom)) window.SV.write('rom', i, { ...r, etasje: 'Loft' === r.etasje ? r.etasje : r.etasje === '1. etasje' ? 'Loft' : 'Ute' }); for (const c of ['apninger', 'punkter']) for (const [i, r] of Object.entries(k[c])) window.SV.write(c, i, r); }, stort());
  await s.click('.segment >> text=Loft'); if (process.env.BILDER) await s.locator('.planflate').screenshot({ path: `${process.env.BILDER}/navn-${navn}-stort.png` }); await sjekk('små rom');
});

test('mål: uplassert rom må få en plass, og takhøyde og hjørner tåler ny lagring', async () => {
  const s = await side(PC, 'plan'); await s.click('.segment >> text=1. etasje'); await s.click('.p-gruppe[data-rom=stue] .p-rom'); await s.click('text=Sett mål');
  await fyll(s, { hoyde: '2,45', b: '10', d: '4,5' }); await lagre(s); assert.equal(await S(s, 'rom.stue.plan.hoyde'), 2.45); assert.equal((await S(s, 'rom.stue.plan.hjorner')).length, 6);
  await s.click('text=Rediger plan'); await s.click('.p-gruppe[data-rom=stue] .p-rom'); await s.click('text=Nytt rom'); await fyll(s, { navn: 'Vindfang' }); await lagre(s);
  const id = await s.evaluate(() => Object.entries(window.SV.S.rom).find((x) => x[1].navn === 'Vindfang')[0]); assert.equal(await S(s, `rom.${id}.plan`), null);
  await s.click(`.p-gruppe[data-rom="${id}"] .p-rom`); await s.click('text=Sett mål'); await fyll(s, { b: '1,75', d: '2' }); await lagre(s); await s.waitForSelector('text=Velg et rom det ligger inntil'); assert.equal(await S(s, `rom.${id}.plan`), null, 'plasseringen gjettes ikke');
  await fyll(s, { ved: 'gang', side: 'o' }); await lagre(s); const p = await S(s, `rom.${id}.plan`); assert.deepEqual([p.x, p.y, p.b, p.d], [4, -2, 1.75, 2]);
});

test('dører og vinduer: ny på valgt vegg, sjekk av plass, og de flytter seg med rommet', async () => {
  const s = await side(PC, 'plan'); await s.click('text=Rediger plan'); await s.click('text=Ny dør eller vindu');
  await fyll(s, { type: 'vindu', vegg: 'gjest#1', fra: '3' }); await lagre(s); await s.waitForSelector('text=Får ikke plass på veggen'); await fyll(s, { fra: '1', bredde: '1,2' }); await lagre(s);
  const a = await s.evaluate(() => Object.entries(window.SV.S.apninger).find((x) => x[0].length > 4)); assert.deepEqual({ ...a[1], notat: '' }, { etasje: '2. etasje', type: 'vindu', notat: '', bunn: 0.9, topp: 2.1, x1: 10, y1: 5, x2: 10, y2: 6.2 });
  const r = await s.locator('.p-gruppe[data-rom=gjest] .p-rom').boundingBox(), m = 40 * await s.evaluate(() => document.querySelector('.planark').getScreenCTM().a), gulv = await s.waitForFunction(() => { const p = window.SV.S.rom.gjest.plan; if (!window.SV.mobler.iRommet('gjest').length) return null; for (let u = 0.3; u < 0.8; u += 0.05) for (let v = 0.3; v < 0.8; v += 0.05) if (!window.SV.mobler.ved('2. etasje', p.x + u * p.b, p.y + v * p.d, 0.25)) return [u, v]; return null; }).then((x) => x.jsonValue()), x = r.x + r.width * gulv[0], y = r.y + r.height * gulv[1]; /* på gulvet: tar man i et møbel, flyttes det og ikke rommet */
  await s.mouse.move(x, y); await s.mouse.down(); await s.mouse.move(x + m, y + m, { steps: 5 }); await s.mouse.move(x + 2 * m, y + m, { steps: 5 }); await s.mouse.up();
  assert.deepEqual(await s.evaluate(([i]) => { const { S } = window.SV, p = S.rom.gjest.plan, q = S.apninger[i]; return [p.x, p.y, q.x1, q.y1]; }, a), [8.5, 5, 12, 6]);
  if (process.env.BILDER) await s.screenshot({ path: process.env.BILDER + '/rediger.png', fullPage: true });
  await s.click('#kart_angre'); assert.deepEqual(await s.evaluate(([i]) => { const { S } = window.SV; return [S.rom.gjest.plan.x, S.apninger[i].x1]; }, a), [6.5, 10]);
});

test('punkter: høyde i skjemaet, og dra beholder høyden. Nettutstyr kan også dras', async () => {
  const s = await side(PC, 'plan'); await s.click('.segment >> text=1. etasje'); await s.click('text=Rediger plan'); await s.click('.lagknapp:has-text("Nett")');
  assert.match(await s.textContent('.plan-fot'), /plassering ikke satt/);
  const dra = async (sel, dx) => { const r = await s.locator(sel).boundingBox(); await s.mouse.move(r.x + r.width / 2, r.y + r.height / 2); await s.mouse.down(); await s.mouse.move(r.x + dx, r.y + 12, { steps: 6 }); await s.mouse.up(); };
  await dra('[data-id=p2]', 60); assert.equal(await S(s, 'punkter.p2.pos.z'), 1.15); assert.ok(await S(s, 'punkter.p2.pos.x') > 0.45);
  await dra('[data-id=n6]', -80); assert.ok((await S(s, 'nett.n6.pos')).x > 0);
  await s.evaluate(() => window.SV.redigerPunkt('p2')); await fyll(s, { z: '1,3' }); await lagre(s); assert.equal(await S(s, 'punkter.p2.pos.z'), 1.3); assert.equal(await S(s, 'punkter.p2.z'), null);
});

test('høyder og tak: tomme felt utelates', async () => {
  const s = await side(MOBIL, 'plan'); await s.click('text=Rediger plan'); await s.evaluate(() => { const b = window.SV.S.meta.bygg; window.SV.write('meta', 'bygg', { ...b, fasade: { Loft: { type: 'panel', farge: '#884422' } }, tak: { ...b.tak, farge: '#333333' } }); }); await s.click('text=Høyder og tak'); await fyll(s, { innervegg: '', vinkel: '35' }); await lagre(s);
  const y = await S(s, 'meta.bygg'); assert.deepEqual(y.fasade, { Loft: { type: 'panel', farge: '#884422' } }); assert.equal(y.tak.farge, '#333333'); assert.equal(y.tak.vinkel, 35); assert.ok(!('innervegg' in y)); assert.deepEqual(y.etasjer.map((e) => e.gulv), [0, 2.6, 5.3]);
});

const MODUL = `export function lagHus3d(el, { data, onVelg, rein }) { if (rein) return { bilde: async () => new Blob(), stopp() {} }; const k = window.kall = []; el.append(document.createElement('canvas')); window.velg = onVelg; k.push(['lag', Object.keys(data).sort().join()]);
  return Object.fromEntries(['oppdater','settEtasje','settLag','settKurs','velg','stopp'].map((n) => [n, (a) => { k.push([n, n === 'oppdater' ? a.rom.stue.navn : a]); }])); }`;
test('3D: lastes først når den åpnes, følger dataene og ryddes opp', async () => {
  const s = await side(MOBIL, 'oversikt', MODUL); let lastet = 0; s.on('request', (r) => { if (/hus3d/.test(r.url())) lastet++; }); await s.waitForTimeout(200); assert.equal(lastet, 0);
  await s.click('#mer'); await s.click('.mer-liste a[href="#3d"]'); await s.waitForSelector('.tre-d canvas'); await s.waitForSelector('.segment button:enabled');
  assert.match(await s.textContent('#view'), /Ikke plassert: Kaldtloft/); await s.click('.segment >> text=1. etasje'); await s.locator('.lagknapp:has-text("Tak")').first().evaluate((k) => k.click());
  await s.evaluate(() => { window.velg({ type: 'punkt', id: 'p2' }); const { S } = window.SV; window.SV.write('rom', 'stue', { ...S.rom.stue, navn: 'Storstue' }); }); await s.waitForSelector('h2:has-text("Stikk over benken")');
  await s.waitForFunction(() => window.kall.some((x) => x[0] === 'oppdater' && x[1] === 'Storstue')); await s.click('#bunn a[href="#oversikt"]'); await s.waitForSelector('.hjem-sok');
  const k = await s.evaluate(() => window.kall); assert.deepEqual(k[0], ['lag', 'apninger,kurser,meta,nett,nettmal,punkter,rom,saker,uteplasser']); assert.ok(k.some((x) => x[0] === 'settEtasje' && x[1] === '1. etasje')); assert.ok(k.some((x) => x[0] === 'settLag' && x[1].tak === false)); assert.equal(k.at(-1)[0], 'stopp');
});
test('3D mangler: rolig beskjed, og resten virker', async () => {
  const n = feil.length, s = await side(MOBIL, '3d', 'nett'); await s.waitForSelector('text=Får ikke åpnet 3D-visningen'); await s.click('#bunn a[href="#plan"]'); await s.waitForSelector('.planark');
  assert.ok(feil.splice(n).every((x) => /Failed to load resource/.test(x)));
});
test('kan installeres: manifest og ikoner finnes', async () => {
  const s = await side(); const m = await s.evaluate(async () => { const u = document.querySelector('link[rel=manifest]').href, x = await (await fetch(u)).json(); return { d: x.display, ok: (await Promise.all(x.icons.map(async (i) => { const b = await createImageBitmap(await (await fetch(new URL(i.src, u))).blob()); return b.width + 'x' + b.height === i.sizes; }))).every(Boolean) }; }); assert.deepEqual(m, { d: 'standalone', ok: true });
});
test('ingen feil i konsollen', () => assert.deepEqual(feil, []));
