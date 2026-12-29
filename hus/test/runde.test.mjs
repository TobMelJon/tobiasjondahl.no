/* Sikringsrunden: to skap, to faner, lukket app og uten nett. Kjøres med: node --test hus/test/runde.test.mjs */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { tjener, chromium, MOBIL, vokt } from './hjelp.mjs';

let t, b; const feil = [];
before(async () => { t = await tjener(); b = await chromium.launch(); });
after(async () => { await b.close(); t.stopp(); assert.deepEqual(feil, []); });
const apne = async (c, vei) => { const s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '?demo#' + vei); await s.waitForSelector('body:not(.stengt) #view h1'); return s; };
const data = (s, c, id) => s.evaluate(([c, id]) => window.SV.S[c][id], [c, id]);
const start = async (vei = 'kurser/runde/k3') => { const c = await b.newContext(MOBIL), s = await apne(c, vei); await s.click('text=Jeg er klar'); return { c, s }; };
const trykk = async (s, id, n = 1) => { await s.waitForSelector('.runde-rom'); const e = s.locator('#rp_' + id); if (!await e.count()) await s.click('#rr_' + await s.evaluate((i) => window.SV.S.punkter[i].romId, id)); for (; n--;) await e.click(); };

test('fra El til ferdig kurs: feil kurs vises før noe endres, datoen settes, og Angre tar alt tilbake med svarene', async () => {
  const c = await b.newContext(MOBIL), s = await apne(c, 'kurser'); await s.click('#runde_kort'); await s.waitForSelector('text=Før du begynner'); await s.waitForSelector('text=PC på kontoret'); await s.click('text=Jeg er klar'); await s.click('#runde_k5');
  const for0 = await s.evaluate(() => JSON.stringify([window.SV.S.punkter, window.SV.S.kurser]));
  await trykk(s, 'p10'); await trykk(s, 'p9', 2); await trykk(s, 'p15'); assert.equal(await s.getAttribute('#rp_p9', 'data-v'), 'virker'); await s.click('text=Ferdig med kurs 05');
  await s.waitForSelector('.runde-del:has-text("Var på feil kurs"):has-text("Sto på kurs 03")'); await s.waitForSelector('.runde-del:has-text("tas av kurs 05"):has-text("Gulvvarme")'); await s.waitForSelector('.runde-del:has-text("Nye på kurs 05"):has-text("Speil med lys")'); assert.equal(await s.evaluate(() => JSON.stringify([window.SV.S.punkter, window.SV.S.kurser])), for0);
  await s.click('text=Lagre kurs 05'); await s.waitForSelector('text=Slå på kurs 05 igjen'); const dag = await s.evaluate(() => window.SV.today());
  for (const id of ['p10', 'p15']) { const p = await data(s, 'punkter', id); assert.deepEqual([p.kursId, p.bekreftet, p.testet], ['k5', true, dag]); } const g = await data(s, 'punkter', 'p9'); assert.deepEqual([g.kursId, g.bekreftet], ['', false]); const k = await data(s, 'kurser', 'k5'); assert.deepEqual([k.status, k.testet], ['bekreftet', dag]);
  await s.click('#toast button'); assert.deepEqual(JSON.parse(await s.evaluate(() => JSON.stringify([window.SV.S.punkter, window.SV.S.kurser]))), JSON.parse(for0));
  await s.evaluate(() => { location.hash = 'kurser/runde/k5'; }); await s.waitForSelector('#rp_p10[data-v=dod]'); await c.close();
});

test('to skap: det som hører til skapet bak, blir stående til du sier noe annet', async () => {
  const { c, s } = await start('kurser/runde/k9'); await trykk(s, 'p21'); await trykk(s, 'p22'); await s.click('text=Ferdig med kurs 09'); await s.waitForSelector('.runde-del:has-text("hører til Hybelskap") [aria-pressed=true]:has-text("La dem stå")'); await s.click('text=Lagre kurs 09'); await s.waitForSelector('.runde-paa');
  assert.deepEqual([(await data(s, 'punkter', 'p21')).kursId, (await data(s, 'punkter', 'p22')).kursId], ['h2', 'h1']); assert.equal((await data(s, 'kurser', 'k9')).status, 'bekreftet'); assert.equal(await s.locator('.sheet:has(h2:text-is("Hybelskap"))').innerText().then((x) => /0 av 2 testet/.test(x)), true); await c.close();
});

