/* Flere ting på samme sted: ett merke med antall, liste etter høyde, over og under. Oppdiktet hus. */
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { tjener, chromium, MOBIL, PC } from './hjelp.mjs';
let t, b; before(async () => { t = await tjener(); b = await chromium.launch(); }); after(async () => { await b.close(); await t.stopp?.(); });
const POS = { stikk: [0.75, 0.8], ovn: [0.75, 0.805], mikro: [0.752, 0.8] };
async function apne(m, hash = 'plan') {
  const s = await (await b.newContext({ ...m, reducedMotion: 'reduce' })).newPage(); s.feil = []; s.on('pageerror', (e) => s.feil.push(e.message)); s.on('console', (x) => { if (x.type() === 'error') s.feil.push(x.text()); });
  await s.goto(t.url + '?demo&tegne=paa#plan'); await s.waitForSelector('.p-gruppe');
  await s.evaluate((P) => { const ny = (id, navn, type, z) => SV.write('punkter', id, { navn, type, romId: 'kjokken', kursId: '', bekreftet: false, watt: null, notat: '', pos: { x: P[id][0], y: P[id][1], ...(z == null ? {} : { z }) } });
    ny('stikk', 'Stikk bak ovnen', 'Stikkontakt'); ny('ovn', 'Stekeovn', 'Apparat', 0.9); ny('mikro', 'Mikro', 'Apparat', 1.4); Object.assign(SV.ui.plan, { etasje: '1. etasje', ark: 'liten' }); SV.render(); }, POS);
  if (hash !== 'plan') { await s.evaluate((x) => { location.hash = x; }, hash); await s.waitForSelector('.kl-panel'); }
  await s.waitForTimeout(150); return s;
}
const alt = (s) => s.evaluate(() => JSON.stringify([SV.S.punkter, SV.S.nett]));
const punkt = (s, id) => s.evaluate((id) => SV.S.punkter[id], id);
const rekke = (s) => s.evaluate(() => [...document.querySelectorAll('.samlet li b:not([role])')].map((x) => x.textContent));
const trykk = async (s, m, sel) => { const q = await s.locator(sel).first().boundingBox(), x = q.x + q.width / 2, y = q.y + q.height / 2; if (m === MOBIL) await s.touchscreen.tap(x, y); else await s.mouse.click(x, y); await s.waitForTimeout(80); };
const bredt = (s) => s.evaluate(() => document.documentElement.scrollWidth - innerWidth);

