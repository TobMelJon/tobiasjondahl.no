/* Siden om én sak. Alt er oppdiktet. Kjøres med: node --test hus/test/sak.test.mjs */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { tjener, chromium, MOBIL, vokt } from './hjelp.mjs';

let t, b; const feil = [];
before(async () => { t = await tjener(); b = await chromium.launch(); });
after(async () => { await b.close(); t.stopp(); assert.deepEqual(feil, []); });
const PLAN = 'La kursen stå avslått til ledningen er byttet.\n1. Grav opp ved porten.\n2. Mål på nytt med 5.5 m kabel.\n3. Skriv ned.';
async function apne(sak = {}) { const c = await b.newContext(MOBIL), s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '?demo#saker'); await s.evaluate(([p, x]) => { window.SV.write('saker', 'sx', { tittel: 'Jordfeil på kursen til hagelampene', system: 'El', alvor: 'høy', status: 'åpen', romId: '', nesteSteg: p, ...x }); window.SV.apneSak('sx'); }, [PLAN, sak]); await s.waitForSelector('.sak-steg'); return { c, s, sak: () => s.evaluate(() => window.SV.S.saker.sx) }; }

test('en måling på få trykk: tall, enhet, sted, og en til uten å lukke', async () => {
  const { c, s, sak } = await apne(); const k = await s.locator('.sak-bunn .btn').first().boundingBox(); assert.ok(k.height >= 44 && k.y > 600, 'nederst der tommelen er');
  await s.click('.sak-bunn >> text=Måling'); assert.equal(await s.evaluate(() => document.activeElement.id), 'maal_verdi'); await s.click('#dlg button[type=submit]'); await s.waitForSelector('text=Skriv det du leste av'); await s.keyboard.type('0.8'); await s.click('.sak-brikker .btn:text-is("MΩ")'); await s.fill('#maal_hvor', 'L1 mot jord'); await s.click('text=Lagre, og mål en til');
  assert.equal(await s.inputValue('#maal_verdi'), ''); await s.fill('#maal_verdi', '231'); await s.click('.sak-brikker .btn:text-is("V")'); await s.keyboard.press('Escape'); assert.deepEqual((await sak()).logg.map((x) => [x.type, x.tekst]), [['Måling', 'L1 mot jord: 0,8 MΩ']]);
  await s.click('.sak-bunn >> text=Måling'); assert.equal(await s.innerText('#maal_enhet'), 'MΩ', 'husker enheten'); await s.click('.sak-brikker >> text=L1 mot jord'); await s.keyboard.type('12'); await s.keyboard.press('Enter'); await s.waitForSelector('.logg.maalt >> text=L1 mot jord: 12 MΩ'); await s.click('#toast button'); assert.equal((await sak()).logg.length, 1); await c.close();
});
test('planen: ett steg om gangen, «Gjort» går i loggen, og kursen skal fortsatt stå av', async () => {
  const { c, s, sak } = await apne(); assert.equal(await s.innerText('.sak-naa'), 'Grav opp ved porten.'); await s.click('.sak-steg summary'); assert.equal(await s.locator('.sak-steg li').count(), 2); await s.click('text=Gjort');
  assert.equal((await sak()).nesteSteg, 'La kursen stå avslått til ledningen er byttet.\n2. Mål på nytt med 5.5 m kabel.\n3. Skriv ned.'); assert.equal(await s.innerText('.sak-naa'), 'Mål på nytt med 5.5 m kabel.'); await s.waitForSelector('.logg >> text=Gjort: Grav opp ved porten.'); await s.click('#toast button'); assert.equal((await sak()).nesteSteg, PLAN); await c.close();
  const e = await apne({ nesteSteg: 'La kursen stå avslått til ledningen er byttet.' }); await e.s.click('text=Gjort'); assert.equal((await e.sak()).nesteSteg, ''); await e.s.waitForSelector('text=Skriv neste steg'); assert.ok(await e.s.evaluate(async () => (await import('./js/kurssak.js')).skalAv(window.SV.S.saker.sx)), 'ett trykk på Gjort fjerner ikke varselet'); await e.c.close();
});
test('notat: teksten overlever at arket lukkes, og en leser ser ingen knapper', async () => {
  const { c, s, sak } = await apne(); await s.click('.sak-bunn >> text=Notat'); await s.keyboard.type('Vått i koblingsboksen'); await s.keyboard.press('Escape'); await s.click('.sak-bunn >> text=Notat'); assert.equal(await s.inputValue('#logg_tekst'), 'Vått i koblingsboksen'); await s.click('.sak-brikker >> text=Tiltak'); await s.click('#dlg button[type=submit]'); assert.deepEqual((await sak()).logg.map((x) => [x.type, x.tekst]), [['Tiltak', 'Vått i koblingsboksen']]);
  assert.equal(await s.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); await s.evaluate(() => { window.SV.ui.readOnly = true; window.SV.render(); }); await s.waitForFunction(() => !document.querySelector('.sak-bunn, .sak-steg .btn')); await c.close();
});
test('stegene leses riktig ut av teksten', async () => {
  const { c, s } = await apne(); const g = await s.evaluate(async () => { const { stegene } = await import('./js/sak.js'), f = (x) => { const r = stegene(x); return [r.foran, ...r.steg.map((y) => y.tekst)]; }; return ['', 'Ring rørleggeren.', '1. Se 2. Mål 3. Bytt', 'Først: 1) Se 2) Mål', '- Se\n- Mål', 'Bestilt 2. januar', 'Bytt 3 meter. 2 stikk.', 'Se\nMål'].map(f); });
  assert.deepEqual(g, [[''], ['', 'Ring rørleggeren.'], ['', 'Se', 'Mål', 'Bytt'], ['Først:', 'Se', 'Mål'], ['', 'Se', 'Mål'], ['', 'Bestilt 2. januar'], ['', 'Bytt 3 meter. 2 stikk.'], ['', 'Se\nMål']]); await c.close();
});
test('Hjem: kursen som skal stå av øverst, Loggfør finner saken, og kranen er ett trykk unna selv om lista er lukket', async () => {
  const { c, s } = await apne(); await s.evaluate(() => { window.SV.write('kurser', 'hl', { skapId: 'hoved', nr: '13', navn: 'Hagelamper', status: 'bekreftet' }); location.hash = 'oversikt'; }); await s.waitForSelector('.hjem-sak'); assert.match(await s.locator('.hjem .sheet > *').first().innerText(), /Kurs 13 skal stå av\s+Jordfeil på kursen til hagelampene\s+La kursen stå avslått[^\n]*Steg 1 av 3: Grav opp ved porten/);
  const b2 = await s.locator('.hurtig').boundingBox(), h1 = await s.locator('.hjem-sak').first().boundingBox(); assert.ok(b2.y + b2.height < 600 && h1.y + h1.height < 785, 'uten å rulle'); assert.equal(await s.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0);
  assert.ok(!(await s.locator('#nod-hovedkran').isVisible())); await s.click('.haster >> text=Stopp vannet'); await s.waitForFunction(() => document.activeElement.id === 'nod-hovedkran'); assert.ok(await s.locator('#nod-hovedkran').isVisible());
  await s.click('.hurtig >> text=Loggfør'); await s.click('#dlg .ark-rad:has-text("hagelampene")'); await s.waitForSelector('.sak-bunn'); await s.evaluate(() => { const S = window.SV.S.saker; for (const id of Object.keys(S)) if (id !== 'sx') window.SV.write('saker', id, { ...S[id], status: 'løst' }); location.hash = 'oversikt'; }); await s.click('.hurtig >> text=Loggfør'); await s.waitForSelector('h1:text-is("Jordfeil på kursen til hagelampene")'); await c.close();
});

