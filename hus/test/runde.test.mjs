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

/* Oppdiktede saker. Kurs 6 er ikke testet i eksempelhuset. */
const medSak = async (c, vei, sak) => { const s = await apne(c, 'kurser'); await s.evaluate((x) => { window.SV.write('saker', 'sx', { system: 'El', alvor: 'høy', status: 'åpen', romId: '', nesteSteg: 'Ring noen.', ...x }); window.SV.go(x.vei); }, { ...sak, vei }); await s.click('text=Jeg er klar'); return s; };
test('åpen sak på kursen: vises øverst, foreslås aldri, og runden ber aldri om at den slås på', async () => {
  for (const sak of [{ tittel: 'Varm kabel på kurs 5' }, { tittel: 'Svidd kontakt', kursId: 'k5' }, { tittel: 'Noe med gulvvarme', romId: 'bad' }, { tittel: 'Kursene 3, 5 og 7 må sjekkes' }]) {
    const c = await b.newContext(MOBIL), s = await medSak(c, 'kurser/runde', sak); await s.waitForSelector('.runde-saker summary:has-text("kurs 05"), .runde-saker summary:has-text("Kurs 05")'); await s.waitForSelector('#runde_k5 >> text=Åpen sak'); assert.equal(await s.locator('.btn:has-text("Test kurs 05")').count(), 0, sak.tittel); assert.equal(await s.locator('.btn:has-text("Test kurs 06")').count(), 1);
    await s.click('#runde_k5'); await s.waitForSelector('.kart-top ~ .runde-stopp.crit >> text=Åpen sak på denne kursen'); await trykk(s, 'p9'); await s.click('text=Ferdig med kurs 05'); await s.waitForSelector('.runde-stopp.crit'); await s.click('text=Lagre kurs 05');
    await s.waitForSelector('h2:text-is("La kurs 05 stå av")'); const tekst = await s.locator('#view').innerText(); assert.ok(!/slå på|den er på/i.test(tekst), tekst.slice(0, 500)); assert.match(tekst, /Ring noen/);
    await s.evaluate(() => { location.hash = 'oversikt'; }); await s.waitForSelector('#runde_kort >> text=La kurs 05 stå av'); await s.click('#runde_kort'); await s.click('.runde-paa .btn:text-is("Åpne saken")'); await s.waitForSelector(`h1:has-text("${sak.tittel}")`);
    await s.evaluate(() => { location.hash = 'kurser/runde'; }); await s.click('.runde-paa .btn:has-text("Den står av. Test kurs 06")'); await s.waitForSelector('h1:text-is("Slå av kurs 06")'); await c.close();
  }
});
test('sak som bare er i rommet, er mulig; løst sak og «16 A» teller ikke; en sak uten kurs står likevel i oversikten', async () => {
  const c = await b.newContext(MOBIL), s = await medSak(c, 'kurser/runde/k5', { tittel: 'Lukter svidd', romId: 'bad' }); await s.waitForSelector('.runde-stopp.mulig >> text=Lukter svidd'); assert.equal(await s.locator('.kart-top ~ .runde-stopp.crit').count(), 0);
  await trykk(s, 'p9'); await s.click('text=Ferdig med kurs 05'); await s.click('text=Lagre kurs 05'); await s.waitForSelector('h2:text-is("Se på saken før du slår på kurs 05")');
  const g = await s.evaluate(async () => { const m = await import('./js/kurssak.js'), k = (id) => ({ ...window.SV.S.kurser[id], id }), x = (o) => m.gjelder({ status: 'åpen', system: 'El', ...o }, k('k5')); return [x({ tittel: 'Sikring 5 A er for liten' }), x({ tittel: 'Kurs 15 går' }), x({ tittel: 'Kurs 4-6 går' }), x({ tittel: 'Kurs 5 i Hybelskap' }), x({ tittel: 'Kurs 5 i Hovedskap' }), x({ tittel: 'kurs nr. 05' }), x({ kursId: 'k3', tittel: 'Kurs 5' })]; }); assert.deepEqual(g, ['', '', 'sikker', '', 'sikker', 'sikker', '']);
  await s.evaluate(() => { const w = window.SV.write, x = window.SV.S.saker.sx; w('saker', 'sx', { ...x, romId: '', tittel: 'Uklar lyd' }); window.SV.go('kurser/runde'); }); await s.waitForSelector('.runde-saker >> text=les den først'); await s.evaluate(() => { const S = window.SV.S.saker; for (const id of Object.keys(S)) window.SV.write('saker', id, { ...S[id], status: 'løst' }); window.SV.render(); }); await s.waitForFunction(() => !document.querySelector('.runde-stopp')); await c.close();
});
test('overspenningsvern: ikke med i tellingen eller forslagene, sier hvorfor, og kan tas med likevel', async () => {
  const c = await b.newContext(MOBIL), s = await apne(c, 'kurser'); const lede = async () => (await s.locator('.lede').first().innerText()); await s.evaluate(() => { const S = window.SV.S, w = window.SV.write; for (const id of ['k5', 'k6', 'k8', 'h1', 'h2']) w('kurser', id, { ...S.kurser[id], status: 'bekreftet' }); window.SV.go('kurser/runde'); }); await s.click('text=Jeg er klar'); const for0 = await lede(); assert.match(for0, /^11 av 11/);
  await s.evaluate(() => { window.SV.write('kurser', 'ov', { skapId: 'hoved', nr: '11', navn: 'Overspenningsvern', status: 'antatt' }); window.SV.render(); }); await s.waitForSelector('#runde_ov >> text=Ikke med'); assert.equal(await lede(), for0); assert.equal(await s.locator('.btn:has-text("Test kurs")').count(), 0);
  await s.click('#runde_ov'); await s.waitForSelector('h1:text-is("Kurs 11 Overspenningsvern")'); assert.ok(await s.locator('text=La det stå på').isVisible()); assert.equal(await s.locator('.pt-toggle').count(), 0); await s.click('text=Ta den med likevel'); await s.waitForSelector('h1:text-is("Slå av kurs 11")'); await s.evaluate(() => { location.hash = 'kurser/runde'; }); await s.waitForSelector('.btn:has-text("Test kurs 11")'); assert.match(await lede(), /^11 av 12/); await c.close();
});
test('noe annet døde: vanlige navn etter romtypen på to trykk, siste type først, ingen dobbelte navn; tomme rom er samlet', async () => {
  const c = await b.newContext(MOBIL), s = await apne(c, 'kurser'); await s.evaluate(() => { for (const [i, n] of ['Kjøkken ute', 'Gildestue', 'Bad to', 'Rom A', ''].entries()) window.SV.write('rom', 'tom' + i, { navn: n, etasje: '1. etasje' }); window.SV.go('kurser/runde/k3'); }); await s.click('text=Jeg er klar'); await s.waitForSelector('.runde-tomme');
  const forst = await s.locator('.runde-tomme summary').innerText(), n = Number(forst.match(/^(\d+) rom uten punkter/)[1]); assert.ok(n >= 5); assert.ok(!(await s.locator('#rr_tom0').isVisible())); await s.click('.runde-tomme summary'); await s.click('#rr_tom0');
  const y = (await s.locator('#rr_tom0').boundingBox()).y; await s.locator('.kart-rom:has(#rr_tom0) .btn:text-is("Kjøleskap")').click(); await s.waitForSelector('.kart-rom:has(#rr_tom0) .pt-toggle[data-v=dod] >> text=Kjøleskap'); assert.ok(Math.abs((await s.locator('#rr_tom0').boundingBox()).y - y) < 60, 'rommet blir liggende'); assert.match(await s.locator('.runde-tomme summary').innerText(), new RegExp(`^${n - 1} rom uten punkter 1 død`));
  await s.click('#rn_tom0'); const k = s.locator('.kart-rom:has(#rr_tom0) .runde-ny .btn'); assert.equal(await k.first().innerText(), 'Apparat'); assert.equal(await k.filter({ hasText: /^Kjøleskap$/ }).count(), 0); await k.first().click(); await s.click('#rn_tom0'); await k.first().click(); await s.waitForSelector('.pt-toggle >> text=Apparat 2');
  assert.deepEqual(await s.evaluate(() => Object.values(window.SV.S.punkter).filter((p) => p.romId === 'tom0').map((p) => [p.navn, p.type])), [['Kjøleskap', 'Apparat'], ['Apparat', 'Apparat'], ['Apparat 2', 'Apparat']]); assert.equal(await s.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); await c.close();
});