for (const [navn, m] of [['PC', PC], ['390 bredt', MOBIL]]) {
  test(`${navn}: Plan samler tre ting i ett merke, og listen står øverst først`, async () => {
    const s = await apne(m), foer = await alt(s); assert.equal(await s.locator('.p-bunt').count(), 1); assert.equal(await s.textContent('.p-bunt text'), '3'); assert.equal(await s.locator('[data-ting][data-id=ovn]').count(), 0);
    await trykk(s, m, '.p-bunt circle:not(.p-puls)'); assert.deepEqual(await rekke(s), ['Mikro', 'Stekeovn', 'Stikk bak ovnen']); assert.equal(await alt(s), foer, 'å åpne listen endrer ingenting'); assert.equal(await bredt(s), 0);
    /* høyden endres fra listen, og rekkefølgen står stille til man er ferdig */
    await s.click('#samlet_h_stikk'); for (let i = 0; i < 8; i++) await s.click('#samlet_opp'); assert.equal((await punkt(s, 'stikk')).pos.z, 1.1); assert.deepEqual(await rekke(s), ['Mikro', 'Stekeovn', 'Stikk bak ovnen']);
    await s.click('#samlet_h_stikk'); assert.deepEqual(await rekke(s), ['Mikro', 'Stikk bak ovnen', 'Stekeovn']);
    assert.deepEqual([(await punkt(s, 'stikk')).pos.x, (await punkt(s, 'stikk')).pos.y], POS.stikk);
    await s.evaluate(() => SV.steg.bak()); assert.equal(await alt(s), foer, 'ett angre tar hele høydeendringen');
    await s.click('#samlet_ovn'); assert.equal(await s.evaluate(() => SV.ui.plan.ting.id), 'ovn'); assert.match(await s.textContent('.ting-kort'), /Stekeovn/); assert.equal(await bredt(s), 0); assert.deepEqual(s.feil, []);
  });
  test(`${navn}: Kartlegg samler, og noe nytt settes ut på samme sted med Over og Under`, async () => {
    const s = await apne(m, 'kartlegg/kjokken'); assert.equal(await s.locator('.kl-merke.bunt').count(), 1); await trykk(s, m, '.kl-merke.bunt circle'); assert.deepEqual(await rekke(s), ['Mikro', 'Stekeovn', 'Stikk bak ovnen']); assert.equal(await bredt(s), 0);
    const andre = await s.evaluate(() => JSON.stringify(['ovn', 'mikro', 'stikk'].map((i) => SV.S.punkter[i])));
    await s.click('text=Sett noe her også'); await s.click('.kl-type:has-text("Bryter")'); const id = await s.evaluate(() => Object.entries(SV.S.punkter).find(([, p]) => p.type === 'Bryter' && Math.abs(p.pos?.x - 0.752) < 0.01)[0]);
    assert.equal((await punkt(s, id)).pos.z, undefined);
    await s.click('#ved_over_mikro'); assert.equal((await punkt(s, id)).pos.z, 1.8); assert.equal(await s.getAttribute('#ved_over_mikro', 'aria-pressed'), 'true');
    await s.click('#ved_under_mikro'); assert.equal((await punkt(s, id)).pos.z, 1.15); assert.equal(await s.getAttribute('#ved_over_ovn', 'aria-pressed'), 'true');
    await s.click('#ved_under_ovn'); assert.equal((await punkt(s, id)).pos.z, 0.6); assert.equal(await s.evaluate(() => JSON.stringify(['ovn', 'mikro', 'stikk'].map((i) => SV.S.punkter[i]))), andre, 'det som sto der, er urørt');
    assert.equal(await s.textContent('.kl-merke.bunt text'), '4'); assert.equal(await bredt(s), 0); assert.deepEqual(s.feil, []);
  });
  test(`${navn}: rett i kartet spør også om over og under`, async () => {
    const s = await apne(m); await s.evaluate(() => { SV.valg.sett?.('punkt', 'kart'); Object.assign(SV.ui.plan, { valgt: 'kjokken', settPkt: { romId: 'kjokken', sted: { x: 0.75, y: 0.8 }, sist: '', kurs: '' }, ark: 'halv' }); SV.render(); });
    await s.click('.kl-type:has-text("Bryter")'); await s.click('#ved_under_ovn'); assert.ok(Object.values(await s.evaluate(() => SV.S.punkter)).some((p) => p.type === 'Bryter' && p.pos?.z === 0.6)); assert.deepEqual(s.feil, []);
  });
}

test('tastatur: merket åpnes med Enter, listen får fokus, og alt nås med Tab', async () => {
  const s = await apne(PC); await s.focus('.p-bunt'); await s.keyboard.press('Enter'); await s.waitForFunction(() => document.activeElement.id === 'samlet_tittel');
  const sett = []; for (let i = 0; i < 8; i++) { await s.keyboard.press('Tab'); sett.push(await s.evaluate(() => document.activeElement.id || document.activeElement.textContent)); } assert.ok(sett.includes('samlet_mikro') && sett.includes('samlet_h_mikro') && sett.includes('Flytt') && sett.includes('samlet_ovn'), sett.join());
  await s.focus('#samlet_h_mikro'); await s.keyboard.press('Enter'); await s.focus('#samlet_opp'); await s.keyboard.press('Enter'); await s.keyboard.press('Enter'); assert.equal((await punkt(s, 'mikro')).pos.z, 1.6);
  await s.click('.samlet li:has-text("Mikro") >> text=Flytt'); await s.waitForSelector('.kl-panel'); assert.match(await s.textContent('.kl-innhold'), /Trykk der Mikro er/);
});