test('punkter uten plass: Rom sier hva du får igjen, og knappen går rett til å sette ut det første; borte når alt er satt', async () => {
  const c = await b.newContext(MOBIL), s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '?demo#rom'); await s.waitForSelector('.romliste'); assert.equal(await s.locator('.sett-ut').count(), await s.evaluate(() => (Object.keys(window.SV.S.punkter).some((id) => { const p = window.SV.S.punkter[id], r = window.SV.S.rom[p.romId]; return !p.pos && r && r.plan && r.plan.b; }) ? 1 : 0)));
  await s.evaluate(() => { const S = window.SV.S; for (const id of Object.keys(S.punkter)) { const p = { ...S.punkter[id] }; delete p.pos; window.SV.write('punkter', id, p); } window.SV.render(); }); const n = Number((await s.locator('.sett-ut').innerText()).match(/^(\d+) punkter/)[1]); assert.ok(n > 5); await s.click('.sett-ut .btn'); await s.waitForSelector('.kl-hode >> text=Trykk der'); const k = await s.locator('.kl-flate').boundingBox(); await s.mouse.click(k.x + k.width / 2, k.y + k.height / 2); await s.waitForSelector('text=er plassert');
  await s.evaluate(() => { location.hash = 'rom'; }); await s.waitForSelector(`.sett-ut >> text=${n - 1} punkter`); await s.evaluate(() => { window.SV.ui.readOnly = true; window.SV.render(); }); await s.waitForFunction(() => !document.querySelector('.sett-ut')); await c.close();
});