/* Oppdiktet, men med samme setningsform som en sak i et hus der ingen punkter har fått plass på tegningen */
const LANG = 'La kursen stå avslått til ledningen er byttet eller reparert.\n1. Grav opp ved porten.\n2. Mål på nytt.\n3. Bytt skjøten.\n4. Skriv ned resultatet i loggen.';
const hage = async (c, sak = {}) => { const s = await apne(c, 'kurser'); await s.evaluate(([L, x]) => { const S = window.SV.S, w = window.SV.write; for (const id of Object.keys(S.punkter)) { const p = { ...S.punkter[id] }; delete p.pos; w('punkter', id, p); }
  w('kurser', 'hl', { skapId: 'hoved', nr: '13', navn: 'Hagelamper', status: 'bekreftet', ampere: 10 }); w('punkter', 'hp', { navn: 'Hagelamper', type: 'Lys', romId: 'terrasse', kursId: 'hl', bekreftet: true }); w('punkter', 'hq', { navn: 'Hage', type: 'Lys', romId: 'terrasse', kursId: 'k3' }); w('saker', 'hs', { tittel: 'Jordfeil på kursen til hagelampene', system: 'El', alvor: 'høy', status: 'åpen', romId: '', nesteSteg: L, ...x }); window.SV.render(); }, [LANG, sak]); return s; };
