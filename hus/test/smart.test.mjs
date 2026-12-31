import test from 'node:test'; import assert from 'node:assert/strict';
const lager = new Map(); globalThis.localStorage = { getItem: (k) => (lager.has(k) ? lager.get(k) : null), setItem: (k, v) => lager.set(k, String(v)), removeItem: (k) => lager.delete(k) };
const kall = []; let svar = () => { throw new TypeError('nett'); }; globalThis.fetch = async (url, o) => { kall.push([url, o]); return svar(url, o); };
const S = await import('../js/smart.js'), { demoData } = await import('../js/demo-data.js'), json = (d, status = 200) => new Response(JSON.stringify(d), { status });
const paa = (id) => S.enheter().find((e) => e.id === id), tid = (h, m = 0) => S._test.klokke(() => new Date(2026, 11, 28, h, m));

test('eksempelet: 15–20 enheter, gyldige rom og punkter, og hele døgnet uten ugyldige tall', () => {
  assert.equal(S.kilde(), 'eksempel'); const d = demoData(), H = d.rom ? d : { rom: Object.fromEntries((d.rader || d).filter((r) => r.samling === 'rom').map((r) => [r.id, r.data])), punkter: Object.fromEntries((d.rader || d).filter((r) => r.samling === 'punkter').map((r) => [r.id, r.data])) };
  const l = S.enheter(); assert.ok(l.length >= 15 && l.length <= 20); assert.equal(new Set(l.map((e) => e.id)).size, l.length);
  for (const e of l) { if (e.rom) { assert.ok(H.rom[e.rom], e.id); assert.equal(H.rom[e.rom].etasje, e.etasje, e.id); } if (e.punkt) assert.equal(H.punkter[e.punkt].romId, e.rom, e.id); }
  for (let h = 0; h < 24; h++) { tid(h, 13); for (const e of S.enheter()) for (const [k, v] of Object.entries(e.evner)) assert.ok(typeof v === 'boolean' || Number.isFinite(v), `${h} ${e.id} ${k}`); assert.ok(paa('eks-maler').evner.measure_power > 0); }
  tid(20); assert.equal(paa('eks-stue-lys').evner.onoff, true); tid(12); assert.equal(paa('eks-stue-lys').evner.onoff, false);
});
test('sett endrer bare det ene, sier fra til den som lytter, og avviser det som ikke kan styres', async () => {
  tid(12); const sett = [], stopp = S.lytt((e) => sett.push(e.id)); await S.sett('eks-stue-lys', 'dim', 0.5); assert.deepEqual([paa('eks-stue-lys').evner.dim, paa('eks-stue-lys').evner.onoff], [0.5, true]); assert.ok(sett.includes('eks-stue-lys')); assert.ok(!sett.includes('eks-kontor-lys'));
  stopp(); const n = sett.length; await S.sett('eks-stue-lys', 'onoff', false); assert.equal(sett.length, n);
  for (const [id, k, v] of [['eks-stue-luft', 'measure_temperature', 5], ['finnes-ikke', 'onoff', true], ['eks-kontor-lys', 'onoff', 'ja'], ['eks-stue-varme', 'target_temperature', NaN]]) await assert.rejects(S.sett(id, k, v)); assert.equal(kall.length, 0); assert.equal(lager.size, 0);
});
test('enhetene følger rommene i et annet hus', () => {
  S.koble({ rom: { x1: { navn: 'Stue', etasje: '2. etasje' }, x2: { navn: 'Bad nede', etasje: 'Kjeller / sokkel' } }, punkter: {} }); const e = paa('eks-stue-lys'); assert.deepEqual([e.rom, e.etasje, e.punkt], ['x1', '2. etasje', '']); assert.equal(paa('eks-bad-luft').rom, 'x2'); assert.equal(paa('eks-kontor-lys').rom, ''); S.koble(null); assert.equal(paa('eks-kontor-lys').rom, 'kontor');
});
test('nøkkelen går bare til en adresse på hjemmenettet', async () => {
  S.hvem('u-1'); const H = 'https://192-168-1-20.homey.homeylocal.com'; for (const a of ['192.168.1.20', ' 192-168-1-20 ', 'http://192.168.1.20/', H]) assert.equal(S.homeyAdresse(a), H);
  for (const a of ['', '8.8.8.8', '172.32.0.1', '192.168.1.300', 'https://ond.no', 'https://192-168-1-20.homey.homeylocal.com.ond.no', '192.168.1.20@ond.no', '192.168.1.20:80']) { assert.equal(S.homeyAdresse(a), '', a); assert.equal((await S.testHomey(a, 'n')).kode, 'adresse'); assert.equal(S.brukHomey(a, 'n'), false); } assert.equal(kall.length, 0);
});
test('prøven sier hvilket ledd som sviktet', async () => {
  const p = async (f) => { svar = f; return (await S.testHomey('192.168.1.20', 'nk')).kode; };
  assert.equal(await p(() => { throw new TypeError(); }), 'funnet'); assert.equal(await p((u, o) => { if (o.mode === 'no-cors') return json({}); throw new TypeError(); }), 'nektet'); assert.equal(await p(() => json({}, 401)), 'feilnokkel'); assert.equal(await p(() => json({}, 403)), 'rettighet'); assert.equal(await p(() => json({}, 500)), 'svar'); assert.equal(await p(() => json({ a: {} })), 'ok');
  for (const [u, o] of kall) if (u.endsWith('/ping')) assert.ok(!o.headers, 'ping sender ikke nøkkelen');
});
test('Homey: leser, kobler til rom, styrer, tåler brudd, og glemmer alt', async () => {
  const D = { a: { id: 'a', name: 'Lampe', zone: 'z', class: 'light', capabilitiesObj: { onoff: { value: false, lastUpdated: '2026-01-01' }, dim: { value: 0.4 } } }, b: { id: 'b', name: 'Vindu nord', zone: 'y', class: 'sensor', capabilitiesObj: { alarm_contact: { value: true } } }, c: null };
  svar = (u, o) => (o.method === 'PUT' ? json(null) : json(u.endsWith('/zone') ? { z: { name: 'stue' }, y: { name: 'Annet' } } : D)); S.koble({ rom: { r: { navn: 'Stue', etasje: '1. etasje' }, q: { navn: 'Bod', etasje: 'Loft' } }, punkter: { p: { romId: 'q', homey: 'b' } } });
  S.hvem('u-1'); assert.equal(S.brukHomey('192.168.1.20', 'hemmelig'), true); assert.equal(S.kilde(), 'homey'); const stopp = S.lytt(() => {}); await new Promise((r) => setTimeout(r, 30));
  assert.deepEqual(S.enheter().map((e) => [e.id, e.type, e.rom, e.punkt, e.etasje]), [['a', 'dimmer', 'r', '', '1. etasje'], ['b', 'vindu', 'q', 'p', 'Loft']]);
  kall.length = 0; await S.sett('a', 'onoff', true); assert.equal(kall[0][0], 'https://192-168-1-20.homey.homeylocal.com/api/manager/devices/device/a/capability/onoff'); assert.equal(kall[0][1].body, '{"value":true}'); assert.equal(paa('a').evner.onoff, true);
  svar = () => { throw new TypeError(); }; await assert.rejects(S.sett('a', 'onoff', false)); assert.equal(paa('a').evner.onoff, true); S._test.slag(); await new Promise((r) => setTimeout(r, 30)); assert.equal(S.status().ok, false); assert.equal(S.enheter().length, 2);
  assert.ok(![...lager].some(([k, v]) => k !== 'hus-homey' && v.includes('hemmelig'))); stopp(); S.glemHomey(); assert.equal(S.kilde(), 'eksempel'); assert.equal(lager.size, 0);
});
test('nøkkelen hører til den som limte den inn: ikke en annen bruker, ikke når ingen er logget inn (som i eksempelhuset), og en leser kan ikke styre', async () => {
  const D = { a: { id: 'a', name: 'Lampe', zone: 'z', class: 'light', capabilitiesObj: { onoff: { value: false } } } }, litt = () => new Promise((r) => setTimeout(r, 30));
  svar = (u, o) => (o.method === 'PUT' ? json(null) : json(u.endsWith('/zone') ? {} : D)); S.koble(null); S.glemHomey();
  S.hvem(null); assert.equal(S.brukHomey('192.168.1.20', 'n'), false, 'ingen er inne'); assert.equal(lager.size, 0);
  S.hvem('u-1'); assert.equal(S.brukHomey('192.168.1.20', 'hemmelig'), true); assert.equal(S.kilde(), 'homey'); let stopp = S.lytt(() => {}); await litt(); stopp(); assert.deepEqual(S.enheter().map((e) => e.id), ['a']);
  for (const id of [null, 'u-2']) {
    S.hvem(id); assert.equal(S.kilde(), 'eksempel', String(id)); kall.length = 0; stopp = S.lytt(() => {}); await litt(); stopp();
    assert.equal(kall.length, 0, 'nøkkelen sendes ikke for ' + id); assert.ok(S.enheter().every((e) => e.id.startsWith('eks-')), 'heller ikke det som ble husket sist, vises for ' + id);
    if (id) { assert.equal(S.brukHomey('192.168.1.20', 'egen'), true); assert.equal(S.kilde(), 'homey'); S.hvem('u-1'); assert.equal(S.kilde(), 'eksempel', 'og omvendt'); S.hvem(id); S.glemHomey(); S.hvem('u-1'); assert.equal(S.brukHomey('192.168.1.20', 'hemmelig'), true); }
  }
  S.hvem('u-1', false); assert.equal(S.kilde(), 'homey'); stopp = S.lytt(() => {}); await litt(); assert.deepEqual(S.enheter().map((e) => e.id), ['a'], 'en leser ser enhetene'); kall.length = 0;
  await assert.rejects(S.sett('a', 'onoff', true), /bare se/); assert.equal(kall.length, 0, 'men ingenting sendes til Homey'); S.hvem('u-1', true); await S.sett('a', 'onoff', true); assert.equal(kall.filter(([, o]) => o.method === 'PUT').length, 1); stopp();
  /* en nøkkel fra før den ble knyttet til en bruker, går til den første som logger inn og kan endre i huset */
  S.hvem(null); lager.clear(); lager.set('hus-homey', JSON.stringify({ adresse: 'https://192-168-1-20.homey.homeylocal.com', nokkel: 'gammel', paa: true }));
  assert.equal(S.kilde(), 'eksempel', 'ikke når ingen er logget inn'); S.hvem('u-3', false); assert.equal(S.kilde(), 'eksempel', 'ikke til en leser'); assert.equal(JSON.parse(lager.get('hus-homey')).bruker, undefined);
  S.hvem('u-3', true); assert.equal(S.kilde(), 'homey'); assert.equal(JSON.parse(lager.get('hus-homey')).bruker, 'u-3');
  S.hvem('u-4'); assert.equal(S.kilde(), 'eksempel'); S.hvem('u-3'); S.glemHomey(); assert.equal(lager.size, 0); S.hvem('u-1');
});
test('strømmen i dag: timene stemmer med måleren, trykk på en bryter endrer ikke fortiden, og Homey får ingen oppdiktede timer', async () => {
  S.hvem('u-1'); S.glemHomey(); tid(20, 30); const f = S.forbruk(); assert.equal(f.length, 21); assert.deepEqual([f[19].hel, f[20].hel], [true, false]); assert.ok(f.every((x) => x.kwh > 0 && x.kwh < 12)); assert.ok(f[2].kwh > f[12].kwh + 4, 'elbilen lader om natta');
  await S.sett('eks-lader', 'onoff', true); assert.deepEqual(S.forbruk(), f); tid(21); assert.deepEqual(S.forbruk().slice(0, 20), f.slice(0, 20)); tid(0, 0); assert.deepEqual(S.forbruk(), [{ time: 0, kwh: 0, hel: false }]);
  assert.equal(S.brukHomey('192.168.1.20', 'n'), true); assert.equal(S.forbruk(), null); S.glemHomey();
});
