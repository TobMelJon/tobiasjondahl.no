/* Det som er valgt bort (SV.AV): borte overalt, gamle adresser går til Hjem, og alt kommer tilbake med tom liste.
   Alt er oppdiktet. Kjøres med: node --test hus/test/skjult.test.mjs */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { tjener, chromium, MOBIL, PC, vokt } from './hjelp.mjs';

let t, b; const feil = [];
before(async () => { t = await tjener(); b = await chromium.launch(); });
after(async () => { await b.close(); t.stopp(); assert.deepEqual(feil, []); });
const SIDER = ['oversikt', 'plan', 'plan+rom', 'plan+sok', 'plan+punkt', '3d', 'rom', 'kurser', 'kurser/runde', 'nett', 'smart', 'smart/drom', 'saker', 'saker+en', 'vedlikehold', 'dokumenter', 'kartlegg', 'sol', 'vann', 'bilder', 'maling', 'ai', 'innstillinger', 'mer'];
/* Skriften på knapper og lenker. «God natt» og «Et døgn» i 3D-delen er med, men ikke ideene til Homey under Drømmen, som er vanlig tekst. */
const ORD = /prosjekt|husbok|\blapp(er)?\b|kursfortegnelse|god natt|et døgn|^kveld$|^skriv ut$|skriv ut plan|hvor er |ligger$|legg inn en ting/i;
const aapne = async (valg, alt = '') => { const c = await b.newContext(valg), s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil); await s.goto(t.url + '?demo' + alt + '#oversikt'); await s.waitForSelector('.hurtig');
  /* et hus der alt det skjulte har noe å vise */
  await s.evaluate(() => { const { S, write, render } = window.SV; write('meta', 'prosjekt-x', { navn: 'Nytt bad', status: 'pågår', romIder: ['stue'], liste: [] }); write('dokumenter', 'bak', { tittel: 'Vegg med rør', type: 'Bilde', romId: 'stue', prosjektId: 'prosjekt-x', fase: 'åpen', flate: 'Gulv', notat: '20 cm fra hjørnet' }); void S; render(); }); return s; };
async function finn(s) {
  const funn = [];
  for (const x of SIDER) {
    const [v, mer] = x.split('+'); if (x === 'mer') await s.evaluate(() => { location.hash = 'oversikt'; }); else await s.evaluate((h) => { location.hash = h; }, v);
    await s.waitForTimeout(v === '3d' ? 900 : 180);
    if (x === 'mer') await s.evaluate(() => document.getElementById('mer').click());
    if (mer === 'rom') await s.evaluate(() => window.SV.apneRom('stue'));
    if (mer === 'punkt') await s.evaluate(() => window.SV.visITegning('punkter', window.SV.liste('punkter').find((p) => p.type === 'Annet').id));
    if (mer === 'sok') { await s.focus('#plan_sok'); }
    if (mer === 'en') await s.evaluate(() => window.SV.apneSak(window.SV.liste('saker')[0].id));
    if (mer) await s.waitForTimeout(250);
    funn.push(...await s.evaluate(([x, re]) => [...document.querySelectorAll('a[href], button, select option, input[placeholder]')].filter((e) => e.checkVisibility() || e.tagName === 'OPTION').map((e) => [e.tagName === 'A' && e.getAttribute('href').includes('#') && window.SV.skjult(e.getAttribute('href')) ? e.getAttribute('href') : '', (e.placeholder || e.getAttribute('aria-label') || e.textContent || '').trim()]).filter(([href, tekst]) => href || new RegExp(re, 'i').test(tekst)).map((q) => x + ': ' + q.filter(Boolean).join(' ')), [x, ORD.source]));
    if (mer === 'sok') { await s.fill('#plan_sok', 'zebra'); await s.waitForTimeout(80); funn.push(...await s.evaluate(() => [...document.querySelectorAll('#plan_treff .btn')].map((e) => e.textContent).filter((q) => /ligger/.test(q)))); await s.fill('#plan_sok', ''); }
  }
  return funn;
}
for (const [navn, valg] of [['telefon', MOBIL], ['PC', PC]]) test('ingen synlig knapp eller lenke fører til noe skjult, på ' + navn, async () => {
  /* 3D-delen skjuler sine egne to når den leser listen */
  const klar3d = /SV\.(AV|paa)\b/.test(await readFile(new URL('../js/tre-d.js', import.meta.url), 'utf8')), s = await aapne(valg), l = (await finn(s)).filter((x) => klar3d || !/^3d: (God natt|Et døgn)$/.test(x));
  assert.deepEqual(l, []); await s.context().close();
});
test('letingen virker: med tom liste finnes de alle sammen', async () => {
  const s = await aapne(PC, '&vis=alt'), l = (await finn(s)).join('\n');
  for (const x of ['Prosjekter', 'Husboka', 'Skriv ut plan', 'Lapper og merking', 'mer: Kveld', 'smart: Kveld', 'Hvor er', 'Legg inn en ting', 'plan: Skriv ut']) assert.ok(l.includes(x), x + ' ble ikke funnet');
  await s.context().close();
});
test('gamle adresser går til Hjem, og lappen på veggen åpner fortsatt rommet', async () => {
  const c = await b.newContext(MOBIL), s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil);
  for (const x of ['husboka', 'prosjekt', 'prosjekt/x', 'utskrift', 'lapper', 'lapper/smaa', 'lapper/skap', 'smart/kveld']) {
    await s.goto('about:blank'); await s.goto(t.url + '?demo#' + x); await s.waitForSelector('.hurtig'); assert.equal(await s.evaluate(() => location.hash), '#oversikt', x);
    await s.evaluate(() => { location.hash = 'saker'; }); await s.waitForFunction(() => window.SV.ui.view === 'saker'); await s.evaluate((v) => { location.hash = v; }, x); await s.waitForSelector('.hurtig'); assert.equal(await s.evaluate(() => location.hash), '#oversikt', x + ' inne i appen');
  }
  assert.ok(!(await s.evaluate(() => document.documentElement.classList.contains('kveld'))));
  await s.goto('about:blank'); await s.goto(t.url + '?demo#lapp/rom/stue'); await s.waitForFunction(() => window.SV && window.SV.ui.view === 'plan' && window.SV.ui.plan.valgt === 'stue'); await c.close();
});
test('nye standarder én gang: det som var valgt før, er nullstilt, og et nytt valg huskes', async () => {
  const c = await b.newContext(MOBIL), s = await c.newPage(); s.setDefaultTimeout(6000); vokt(s, feil);
  await s.goto(t.url + 'manifest.webmanifest'); await s.evaluate(() => { localStorage.setItem('hus.valg.farge', 'skog'); localStorage.setItem('hus.valg.punkt', 'liste'); localStorage.setItem('hus.valg.kart', 'natt'); localStorage.setItem('hus-kart', JSON.stringify({ lag: { el: true, sol: false, mobler: true }, mobler: true, snu: null })); });
  const les = () => s.evaluate(() => [...['kart', 'farge', 'punkt'].map(window.SV.valg.les), window.SV.ui.plan.lag.mobler]);
  await s.goto(t.url + '?demo#plan'); await s.waitForSelector('.p-gruppe'); assert.deepEqual(await les(), ['arkitekt', 'leire', 'kart', false]);
  await s.evaluate(() => window.SV.valg.velg('farge', 'blaa')); await s.reload(); await s.waitForSelector('.p-gruppe'); assert.deepEqual(await les(), ['arkitekt', 'blaa', 'kart', false]); await c.close();
});