test('«kursen til hagelampene» skal stå avslått: rødt merke ved siden av «Testet», «La kurs 13 stå av», aldri «slå på», og «gjelder ikke» kan angres', async () => {
  const c = await b.newContext(MOBIL), s = await hage(c); await s.waitForSelector('.kursrad:has-text("Hagelamper") .chip.crit:text-is("Skal stå av")'); await s.evaluate(() => { location.hash = 'kurser/runde'; }); await s.waitForSelector('.runde-saker >> text=Kurs 13 skal stå av'); await s.click('text=Jeg er klar');
  await s.waitForSelector('#runde_hl .chip:text-is("Skal stå av")'); await s.waitForSelector('#runde_hl .chip:text-is("Testet")'); assert.equal(await s.locator('.chip:text-is("Skal stå av")').count(), 1, 'bare den som er nevnt'); await s.waitForSelector('#runde_k3 .chip:text-is("Mulig sak")'); assert.equal(await s.locator('.btn:has-text("Test kurs 13")').count(), 0); assert.ok((await s.locator('.runde-saker').boundingBox()).height < 260, 'saksboksen er lav');
  await s.click('#runde_hl'); await s.waitForSelector('h1:text-is("La kurs 13 stå av")'); const p = s.locator('.runde-steg p').first(); assert.ok((await p.boundingBox()).height < 50); await s.click('.runde-steg >> text=Vis alt'); assert.ok((await p.boundingBox()).height > 90);
  assert.ok(!(await s.locator('#view').innerText()).includes('Gå rundt')); await s.waitForSelector('.eyebrow >> text=/1 skal stå av/i'); await s.click('.kart-bunn >> text=Den står av'); await s.waitForSelector('h1:text-is("Sikringsrunden")'); assert.match(await s.locator('.sheet:has(#runde_hl) .meta').first().innerText(), /^\d+ av \d+ testet, 1 skal stå av/); await s.click('#runde_hl'); await s.click('text=Test den likevel'); await trykk(s, 'hp'); await s.click('text=Ferdig med kurs 13'); await s.click('text=Lagre kurs 13'); await s.waitForSelector('.runde-paa h2:text-is("La kurs 13 stå av")'); assert.ok(!/slå på|den er på/i.test(await s.locator('#view').innerText()));
  await s.click('.runde-paa >> text=Saken gjelder ikke denne kursen'); await s.waitForSelector('h2:text-is("Slå på kurs 13 igjen")'); assert.equal(await s.locator('#runde_hl .chip.crit').count(), 0); await s.click('#runde_hl'); await s.click('text=Ta den med igjen'); await s.waitForSelector('h1:text-is("La kurs 13 stå av")'); await c.close();
});
test('skal stå av gjelder også når kursen bare er mulig, men «går av og til» er ikke det samme', async () => {
  const c = await b.newContext(MOBIL), s = await hage(c, { tittel: 'Jordfeil ute', romId: 'terrasse', nesteSteg: 'Ikke slå den på før det er tørt.' }); await s.evaluate(() => { location.hash = 'kurser/runde/hl'; }); await s.click('text=Jeg er klar'); await s.waitForSelector('h1:text-is("La kurs 13 stå av")');
  const g = await s.evaluate(async () => { const m = await import('./js/kurssak.js'), av = (t) => m.skalAv({ nesteSteg: t }), k = { ...window.SV.S.kurser.hl, id: 'hl' }, til = (t) => m.gjelder({ status: 'åpen', system: 'El', tittel: t }, k); return [['La kursen stå avslått', 'Skal stå av til mandag', 'Kursen må ikke slås på', 'Hold den av', 'ikke skru på sikringen igjen', 'Ikke slå på kursen', 'Må holdes av', 'Kursen er avslått og skal være av'].map(av), ['Sikringen går av og til', 'Den slår ut av seg selv', 'Lyset står på', 'La lyset stå på', 'Slå på og mål'].map(av), ['Jordfeil på hagelampa', 'Kurs til hagelampene', 'Hagelampe blinker', 'Taklampene blinker', 'Hagen er mørk'].map(til)]; });
  assert.deepEqual(g, [Array(8).fill(true), Array(5).fill(false), ['sikker', 'sikker', 'sikker', '', '']]); await c.close();
});