test('Rediger plan: den valgte fra listen kan dras ut av bunten, og de andre står', async () => {
  const s = await apne(PC); await s.evaluate(() => { SV.ui.plan.rediger = true; SV.render(); }); await trykk(s, PC, '.p-bunt circle:not(.p-puls)'); await s.click('.samlet li:has-text("Mikro") >> text=Flytt');
  const q = await s.locator('[data-ting][data-id=mikro] circle:not(.p-puls)').boundingBox(), x = q.x + q.width / 2, y = q.y + q.height / 2; await s.mouse.move(x, y); await s.mouse.down(); await s.mouse.move(x - 40, y + 20, { steps: 5 }); await s.mouse.move(x - 90, y + 30, { steps: 5 }); await s.mouse.up();
  const p = await punkt(s, 'mikro'); assert.ok(p.pos.x < 0.6, JSON.stringify(p.pos)); assert.equal(p.pos.z, 1.4); assert.deepEqual([(await punkt(s, 'ovn')).pos.x, (await punkt(s, 'stikk')).pos.x], [0.75, 0.75]); assert.equal(await s.textContent('.p-bunt text'), '2'); assert.deepEqual(s.feil, []);
});

test('telefon: er typen valgt først, åpnes arket når det alt står noe der, og lukkes igjen ellers', async () => {
  const s = await apne(MOBIL); await s.evaluate(() => { SV.settNytt('Stikkontakt', 'kjokken'); SV.ui.plan.settPkt.sted = { x: 0.75, y: 0.8 }; SV.settFast(); SV.render(); });
  await s.waitForTimeout(400); const q = await s.locator('#ved_over_mikro').boundingBox(); assert.ok(q.y + q.height < 760, JSON.stringify(q)); await s.click('#ved_over_mikro');
  await s.evaluate(() => { SV.ui.plan.settPkt.sted = { x: 0.2, y: 0.9 }; SV.settFast(); SV.render(); }); assert.equal(await s.evaluate(() => SV.ui.plan.ark), 'liten'); assert.equal(await s.locator('.samlet-ved').count(), 0); assert.deepEqual(s.feil, []);
});

test('bak: stikket bak ovnen, i tekst og rekkefølge, og feltet ses bort fra når ovnen er borte', async () => {
  const s = await apne(PC), pos = (await punkt(s, 'stikk')).pos; await trykk(s, PC, '.p-bunt circle:not(.p-puls)'); await s.click('#samlet_stikk'); await s.click('#ved_bak_mikro'); assert.equal((await punkt(s, 'stikk')).bak, 'mikro'); assert.deepEqual((await punkt(s, 'stikk')).pos, pos, 'høyden er urørt');
  assert.equal(await s.getAttribute('#ved_under_mikro', 'aria-pressed'), 'false'); await s.evaluate(() => { SV.ui.plan.ting = null; SV.render(); }); await trykk(s, PC, '.p-bunt circle:not(.p-puls)'); assert.deepEqual(await rekke(s), ['Mikro', 'Stikk bak ovnen', 'Stekeovn']); assert.match(await s.textContent('[data-samlet=stikk]'), /bak Mikro/);
  await s.click('#samlet_mikro'); assert.ok(await s.isDisabled('#ved_bak_stikk'), 'to ting kan ikke stå bak hverandre');
  /* tilbake til under: høyden stemmer alt, så bare feltet fjernes */
  await s.evaluate(() => { SV.ui.plan.ting = { c: 'punkter', id: 'stikk' }; SV.render(); }); await s.click('#ved_under_mikro'); assert.equal('bak' in (await punkt(s, 'stikk')), false); assert.deepEqual((await punkt(s, 'stikk')).pos, pos);
  /* over: feltet og høyden i ett angre */
  await s.click('#ved_bak_mikro'); await s.click('#ved_over_mikro'); const p = await punkt(s, 'stikk'); assert.equal(p.pos.z, 1.8); assert.equal('bak' in p, false); await s.evaluate(() => SV.steg.bak()); assert.deepEqual([(await punkt(s, 'stikk')).bak, (await punkt(s, 'stikk')).pos], ['mikro', pos]);
  await s.evaluate(() => { SV.remove('punkter', 'mikro'); SV.ui.plan.ting = null; SV.render(); }); await trykk(s, PC, '.p-bunt circle:not(.p-puls)'); assert.deepEqual(await rekke(s), ['Stekeovn', 'Stikk bak ovnen']); assert.doesNotMatch(await s.textContent('[data-samlet=stikk]'), /bak Mikro|slettet/); assert.deepEqual(s.feil, []);
});
