/* Testen av ping og nedlasting i målerunden, og signal i prosent. Alt går mot en lokal tjener. Kjøres med: node --test hus/test/nettest.test.mjs */
import { test, before, after, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { tjener, chromium, MOBIL, PC, vokt } from './hjelp.mjs';

let t, b, sett; const feil = [];
before(async () => { t = await tjener(); b = await chromium.launch(); });
beforeEach(() => { sett = { ping: 0, last: 0, adr: new Set(), sendt: 0, aapne: 0 }; t.styr.svar = null; });
after(async () => { await b.close(); t.stopp(); assert.deepEqual(feil, []); });
const BIT = Buffer.alloc(16384, 7);
/* mbps: farten over alle strømmene til sammen. ping: millisekunder for hvert svar */
const linje = ({ mbps = 40, ping = () => 5, start = 0 } = {}) => { const naa = Date.now(); let gitt = 0;
  t.styr.svar = (sti, req, res) => {
    if (sti === '/hus/nettest/ping.txt') { sett.adr.add(req.url); setTimeout(() => { res.writeHead(200, { 'cache-control': 'max-age=600' }); res.end('ok'); }, ping(sett.ping++)); return true; }
    if (sti !== '/hus/nettest/last.bin') return false;
    sett.last++; sett.adr.add(req.url); sett.aapne++; res.writeHead(200, { 'cache-control': 'max-age=600' }); const fra = Date.now(); let min = 0; const ur = setInterval(() => { if (Date.now() - fra < start) return; const mal = mbps * 125 * (Date.now() - fra - start) / 4; while (min < mal && min < 4194304) { res.write(BIT); min += BIT.length; sett.sendt += BIT.length; } if (min >= 4194304) { clearInterval(ur); res.end(); } }, 10); res.on('close', () => { clearInterval(ur); sett.aapne--; }); return true; }; };
const side = async (valg = MOBIL) => { const c = await b.newContext(valg), s = await c.newPage(); s.setDefaultTimeout(9000); vokt(s, feil); await s.goto(t.url + '?demo#nett/runde'); await s.waitForSelector('#malerunde'); await s.evaluate(() => { SV.ui.malerunde.etasje = '1. etasje'; SV.render(); }); await her(s, 'stue'); return s; };
const her = async (s, rom) => { await s.focus('#nk_' + rom); await s.keyboard.press('Enter'); await s.waitForSelector('#mr_dbm'); };
const ferdig = (s) => s.waitForFunction(() => /^Test/.test(document.querySelector('#mr_test').textContent) && document.querySelector('#mr_status').textContent);
const verdier = (s) => s.evaluate(() => ['ping', 'ned'].map((k) => document.querySelector('#mr_' + k).value));
const bredde = (s) => s.evaluate(() => document.documentElement.scrollWidth - innerWidth);

test('testen fyller ut ping og ned, uten oppstarten, og lagrer hva pingen er målt mot', async () => {
  linje({ mbps: 40, ping: (i) => (i ? 20 : 400), start: 300 }); const s = await side(); await s.fill('#mr_dbm', '58'); await s.click('#mr_test'); assert.match(await s.innerText('#mr_test'), /Avbryt/); await s.waitForFunction(() => /nedlasting … \d/.test(document.querySelector('#mr_status').textContent)); assert.equal(await bredde(s), 0);
  await s.focus('#mr_dbm'); await s.keyboard.press('Enter'); assert.match(await s.innerText('#mr_feil'), /Vent til testen/);
  await ferdig(s); const [ping, ned] = (await verdier(s)).map((x) => Number(x.replace(',', '.'))); assert.ok(ping >= 20 && ping < 200, 'ping ' + ping); assert.ok(ned > 32 && ned < 48, 'ned ' + ned); assert.equal(await s.inputValue('#mr_dbm'), '58', 'det som var skrevet, står'); assert.equal(await bredde(s), 0);
  assert.equal(sett.ping, 10, 'alle ping går over nettet, enda svaret kan lagres i ti minutter'); assert.deepEqual([...sett.adr].map((a) => a.split('/').pop()).sort(), ['last.bin?0', 'last.bin?1', 'last.bin?2', 'last.bin?3', 'ping.txt'], 'faste adresser'); await s.waitForTimeout(100); assert.equal(sett.aapne, 0, 'strømmene lukkes'); const mb = await s.evaluate(async () => { const n = await SV.nettest.ned(new AbortController().signal); return n.mengde; }); assert.ok(sett.sendt >= mb, 'alt kommer fra tjeneren');
  await s.click('#mr_lagre'); const m = await s.evaluate(() => Object.values(SV.S.nettmal).find((x) => x.pingTil)); assert.deepEqual([m.dbm, m.pingTil, m.ping, m.ned, m.opp], [-58, 'nettsiden', ping, ned, null]); /* på en travel maskin kan pingen svinge på ordentlig */ assert.match(m.notat, /^$|^Pingen svingte/); await s.context().close();
});
test('raskt nett stopper på mengden, ikke på tiden', async () => {
  linje({ mbps: 2000 }); const s = await side(PC); await s.evaluate(() => { SV.nettest.grenser.tak = 12e6; }); const r = await s.evaluate(async () => { const fra = performance.now(), n = await SV.nettest.ned(new AbortController().signal); return { ...n, tid: performance.now() - fra }; });
  assert.ok(r.mengde >= 12e6 && r.mengde < 14e6, 'mengde ' + r.mengde); assert.ok(r.tid < 3000, 'tid ' + r.tid); assert.ok(r.mbps > 100, 'fart ' + r.mbps); assert.ok(await s.evaluate(() => SV.nettest.grenser.tid <= 5000));
  /* over 1000 Mbps skal også kunne lagres */
  await s.evaluate(() => { SV.nettest.ned = async () => ({ mbps: 2952, mengde: 1 }); }); await s.click('#mr_test'); await ferdig(s); assert.equal((await verdier(s))[1], '2952'); await s.click('#mr_lagre'); assert.equal(await s.evaluate(() => Object.values(SV.S.nettmal).some((x) => x.ned === 2952)), true); await s.context().close();
});
test('tregt nett: stopper på tiden og gir et lavt tall', async () => { linje({ mbps: 2 }); const s = await side(); await s.evaluate(() => { SV.nettest.grenser.tid = 2500; }); await s.click('#mr_test'); await ferdig(s); const n = Number((await verdier(s))[1].replace(',', '.')); assert.ok(n > 1.2 && n < 2.8, 'ned ' + n); await s.context().close(); });
test('avbryt midt i: ingen tall, ingen strømmer igjen, og man kan prøve på nytt', async () => {
  linje({ mbps: 20 }); const s = await side(); await s.evaluate(() => { delete AbortSignal.any; SV.nettest.grenser.tid = 1500; }); await s.click('#mr_test'); await s.waitForFunction(() => /nedlasting/.test(document.querySelector('#mr_status').textContent)); await s.waitForTimeout(300); await s.click('#mr_test'); assert.match(await s.innerText('#mr_status'), /avbrutt/); assert.deepEqual(await verdier(s), ['', '']); await s.waitForTimeout(200); assert.equal(sett.aapne, 0); const foer = sett.last; await s.waitForTimeout(300); assert.equal(sett.last, foer);
  await s.click('#mr_test'); await ferdig(s); assert.notEqual((await verdier(s))[1], '');
  /* et nytt sted skal ikke arve tallene fra det forrige */
  await her(s, 'kjokken'); assert.deepEqual(await verdier(s), ['', '']); await s.click('#mr_test'); await s.click('text=Ferdig'); await s.waitForSelector('#nettkart'); await s.waitForTimeout(200); assert.equal(sett.aapne, 0, 'stopper når siden forlates'); assert.equal(await s.evaluate(() => SV.ui.malerunde.test), null); await s.context().close();
});
test('uten nett sies det rett ut, også når nettet dør underveis eller henger', async () => {
  linje({ mbps: 20 }); const lokal = [], c = await b.newContext(MOBIL), s = await c.newPage(); vokt(s, lokal); await s.goto(t.url + '?demo#nett/runde'); await s.waitForSelector('#malerunde'); await s.evaluate(() => { SV.ui.malerunde.etasje = '1. etasje'; SV.render(); }); await her(s, 'stue');
  await c.setOffline(true); await s.click('#mr_test'); assert.match(await s.innerText('#mr_status'), /uten nett/); await c.setOffline(false);
  t.styr.svar = (sti, req) => (sti.startsWith('/hus/nettest/') ? (req.socket.destroy(), true) : false); await s.click('#mr_test'); await ferdig(s); assert.match(await s.innerText('#mr_status'), /Fikk ikke testet/); assert.deepEqual(await verdier(s), ['', '']);
  await s.evaluate(() => { SV.nettest.grenser.pingFrist = 300; SV.nettest.grenser.frist = 400; }); t.styr.svar = (sti) => sti.startsWith('/hus/nettest/'); await s.click('#mr_test'); await ferdig(s); assert.match(await s.innerText('#mr_status'), /Fikk ikke testet/);
  t.styr.svar = (sti, req, res) => (sti === '/hus/nettest/ping.txt' ? (res.end('ok'), true) : sti === '/hus/nettest/last.bin'); await s.click('#mr_test'); await ferdig(s); assert.match(await s.innerText('#mr_status'), /Fikk ikke testet/); assert.deepEqual(lokal.filter((x) => !/Failed to load resource/.test(x)), []); await c.close();
});
test('ujevn ping vises og følger med målingen, og en ping skrevet for hånd er fortsatt til ruteren', async () => {
  linje({ ping: (i) => (i % 3 ? 10 : 120) }); const s = await side(); await s.evaluate(() => { SV.nettest.grenser.tid = 600; }); await s.click('#mr_test'); await ferdig(s); assert.match(await s.innerText('#mr_status'), /Pingen svingte mellom \d+ og 1\d\d ms/); await s.click('#mr_lagre'); assert.match(await s.evaluate(() => Object.values(SV.S.nettmal).find((x) => x.pingTil).notat), /svingte/);
  await her(s, 'kjokken'); await s.click('#mr_test'); await ferdig(s); await s.fill('#mr_ping', '3'); await s.click('#mr_lagre'); const m = await s.evaluate(() => Object.values(SV.S.nettmal).find((x) => x.ping === 3)); assert.deepEqual([m.pingTil, m.notat], [undefined, '']);
  await s.click('text=Ferdig'); await s.waitForSelector('#nettkart'); assert.ok(await s.locator('[data-l="Ping til nettsiden"]').count() > 0); await s.context().close();
});
test('prosent blir dBm, og det vises før lagring', async () => {
  const s = await side(); await s.fill('#mr_dbm', '72 %'); assert.equal((await s.innerText('#mr_omgjort')).replace('−', '-'), '72 % blir -64 dBm.'); await s.fill('#mr_dbm', '130%'); await s.click('#mr_lagre'); assert.match(await s.innerText('#mr_feil'), /mellom 0 og 100/);
  /* på telefonen har talltastaturet ikke noe %-tegn, derfor knappen */
  await s.fill('#mr_dbm', '80'); await s.click('#mr_prosent'); assert.equal(await s.inputValue('#mr_dbm'), '80 %'); assert.equal(await s.getAttribute('#mr_prosent', 'aria-pressed'), 'true'); assert.equal(await bredde(s), 0); await s.click('#mr_lagre'); assert.equal(await s.evaluate(() => Object.values(SV.S.nettmal).some((x) => x.dbm === -60)), true);
  await s.click('#mr_hvor summary'); assert.match(await s.innerText('#mr_hvor'), /netsh wlan show interfaces/); assert.equal(await bredde(s), 0); await s.context().close();
});
test('filene til testen er utenfor mellomlageret', async () => {
  const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8'); assert.doesNotMatch(sw, /nettest\/|last\.bin|ping\.txt/);
  const c = await b.newContext({ ...MOBIL, serviceWorkers: 'allow' }), s = await c.newPage(); vokt(s, feil); await s.goto(t.url + '?demo#nett/runde'); await s.evaluate(() => navigator.serviceWorker.ready.then(() => navigator.serviceWorker.controller || new Promise((ok) => navigator.serviceWorker.addEventListener('controllerchange', ok)))); linje(); await s.evaluate(() => { SV.nettest.grenser.tid = 500; return SV.nettest.ping(new AbortController().signal).then(() => SV.nettest.ned(new AbortController().signal)); }); assert.equal(sett.ping, 10); assert.ok(sett.last >= 4);
  assert.deepEqual(await s.evaluate(async () => { const ut = []; for (const n of await caches.keys()) for (const r of await (await caches.open(n)).keys()) if (/\/nettest\//.test(r.url)) ut.push(r.url); return ut; }), []); await c.close();
});
