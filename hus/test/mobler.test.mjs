/* Flytte møbler i «Rediger plan»: rom.mobler. Oppdiktet hus. Reglene for selve plassen testes i 3d/mobler.test.mjs. */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, writeFile, mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tjener, chromium, MOBIL, PC } from './hjelp.mjs';
import { flett } from '../js/flett.js';
let t, b; before(async () => { t = await tjener(); b = await chromium.launch(); }); after(async () => { await b.close(); await t.stopp?.(); });
async function apne(m, rediger = true) {
  const s = await (await b.newContext({ ...m, reducedMotion: 'reduce', acceptDownloads: true })).newPage(); s.feil = []; s.on('pageerror', (e) => s.feil.push(e.message)); s.on('console', (x) => { if (x.type() === 'error') s.feil.push(x.text()); });
  await s.goto(t.url + '?demo&mobler=1&tegne=paa#plan'); await s.waitForSelector('.p-gruppe'); await s.evaluate((r) => { Object.assign(SV.ui.plan, { etasje: '1. etasje', rediger: r, ark: 'liten' }); SV.render(); }, rediger); await s.waitForSelector('.p-etasje:not(.p-gammel) .p-mobel'); await s.waitForTimeout(150); return s;
}
const felt = (s, rom = 'stue') => s.evaluate((r) => SV.S.rom[r].mobler, rom);
const finn = (s, id, rom = 'stue') => s.evaluate(([r, i]) => { const x = SV.mobler.finn(r, i); return x && { x: x.x, y: x.y, vinkel: x.vinkel, flyttet: x.flyttet }; }, [rom, id]);
const alle = (s) => s.evaluate(() => ['Kjeller / sokkel', '1. etasje', '2. etasje'].map((e) => { const l = []; for (const r of SV.liste('rom')) if (r.etasje === e) for (const x of SV.mobler.iRommet(r.id)) l.push([r.id, x.id, x.x, x.y, x.vinkel]); return l; }));
const midt = async (s, id, rom = 'stue') => s.evaluate(([r, i]) => { const x = SV.mobler.finn(r, i), svg = document.querySelector('.p-etasje:not(.p-gammel)'), m = svg.getScreenCTM(), p = new DOMPoint(x.flate.reduce((a, q) => a + q[0], 0) * 10, x.flate.reduce((a, q) => a + q[1], 0) * 10).matrixTransform(m); return { x: p.x, y: p.y }; }, [rom, id]);

test('PC: dra et møbel, drei det, ta det bort, legg det tilbake og sett alt tilbake, med angre', async () => {
  const s = await apne(PC), foer = await alle(s), sofa = await finn(s, 'sofa'); assert.equal(await felt(s), undefined); assert.match(await s.textContent('.kart-lag'), /Eksempelmøbler/);
  const q = await midt(s, 'sofa'); await s.mouse.move(q.x, q.y); await s.mouse.down(); await s.mouse.move(q.x + 60, q.y - 10, { steps: 4 }); await s.mouse.move(q.x + 160, q.y - 30, { steps: 6 }); await s.mouse.up();
  const n = await finn(s, 'sofa'); assert.ok(n.flyttet && n.x > sofa.x + 0.1, JSON.stringify([sofa, n])); assert.deepEqual(await felt(s), [{ id: 'sofa', x: n.x, y: n.y, vinkel: n.vinkel }], 'bare det flyttede lagres');
  assert.doesNotMatch(await s.textContent('.kart-lag'), /Eksempelmøbler/); assert.match(await s.textContent('.ark-hode'), /Sofa.*Flyttet hit/);
  await s.click('#mob_drei'); assert.equal((await finn(s, 'sofa')).vinkel, (n.vinkel + 90) % 360);
  await s.evaluate(() => SV.steg.bak()); assert.equal((await finn(s, 'sofa')).vinkel, n.vinkel); await s.evaluate(() => SV.steg.bak()); assert.equal(await felt(s), undefined); assert.deepEqual(await alle(s), foer);
  await s.evaluate(() => { SV.steg.fram(); SV.steg.fram(); }); assert.equal((await felt(s)).length, 1);
  /* ta bort, legg tilbake */
  const p = await midt(s, 'plante'); await s.mouse.click(p.x, p.y); await s.click('.ark-acts >> text=Ta bort'); assert.equal(await finn(s, 'plante'), null); assert.deepEqual((await felt(s)).find((x) => x.id === 'plante'), { id: 'plante', borte: true });
  await s.click('.mobler-borte >> text=Legg tilbake'); assert.ok(await finn(s, 'plante')); assert.ok(!(await felt(s)).some((x) => x.id === 'plante'));
  await s.click('text=Sett tilbake slik det var'); assert.equal(await s.evaluate(() => 'mobler' in SV.S.rom.stue), false); assert.deepEqual(await alle(s), foer); assert.deepEqual(s.feil, []);
});

