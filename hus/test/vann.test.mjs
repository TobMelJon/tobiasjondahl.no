/* Vann og avløp: alder og neste kontroll. Alt er oppdiktet. Kjøres med: node --test hus/test/vann.test.mjs */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { tjener, chromium, MOBIL, vokt } from './hjelp.mjs';

let t, b; const feil = [];
before(async () => { t = await tjener(); b = await chromium.launch(); });
after(async () => { await b.close(); t.stopp(); assert.deepEqual(feil, []); });
async function side() { const c = await b.newContext(MOBIL), s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '?demo#vann'); await s.waitForSelector('.va-kran'); return { c, s, rad: (n) => s.locator('.va-rad', { hasText: n }), S: (f) => s.evaluate(f) }; }

test('berederen: årstall først, så en kontroll som havner i Vedlikehold og på kortet i Plan', async () => {
  const { c, s, rad, S } = await side(); const r = rad('Bereder 200 l'); await r.locator('text=Skriv årstall').click(); await s.fill('#va_aar', '2999'); await s.click('#dlg button[type=submit]'); await s.waitForSelector('text=Skriv et årstall fra 1850'); const aar = new Date().getFullYear() - 12; await s.fill('#va_aar', String(aar)); await s.click('#dlg button[type=submit]'); assert.match(await r.innerText(), new RegExp(`montert ${aar}, omtrent 12 år`)); assert.equal((await S(() => window.SV.S.punkter.p13)).montert, aar);
  await S(() => { for (const [k, v] of Object.entries(window.SV.S.vedlikehold)) if (/bereder/i.test(v.tittel + v.notat)) window.SV.remove('vedlikehold', k); }); await r.locator('text=Legg til kontroll').click(); assert.equal(await s.inputValue('#f_tittel'), 'Kontrollere bereder 200 l'); await s.click('#dlg .btn.primary'); await r.locator('.btn:text-is("Utført")').waitFor(); assert.equal(await S(() => Object.values(window.SV.S.vedlikehold).filter((v) => v.punktId === 'p13').length), 1);
  await r.locator('.oppg-navn').click(); await s.waitForSelector('.ting-kort >> text=omtrent 12 år'); assert.ok(await s.locator('.ting-kort >> text=Kontrollere bereder').count()); await s.locator('.ting-kort >> text=Rediger').click(); assert.equal(await s.inputValue('#f_montert'), String(aar)); await s.click('#dlg .btn.primary'); assert.equal((await S(() => window.SV.S.punkter.p13)).montert, aar); await c.close();
});
test('en jobb som finnes fra før, kobles i stedet for å bli laget en gang til, og kan angres', async () => {
  const { c, s, rad, S } = await side(); await S(() => { for (const k of Object.keys(window.SV.S.vedlikehold)) window.SV.remove('vedlikehold', k); window.SV.write('vedlikehold', 'jx', { tittel: 'Rense slukene', kategori: 'Vann og avløp', antall: 3, enhet: 'måneder', romId: '', historikk: [] }); window.SV.render(); });
  await rad('Vaskerom').filter({ hasText: 'Sluk' }).locator('text=Legg til kontroll').click(); await s.click('text=Bruk «Rense slukene»'); await rad('Vaskerom').filter({ hasText: 'Rense slukene' }).locator('.btn:text-is("Utført")').waitFor(); assert.equal(await S(() => Object.keys(window.SV.S.vedlikehold).length), 1); assert.ok((await S(() => window.SV.S.vedlikehold.jx)).punktId); await s.click('#toast >> text=Angre'); await s.waitForFunction(() => !window.SV.S.vedlikehold.jx.punktId); await c.close();
});
test('et hus uten noe om vann: hver del sier hvorfor, og «Legg inn» fyller ut navn og type', async () => {
  const { c, s, S } = await side(); await S(() => { for (const k of Object.keys(window.SV.S.punkter)) window.SV.remove('punkter', k); window.SV.write('meta', 'nod', {}); window.SV.render(); }); await s.waitForSelector('text=Skriv hvor hovedkranen er'); assert.equal(await s.locator('.va-tom').count(), 3); await s.locator('.va-tom', { hasText: 'slukene' }).locator('.btn').click(); assert.deepEqual([await s.inputValue('#f_navn'), await s.inputValue('#f_type')], ['Sluk', 'Avløp']); await s.click('#dlg .btn.primary'); await s.waitForSelector('.va-rad'); assert.equal(await S(() => 'montert' in JSON.parse(JSON.stringify(Object.values(window.SV.S.punkter)[0]))), false);
  await S(() => { window.SV.ui.readOnly = true; window.SV.render(); }); assert.equal(await s.locator('#view .btn').count(), 0); await c.close();
});
