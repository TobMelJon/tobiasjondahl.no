/* Ledninger og rør på planen, bryter og lampe, og «Skal jeg bore her?». Oppdiktet hus. */
import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { tjener, chromium, vokt, MOBIL, PC } from './hjelp.mjs';

let t, b; const feil = [];
before(async () => { t = await tjener(); b = await chromium.launch(); });
after(async () => { await b.close(); await t.stopp(); });
async function side(valg = PC, etasje = '1. etasje') {
  const s = await (await b.newContext(valg)).newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '?demo#plan'); await s.waitForSelector('.p-gruppe');
  await s.evaluate((e) => { SV.ui.plan.etasje = e; SV.render(); }, etasje); await s.waitForTimeout(350); return s;
}
const pkt = (s, x, y) => s.evaluate(([a, c]) => { const p = new DOMPoint(a * 40, c * 40).matrixTransform(document.querySelector('.p-etasje:not(.p-gammel)').getScreenCTM()); return [p.x, p.y]; }, [x, y]);
const ark = (s) => s.evaluate(() => document.querySelector('.ark-kropp').innerText);
const synlige = (s) => s.evaluate(() => [...document.querySelectorAll('.p-etasje:not(.p-gammel) [data-foring]:not(.av)')].map((x) => x.dataset.foring).sort());
const legg = (s, id, x) => s.evaluate(([i, d]) => { SV.write('meta', 'foring-' + i, d); SV.render(); }, [id, x]);
const holdInne = async (s, x, y) => { await s.mouse.move(...await pkt(s, x, y)); await s.mouse.down(); await s.waitForTimeout(700); await s.mouse.up(); await s.waitForTimeout(100); };

test('hel strek når den er sett, stiplet når den er antatt eller når det ikke står noe', async () => {
  const s = await side(); await legg(s, 'uten', { slag: 'kaldt vann', etasje: '1. etasje', punkter: [[7, 2], [9, 2]] });
  const stil = (id) => s.evaluate((i) => getComputedStyle(document.querySelector(`[data-foring="${i}"] .strek`)).strokeDasharray, id);
  assert.equal(await stil('foring-9'), 'none'); assert.notEqual(await stil('foring-7'), 'none'); assert.notEqual(await stil('foring-uten'), 'none');
  /* kabelen har fargen til kursen, og rørene skilles med bokstav */
  assert.equal(await s.evaluate(() => { const e = document.querySelector('[data-foring=foring-3]'); return e.style.getPropertyValue('--ff').trim() === String(SV.kursFarge('k3')).trim(); }), true);
  assert.deepEqual(await s.evaluate(() => ['foring-7', 'foring-8', 'foring-9'].map((i) => document.querySelector(`[data-foring=${i}] .f-lapp`).textContent)), ['K', 'V', 'A']);
  await s.context().close();
});

test('lagene slår strekene av og på', async () => {
  const s = await side(); const lag = (k, v) => s.evaluate(([a, c]) => { SV.ui.plan.lag[a] = c; SV.render(); }, [k, v]);
  await lag('vann', false); assert.deepEqual(await synlige(s), ['foring-2', 'foring-3', 'foring-4']); await lag('el', false); assert.deepEqual(await synlige(s), []); await lag('vann', true); assert.deepEqual(await synlige(s), ['foring-7', 'foring-8', 'foring-9']); await s.context().close();
});