test('telefon: første trykk velger, så dras møbelet med fingeren, og ingenting ruller sidelengs', async () => {
  const s = await apne(MOBIL), q = await midt(s, 'spisebord'); await s.touchscreen.tap(q.x, q.y); assert.deepEqual(await s.evaluate(() => SV.ui.plan.mobel), { rom: 'stue', id: 'spisebord' }); assert.equal(await felt(s), undefined);
  const for_ = await finn(s, 'spisebord'), p = await midt(s, 'spisebord'), cdp = await s.context().newCDPSession(s), pek = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  await pek('touchStart', p.x, p.y); for (let i = 1; i <= 6; i++) await pek('touchMove', p.x + i * 3, p.y - i * 8); await pek('touchEnd'); await s.waitForTimeout(100);
  const n = await finn(s, 'spisebord'); assert.ok(n.flyttet && Math.hypot(n.x - for_.x, n.y - for_.y) > 0.03, JSON.stringify([for_, n])); assert.equal(await s.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  for (const sel of ['#mob_drei', '#mob_litt_v', '#mob_litt_h']) { const k = await s.locator(sel).boundingBox(); assert.ok(k.height >= 40 && k.x >= 0 && k.x + k.width <= 390, sel + JSON.stringify(k)); } assert.deepEqual(s.feil, []);
});

test('tastatur: velg med Enter, flytt med piltastene, drei med R, og ett angre tar hele flyttingen', async () => {
  const s = await apne(PC), f = '.p-etasje:not(.p-gammel) [data-mid=spisebord][data-mrom=stue]', foer = await finn(s, 'spisebord'); await s.focus(f); await s.keyboard.press('Enter');
  for (let i = 0; i < 4; i++) await s.keyboard.press('ArrowLeft'); const n = await finn(s, 'spisebord'); assert.ok(n.x < foer.x, JSON.stringify([foer, n])); assert.equal(await s.evaluate(() => document.activeElement.dataset.mid), 'spisebord');
  await s.keyboard.press('r'); assert.notEqual((await finn(s, 'spisebord')).vinkel, foer.vinkel); await s.evaluate(() => SV.steg.bak()); assert.equal(await felt(s), undefined); assert.deepEqual(s.feil, []);
});

test('uten feltet er alt som før: ingen felt skrives av å åpne, velge eller lukke', async () => {
  const s = await apne(PC), rader = () => s.evaluate(() => JSON.stringify(SV.S.rom)), foer = await rader(); const q = await midt(s, 'sofa'); await s.mouse.click(q.x, q.y); await s.click('.ark-hode [aria-label=Lukk]'); await s.click('text=Ferdig'); assert.equal(await rader(), foer);
  assert.equal(await s.locator('.p-mobel.flyttbar,.p-mobel.egen').count(), 0); assert.ok(await s.locator('.p-mobel').count() > 5);
});

test('flyttes en vegg, blir det flyttede møbelet stående der det står i huset', async () => {
  const s = await apne(PC); const l = await s.evaluate(() => { SV.write('rom', 'stue', { ...SV.S.rom.stue, mobler: [{ id: 'sofa', x: 0.5, y: 0.5, vinkel: 0 }, { id: 'plante', borte: true }] }); const p = SV.S.rom.stue.plan, i = SV.geo.vegger(p).findIndex((v) => v.nx < -0.9), u = SV.geo.flyttVegg('stue', i, 1), r = u.rom.stue, m = r.mobler[0]; return { m: u.m, plante: r.mobler[1], for_: p.x + 0.5 * p.b, naa: r.plan.x + m.x * r.plan.b, bredde: [p.b, r.plan.b] }; });
  assert.ok(Math.abs(l.m) > 0.5); assert.ok(Math.abs(l.for_ - l.naa) < 0.01, JSON.stringify(l)); assert.notEqual(...l.bredde); assert.deepEqual(l.plante, { id: 'plante', borte: true });
});

test('fletting: to som flytter hvert sitt møbel, eller ett møbel og navnet, beholder begge', () => {
  const g = { navn: 'Stue', mobler: [{ id: 'sofa', x: 0.2, y: 0.2, vinkel: 0 }] }, m = { ...g, mobler: [{ id: 'sofa', x: 0.4, y: 0.2, vinkel: 0 }] }, d = { navn: 'Stua', mobler: [...g.mobler, { id: 'plante', borte: true }] };
  assert.deepEqual(flett(g, m, d), { data: { navn: 'Stua', mobler: [{ id: 'sofa', x: 0.4, y: 0.2, vinkel: 0 }, { id: 'plante', borte: true }] }, konflikter: [] });
  const u = { navn: 'Stue' }; assert.deepEqual(flett(u, { ...u, mobler: [{ id: 'seng', x: 0.1, y: 0.1, vinkel: 0 }] }, { ...u, mobler: [{ id: 'pult', borte: true }] }).data.mobler.map((x) => x.id).sort(), ['pult', 'seng'], 'begge flytter for første gang');
  assert.deepEqual(flett(g, m, { ...g, mobler: [{ id: 'sofa', x: 0.9, y: 0.2, vinkel: 0 }] }).konflikter, ['mobler'], 'samme møbel: man blir spurt');
  assert.deepEqual(flett(g, { navn: 'Stue' }, { ...g, navn: 'Stua' }), { data: { navn: 'Stua' }, konflikter: [] }, 'satt tilbake er satt tilbake');
});

test('lagring, sikkerhetskopi og import beholder feltet, også etter at rommet er redigert i skjemaet', async () => {
  const s = await apne(PC), mob = [{ id: 'sofa', x: 0.5, y: 0.5, vinkel: 90 }, { id: 'plante', borte: true }]; await s.evaluate((m) => { SV.write('rom', 'stue', { ...SV.S.rom.stue, mobler: m }); SV.render(); }, mob);
  await s.evaluate(() => SV.redigerRom('stue')); await s.fill('#f_navn', 'Stue mot sør'); await s.click('#dlg .btn.primary'); assert.deepEqual(await felt(s), mob);
  const kopi = await s.evaluate(() => SV.jsonKopi()); assert.deepEqual(JSON.parse(kopi).rom.stue.mobler, mob);
  const fil = join(await mkdtemp(join(tmpdir(), 'hus-')), 'kopi.json'); await writeFile(fil, kopi); assert.ok((await readFile(fil, 'utf8')).includes('mobler'));
  await s.evaluate(() => { SV.mobler.nullstill('stue'); SV.go('innstillinger'); }); await s.waitForSelector('#imp_fil', { state: 'attached' }); await s.setInputFiles('#imp_fil', fil); await s.waitForSelector('text=Forhåndsvisning'); assert.match(await s.textContent('.imp-liste'), /møbler/); await s.check('#imp_bytt'); await s.click('text=/^Hent inn \\d+ rad/'); assert.deepEqual(await felt(s), mob); assert.deepEqual(s.feil, []);
});

test('3D og «Rediger plan» sier at møblene kan flyttes, og bare de som ikke er flyttet, kalles eksempler', async () => {
  const s = await apne(PC); await s.evaluate(() => { SV.ui.plan.valgt = SV.ui.plan.mobel = null; SV.render(); }); assert.match(await s.textContent('.ark-acts'), /Møblene kan dras/);
  const les = async () => { await s.evaluate(() => { location.hash = '#3d'; }); if (!await s.locator('#tre_mobler').count()) await s.click('#tre_panel:not([disabled])'); await s.waitForSelector('#tre_mobler', { state: 'attached' }); return s.evaluate(() => document.querySelector('#tre_mobler').parentElement.textContent); };
  assert.match(await les(), /Eksempelmøbler.*Rediger plan/); await s.evaluate(() => { const x = SV.mobler.finn('stue', 'sofa'); SV.mobler.sett('stue', { id: 'sofa', x: x.x, y: x.y, vinkel: (x.vinkel + 90) % 360 }); SV.render(); });
  const n = await les(); assert.match(n, /ikke har flyttet, er eksempler/); assert.doesNotMatch(n, /Eksempelmøbler/); assert.deepEqual(s.feil, []);
});