test('skal stå av følger med i kartet og på arket til elektrikeren, og et punkt på en annen kurs er ikke dempet når det åpnes', async () => {
  const c = await b.newContext(MOBIL), s = await hage(c); await s.evaluate(() => window.SV.visITegning('kurser', 'hl')); await s.waitForSelector('.plan-ark .chip:text-is("Skal stå av"), .chip.crit:text-is("Skal stå av")'); await s.evaluate(() => window.SV.visITegning('punkter', 'hp')); await s.waitForSelector('.ting-kort >> text=Kursen skal stå av'); assert.equal(await s.evaluate(() => window.SV.ui.plan.kurs), 'hl');
  await s.evaluate(() => window.SV.visITegning('punkter', 'p20')); await s.waitForSelector('.ting-kort >> text=Taklys'); await s.waitForFunction(() => !window.SV.ui.plan.kurs); assert.equal(await s.locator('.p-punkt.av').count(), 0);
  await s.evaluate(() => { location.hash = 'handverker/sak/hs'; }); await s.waitForSelector('text=Kurs 13 Hagelamper (skal stå av, se saken)'); assert.match(await s.locator('#view').innerText(), /Terrasse/); assert.equal(await s.evaluate(() => document.documentElement.scrollWidth - innerWidth), 0); await c.close();
});
