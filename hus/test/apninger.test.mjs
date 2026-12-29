/* «Rediger plan»: hvert vindu og hver dør kan trykkes på, og lista og kartet viser det samme. Oppdiktet hus. */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { tjener, chromium, MOBIL, PC } from './hjelp.mjs';
let t, b; before(async () => { t = await tjener(); b = await chromium.launch(); }); after(async () => { await b.close(); await t.stopp?.(); });
const vent = (s) => s.evaluate(() => new Promise((f) => { const v = () => requestAnimationFrame(() => requestAnimationFrame(f)); setTimeout(v, 60); }));
async function apne(m, omriss) {
  const s = await (await b.newContext({ ...m, reducedMotion: 'reduce' })).newPage(); s.feil = []; s.on('pageerror', (e) => s.feil.push(e.message)); s.on('console', (x) => { if (x.type() === 'error') s.feil.push(x.text()); });
  await s.goto(t.url + '?demo&tegne=paa#plan'); await s.waitForSelector('.p-gruppe');
  if (omriss) await s.evaluate(() => { const o = [[-0.45, -0.45], [10.45, -0.45], [10.45, 8.45], [-0.45, 8.45]]; SV.write('meta', 'bygg', { ...SV.S.meta.bygg, yttervegg: 0.45, omriss: { '1. etasje': o, '2. etasje': o } }); });
  return s;
}
const tast = async (s, k) => { await s.evaluate((key) => document.querySelector('.p-etasje').ownerSVGElement.dispatchEvent(new KeyboardEvent('keydown', { key })), k); await vent(s); };
const nullstill = (s, etasje, rom) => s.evaluate(([e, r]) => { const p = SV.ui.plan; Object.assign(p, { etasje: e, rediger: true, apning: null, ting: null, lys: null, ark: 'liten', valgt: r ? SV.liste('rom').find((x) => x.etasje === e && x.plan).id : null }); SV.render(); }, [etasje, rom]);
const midt = (s, id) => s.evaluate((id) => { const r = document.querySelector(`.p-etasje [data-apning="${id}"] .p-treff`).getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, over: !!document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)?.ownerSVGElement?.querySelector('.p-etasje') }; }, id);

for (const [navn, m] of [['PC', PC], ['390 bredt', MOBIL]]) for (const omriss of [false, true]) test(`${navn}${omriss ? ', tykk yttervegg' : ''}: et trykk på hver dør og hvert vindu velger den, og raden lyser opp den samme`, async () => {
  const s = await apne(m, omriss); let antall = 0;
  const etasjer = await s.evaluate(() => [...new Set(SV.liste('apninger').map((a) => a.etasje))]); assert.equal(etasjer.length, 3);
  for (const e of etasjer) for (const rom of [false, true]) {
    await nullstill(s, e, rom); await tast(s, '0');
    const ider = await s.evaluate((e) => SV.liste('apninger').filter((a) => a.etasje === e).map((a) => a.id), e); assert.ok(ider.length >= 4, e);
    for (const id of ider) for (const [dx, dy] of m === MOBIL ? [[0, 0], [14, 0], [0, 14]] : [[0, 0]]) {
      await nullstill(s, e, rom); const p = await midt(s, id); if (!p.over) { assert.ok(m === MOBIL, id + ' er dekket'); continue; }
      if (m === MOBIL) await s.touchscreen.tap(p.x + dx, p.y + dy); else await s.mouse.click(p.x, p.y);
      const v = await s.evaluate(() => SV.ui.plan.apning), merke = await s.evaluate(() => !!SV.ui.plan.ting);
      if (dx || dy) { assert.ok(v || merke, `${id} ved siden av`); continue; }
      assert.equal(v, id); assert.equal(await s.locator('.p-apnvalgt').count(), 1, 'håndtakene vises'); assert.equal(await s.getAttribute(`#apn_${id}`, 'aria-pressed'), 'true'); assert.equal(await s.locator('.apn-rad[aria-pressed=true]').count(), 1); antall++;
    }
    await nullstill(s, e, false);
    for (const id of ider) { await s.focus('#apn_' + id); assert.deepEqual(await s.evaluate(() => [...document.querySelectorAll('.p-etasje:not(.p-gammel) .p-apning.lyst')].map((x) => x.dataset.apning)), [id]); }
    if (m === PC) for (const id of ider) { await s.hover('#apn_' + id); assert.deepEqual(await s.evaluate(() => [...document.querySelectorAll('.p-apning.lyst')].map((x) => x.dataset.apning)), [id]); }
    if (m === PC) for (const id of ider) { const p = await midt(s, id); await s.mouse.move(p.x, p.y); assert.deepEqual(await s.evaluate(() => [...document.querySelectorAll('.apn-rad.lyst')].map((x) => x.dataset.apn)), [id]); }
  }
  assert.ok(antall >= (m === PC ? 44 : 30), String(antall)); assert.deepEqual(s.feil, []);
  assert.equal(await s.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
});

test('radene kan skilles uten kartet: rom og himmelretning, og nummer når to er like', async () => {
  const s = await apne(PC); await nullstill(s, '1. etasje', false);
  const navn = () => s.evaluate(() => [...document.querySelectorAll('.apn-rad')].map((x) => x.textContent)); const alle = await navn(); assert.equal(new Set(alle).size, alle.length);
  await s.evaluate(() => { SV.write('meta', 'sol', { ...SV.S.meta.sol, forside: 180 }); SV.write('apninger', 'to', { ...SV.S.apninger.a8, x1: 0.1, x2: 0.8 }); SV.render(); });
  const l = (await navn()).filter((x) => /^Vindu \d/.test(x)); assert.equal(l.length, 2 + (l.length > 2 ? l.length - 2 : 0)); assert.match(l[0], /^Vindu 1, .+, sørveggen/); assert.match(l[1], /^Vindu 2, .+, sørveggen/);
  assert.equal(await s.textContent('[data-nr=to]'), '1'); assert.equal(await s.textContent('[data-nr=a8]'), '2'); assert.match(await s.textContent('#apn_a7'), /nordveggen/);
  await s.evaluate(() => { SV.write('meta', 'sol', { ...SV.S.meta.sol, forside: null }); SV.render(); }); assert.match(await s.textContent('#apn_a8'), /forsiden/);
  assert.match((await navn()).join('|'), /Dør, mellom .+ og /);
});

test('telefon: raden flytter kartet når vinduet er utenfor bildet', async () => {
  const s = await apne(MOBIL); await nullstill(s, '1. etasje', false); for (let i = 0; i < 3; i++) await tast(s, '+');
  for (const id of ['a7', 'a10']) { await s.evaluate((id) => document.getElementById('apn_' + id).click(), id); await vent(s); const p = await midt(s, id); assert.ok(p.x > 10 && p.x < 380 && p.over, id + JSON.stringify(p)); }
});