test('en sak har egen adresse: tilbake havner der du slapp, oppdatering og lenke virker, og en sak som er borte, sier det', async () => {
  const { c, s } = await apne(); assert.equal(await s.evaluate(() => location.hash), '#saker/sx'); await s.evaluate(() => { for (let i = 0; i < 25; i++) window.SV.write('saker', 'q' + i, { tittel: 'Prøvesak ' + i, system: 'Bygg', alvor: 'lav', status: 'åpen' }); location.hash = 'saker'; }); await s.waitForSelector('[data-sak=q20]');
  await s.locator('[data-sak=q20]').scrollIntoViewIfNeeded(); await s.waitForTimeout(150); const y = await s.evaluate(() => scrollY); assert.ok(y > 300); const paaPlass = () => s.waitForFunction((v) => document.querySelector('.sak-rad') && Math.abs(scrollY - v) < 3, y);
  await s.click('[data-sak=q20]'); await s.waitForSelector('.sak-bunn'); assert.equal(await s.evaluate(() => scrollY), 0); await s.goBack(); await paaPlass(); await s.goForward(); await s.waitForSelector('h1:text-is("Prøvesak 20")'); await s.click('text=← Alle saker'); await paaPlass(); assert.equal(await s.evaluate(() => location.hash), '#saker');
  await s.goto(t.url + '?demo#oversikt'); await s.waitForSelector('.hurtig'); const id = await s.evaluate(() => Object.keys(window.SV.S.saker)[0]); await s.goto(t.url + '?demo#saker/' + id); await s.waitForSelector('.sak-bunn'); await s.reload(); await s.waitForSelector('.sak-bunn'); await s.click('text=← Alle saker'); await s.waitForSelector('.sak-rad'); await s.evaluate(() => { location.hash = 'saker/finnesikke'; }); await s.waitForSelector('text=Saken finnes ikke lenger'); await c.close();
});
test('en plan som bare vurderes, leses ikke som bestemt på Hjem og i lista', async () => {
  const { c, s } = await apne({ nesteSteg: 'Planen som vurderes: ikke bestemt ennå\n1. Ny kabel.\n2. Mål.' }), kort = (n) => s.evaluate((x) => window.SV.nesteKort({ nesteSteg: x }), n);
  assert.equal(await kort('Planen som vurderes: ikke bestemt ennå\n1. Ny kabel.\n2. Mål.'), 'Planen som vurderes, steg 1 av 2: Ny kabel.'); assert.equal(await kort(PLAN), 'La kursen stå avslått til ledningen er byttet. Steg 1 av 3: Grav opp ved porten.'); assert.equal(await kort('2. Mål.\n3. Skriv.'), 'Neste, steg 2 av 3: Mål.'); assert.equal(await kort('Ring.'), 'Neste: Ring.'); assert.equal(await kort(''), 'Neste steg er ikke bestemt');
  for (const v of ['saker', 'oversikt']) { await s.evaluate((x) => { location.hash = x; }, v); await s.waitForSelector('[data-sak=sx] >> text=Planen som vurderes, steg 1 av 2: Ny kabel.'); } await c.close();
});

test('et trykk går ikke tapt når siden får nytt mens fingeren er nede, og det nye kommer rett etterpå', async () => {
  const { c, s, sak } = await apne(); await s.locator('.sak-steg >> text=Gjort').hover(); await s.mouse.down(); await s.evaluate(() => { window.SV.write('saker', 'sx', { ...window.SV.S.saker.sx, tittel: 'Nytt navn' }); window.SV.scheduleRender(); }); await s.waitForTimeout(120); assert.equal(await s.locator('h1:text-is("Nytt navn")').count(), 0); await s.mouse.up(); await s.waitForSelector('text=Flyttet til loggen'); assert.equal((await sak()).logg.length, 1); await s.waitForSelector('h1:text-is("Nytt navn")');
  await s.locator('h1').hover(); await s.mouse.down(); await s.evaluate(() => { window.SV.write('saker', 'sx', { ...window.SV.S.saker.sx, tittel: 'Enda et' }); window.SV.scheduleRender(); }); await s.waitForSelector('h1:text-is("Enda et")'); await s.mouse.up(); await c.close();
});