for (const [navn, valg] of [['mobil', MOBIL], ['PC', PC]]) test(`trykk på en strek (${navn}): hva, hvor, hvordan vi vet det, dato og bilde, og videre til etasjen under`, async () => {
  const s = await side(valg); await s.evaluate(() => { SV.write('dokumenter', 'bf', { tittel: 'Under badet', kategori: 'Bilde', romId: 'bad', lenke: 'https://example.com/b', notat: '' }); SV.write('meta', 'foring-9', { ...SV.S.meta['foring-9'], bilder: ['bf', 'finnesikke'], dato: '2024-03-02' }); SV.render(); });
  const p = await pkt(s, 8.6, 4.4); if (valg === MOBIL) await s.touchscreen.tap(...p); else await s.mouse.click(...p); await s.waitForSelector('.ark-hode >> text=Avløp');
  const a = await ark(s); for (const x of ['Sett', 'Under gulvet', 'Sett gjennom luka i taket på hybelen', '2024', 'Under badet', 'Ned til etasjen under']) assert.ok(a.includes(x), x + '\n' + a);
  await s.waitForTimeout(500); assert.ok(await s.evaluate(() => { const r = document.querySelector('[data-foring=foring-9] .strek').getBoundingClientRect(), k = document.querySelector('.kart-ark').getBoundingClientRect(); return innerWidth > 700 ? r.right <= k.left : r.bottom <= k.top; }), 'streken ligger under arket');
  await s.keyboard.press('Escape'); assert.equal(await s.evaluate(() => SV.ui.plan.foring), '');
  await s.evaluate(() => { document.querySelector('[data-foring=foring-7]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }); await s.waitForSelector('.ark-hode >> text=Kaldt vann'); assert.match(await ark(s), /Antatt/);
  await s.evaluate(() => { [...document.querySelectorAll('.kart-ark button')].find((x) => x.textContent === 'Følg den ned til sokkelen').click(); }); assert.deepEqual(await s.evaluate(() => [SV.ui.plan.etasje, SV.ui.plan.foring]), ['Kjeller / sokkel', 'foring-5']); await s.context().close();
});

test('en valgt kurs: bare strekene og punktene på den lyser, og arket sier fra når ingen ledninger er lagt inn', async () => {
  const s = await side(); await s.evaluate(() => { SV.ui.plan.kurs = 'k3'; SV.render(); }); assert.deepEqual(await synlige(s), ['foring-2', 'foring-3']); assert.ok(await s.locator('[data-foring].av').count() >= 4);
  assert.match(await ark(s), /Ledninger|LEDNINGER/); assert.match(await ark(s), /Bryter til Taklys/); await s.evaluate(() => { SV.ui.plan.kurs = 'k1'; SV.render(); }); assert.match(await ark(s), /Vi vet ikke hvor ledningene går/); await s.context().close();
});

test('bryteren viser lampen den styrer, lampen viser bryteren, og en slettet lampe gjør ingenting', async () => {
  const s = await side(); const apne = (id) => s.evaluate((i) => { SV.visITegning('punkter', i); }, id);
  await apne('p15'); await s.waitForSelector('[data-styrer=p8]', { state: 'attached' }); assert.match(await ark(s), /Styrer\s*Taklys, Stue/); await s.click('.foring-lenker >> text=Taklys'); assert.equal(await s.evaluate(() => SV.ui.plan.ting.id), 'p8'); assert.match(await ark(s), /Styres av\s*Bryter, Gang/);
  await s.evaluate(() => { SV.remove('punkter', 'p8'); SV.render(); }); await apne('p15'); assert.doesNotMatch(await ark(s), /Styrer/); assert.equal(await s.locator('[data-styrer]').count(), 0);
  /* skjemaet for punktet tar vare på feltet */
  await s.evaluate(() => { SV.redigerPunkt('p15'); }); await s.click('#dlg .btn.primary'); assert.deepEqual(await s.evaluate(() => SV.S.punkter.p15.styrer), ['p8']); await s.context().close();
});

test('flyttes punktet, følger enden av streken med', async () => {
  const s = await side(); const slutt = () => s.evaluate(() => SV.foring.finn('foring-3').p.at(-1)); const a = await slutt(); await s.evaluate(() => { const x = SV.S.punkter.p8; SV.write('punkter', 'p8', { ...x, pos: { ...x.pos, x: 0.5 } }); SV.render(); }); const c = await slutt(); assert.equal(a[0], 4); assert.equal(c[0], 5); await s.context().close();
});

test('hold på en vegg: det som er kjent, det nærmeste først, og aldri at det er trygt', async () => {
  const s = await side(); await holdInne(s, 6.5, 0.9); let a = await ark(s); assert.match(a, /Skal jeg bore her\?/); assert.match(a, /Veggen mellom (Gang og Bad|Bad og Gang)/); assert.ok(a.indexOf('Kaldt vann') > 0 && a.indexOf('Kaldt vann') < a.indexOf('Varmt vann'), a); assert.match(a, /Vi vet ikke hva mer/); assert.doesNotMatch(a, /trygt|fritt|ingen fare/i);
  /* en vegg uten noe */
  await s.keyboard.press('Escape'); await s.waitForTimeout(300); await holdInne(s, 10, 6); a = await ark(s); assert.match(a, /Vi vet ikke/); assert.match(a, /Det betyr ikke at den er tom/); assert.doesNotMatch(a, /trygt|fritt|ingen fare/i); assert.match(a, /TV-stikk|satt på plass|Ingenting er lagt inn/);
  /* midt i et rom skjer ingenting, og et drag er fortsatt et drag */
  await s.keyboard.press('Escape'); await s.waitForTimeout(300); await holdInne(s, 7.5, 6.3); assert.equal(await s.evaluate(() => SV.ui.plan.bore), null);
  await s.evaluate(() => { SV.ui.plan.valgt = null; SV.render(); }); const p = await pkt(s, 6.5, 0.9); await s.mouse.move(...p); await s.mouse.down(); await s.mouse.move(p[0] + 40, p[1] + 10, { steps: 4 }); await s.waitForTimeout(700); await s.mouse.up(); assert.equal(await s.evaluate(() => SV.ui.plan.bore), null); await s.context().close();
});

test('«Skal jeg bore her?» fra rommet: velg veggen med ett trykk, også når laget er av', async () => {
  const s = await side(MOBIL); await s.evaluate(() => { SV.ui.plan.lag.vann = false; SV.apneRom('bad'); }); await s.waitForTimeout(400); await s.evaluate(() => { [...document.querySelectorAll('.kart-ark button')].find((x) => x.textContent === 'Skal jeg bore her?').click(); }); await s.waitForSelector('text=Trykk på veggen du vil bore i.');
  await s.waitForTimeout(400); await s.evaluate(() => { SV.ui.plan.ark = 'liten'; SV.render(); }); await s.touchscreen.tap(...await pkt(s, 6.5, 0.9)); await s.waitForSelector('.p-bore', { state: 'attached' }); assert.match(await ark(s), /Kaldt vann/); assert.ok((await synlige(s)).includes('foring-7')); await s.context().close();
});

test('ødelagte og ukjente rader velter ingenting, og de vises i loggen med navn', async () => {
  const s = await side(); const n = (await synlige(s)).length;
  for (const [i, x] of [{ slag: 'hemmelig', etasje: '1. etasje', punkter: [[1, 1], [2, 2]] }, { slag: 'kabel', etasje: '1. etasje', punkter: [[1, 1]] }, { slag: 'kabel', etasje: '1. etasje' }, { slag: 'kabel', etasje: '1. etasje', punkter: [['a', null], [1, 2]] }, { slag: 'kabel', etasje: '1. etasje', punkter: [[1, 1], [2, 1]], kursId: 'borte', fra: 'borte', bilder: 'x', start: 7 }].entries()) await legg(s, 'rar' + i, x);
  assert.equal((await synlige(s)).length, n + 1); await s.evaluate(() => { document.querySelector('[data-foring=foring-rar4]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true })); }); assert.match(await ark(s), /ukjent kurs/); assert.match(await ark(s), /Ikke skrevet ned/);
  await s.evaluate(() => { location.hash = 'innstillinger'; }); await s.waitForSelector('.endr'); assert.match(await s.textContent('.endr >> nth=0'), /Kabel, 1. etasje/); await s.context().close();
});

test('uten ledninger og rør er planen som før', async () => {
  const s = await side(); await s.evaluate(() => { for (const k of Object.keys(SV.S.meta)) if (k.startsWith('foring-')) SV.remove('meta', k); SV.render(); }); assert.equal(await s.locator('[data-foring]').count(), 0); await holdInne(s, 6.5, 0.9); assert.match(await ark(s), /Vi vet ikke/); await s.context().close();
});

test('ingen feil i konsollen', () => { assert.deepEqual(feil, []); });