test('nytt punkt på to trykk, og runden huskes når appen lukkes', async () => {
  const { c, s } = await start(); await trykk(s, 'p15'); const n = await s.evaluate(() => Object.keys(window.SV.S.punkter).length); await s.click('#rn_gang'); await s.click('.runde-ny >> text=Stikkontakt'); assert.equal(await s.evaluate(() => Object.keys(window.SV.S.punkter).length), n + 1); await s.waitForSelector('.runde-plass >> text=Sett den på kartet'); assert.match(await s.locator('.kart-bunn').innerText(), /2 døde/);
  await s.close(); const q = await apne(c, 'oversikt'); assert.match(await q.locator('#runde_kort').innerText(), /Fortsett sikringsrunden[\s\S]*kurs 03/); await q.click('#runde_kort'); await q.waitForSelector('#rp_p15[data-v=dod]'); await c.close();
});

test('to faner: svar fra begge blir med, og en ferdig kurs kommer ikke tilbake', async () => {
  const { c, s } = await start(), q = await apne(c, 'kurser/runde/k3'); await trykk(s, 'p15'); await q.waitForSelector('#rp_p15[data-v=dod]'); await trykk(q, 'p10'); await s.waitForSelector('#rp_p10[data-v=dod]'); await trykk(s, 'p19');
  await q.waitForFunction(() => /3 døde/.test(document.querySelector('.kart-bunn').innerText)); await q.click('text=Ferdig med kurs 03'); await q.waitForSelector('text=Lagre kurs 03'); await trykk(s, 'p10', 2); await q.waitForFunction(() => !/Speil med lys/.test(document.getElementById('view').innerText)); await q.click('text=Lagre kurs 03'); await q.waitForSelector('.runde-paa');
  assert.deepEqual([(await data(q, 'punkter', 'p19')).kursId, (await data(q, 'punkter', 'p10')).kursId], ['k3', '']); await c.close();
});

test('nettet dør midt i runden: den fortsetter, og en leser får ikke begynne', async () => {
  const { c, s } = await start(); await c.setOffline(true); await trykk(s, 'p15'); await s.click('text=Ferdig med kurs 03'); await s.click('text=Lagre kurs 03'); await s.click('.runde-paa .primary'); await s.waitForSelector('text=Slå av kurs'); assert.equal((await data(s, 'punkter', 'p15')).bekreftet, true);
  await s.evaluate(() => { window.SV.ui.readOnly = true; window.SV.render(); }); await s.waitForSelector('text=Du kan bare lese her'); await c.close();
});

test('med en hånd på 390 px: ingenting stikker ut, knappene er store, og siden hopper ikke når du trykker', async () => {
  const { c, s } = await start(); const m = await s.evaluate(() => [document.documentElement.scrollWidth - innerWidth, Math.min(...[...document.querySelectorAll('.pt-toggle,.runde-rom,.kart-bunn .btn')].map((e) => e.getBoundingClientRect().height))]); assert.ok(m[0] <= 0 && m[1] >= 44, m.join());
  await s.evaluate(() => scrollTo(0, 400)); const y = await s.evaluate(() => scrollY); await s.locator('.pt-toggle').nth(2).evaluate((e) => e.click()); await s.waitForTimeout(80); assert.equal(await s.evaluate(() => scrollY), y); await c.close();
});

test('skapet får rommet sitt som valg, foreslått fra teksten som står der, og kursen kan vises i 3D når 3D kan det', async () => {
  const c = await b.newContext(MOBIL), s = await apne(c, 'kurser'); await s.click('#skap_hoved >> text=Rediger'); assert.equal(await s.inputValue('#f_romId'), 'kjellergang'); await s.click('#dlg >> text=Lagre'); assert.equal((await data(s, 'skap', 'hoved')).romId, 'kjellergang');
  await s.evaluate(() => { window.SV.kanKursI3D = () => true; window.SV.visKursI3D = (id) => { window.VIST = id; }; }); await s.click('.kursrad >> nth=0'); await s.click('.kursark >> text=Vis i 3D'); assert.equal(await s.evaluate(() => window.VIST), 'k1'); await c.close();
});
