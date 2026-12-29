// node --test slektstre/test/demo.test.mjs
// ?demo skal aldri nå serveren, og aldri røre det som er lagret for det ekte treet.
import test from 'node:test';
import assert from 'node:assert/strict';

const lager = new Map([['slekt.invitasjon', 'ekte-kode'], ['slekt.festet', '1'], ['sb-prove-auth-token', 'ekte-okt']]);
const ekte = new Map(lager);
globalThis.localStorage = {
  getItem: (k) => { assert.doesNotMatch(k, /^sb-/, `leste ${k}`); return lager.get(k) ?? null; },
  setItem: (k, v) => { assert.ok(!ekte.has(k), `skrev ${k}`); lager.set(k, String(v)); },
  removeItem: (k) => { assert.ok(!ekte.has(k), `slettet ${k}`); lager.delete(k); }
};
globalThis.location = { search: '?demo&stil=ny', origin: 'https://eksempel.no', pathname: '/slektstre/', hash: '' };
const nei = (hva) => () => { throw new Error(`${hva} ble brukt i eksempelet`); };
globalThis.fetch = nei('fetch');
globalThis.XMLHttpRequest = class { constructor() { nei('XMLHttpRequest')(); } };
globalThis.WebSocket = class { constructor() { nei('WebSocket')(); } };
globalThis.document = { createElement: nei('et nytt skript'), head: { appendChild: nei('et nytt skript') } };
globalThis.window = { supabase: { createClient: nei('Supabase-klienten') } };

const { lagApi, fortellinger } = await import('../js/api.js');
const { nokkel, delingsadresse } = await import('../js/lager.js');
const { DEMO_TEGNINGER, DEMO_PERSONER, DEMO_RELASJONER } = await import('../js/demo-data.js');

test('?demo gir eksempelet, og man er inne uten innlogging', async () => {
  const api = await lagApi();
  assert.equal(api.erDemo, true);
  assert.equal((await api.hentBruker()).epost, 'demo@eksempel.no');
  assert.equal((await api.hentMeg()).rolle, 'admin');
  assert.equal((await api.hentPersoner()).length, DEMO_PERSONER.length);
  assert.ok((await fortellinger(api)).length);
});

test('koden sendes ikke, og ingenting når serveren', async () => {
  const api = await lagApi();
  await api.sendKode('noen@eksempel.no', { nyBruker: true });
  await api.bekreftKode('noen@eksempel.no', '123456');
  await api.loggUt();
  assert.ok(await api.hentBruker());
});

test('det ekte treets lagring er urørt', () => {
  assert.equal(nokkel('slekt.festet'), 'demo.slekt.festet');
  for (const [k, v] of ekte) assert.equal(lager.get(k), v);
});

test('lenker fra eksempelet går til eksempelet', () => {
  assert.equal(delingsadresse(), 'https://eksempel.no/slektstre/?demo');
});

test('de som har prøvd før, får tegningene, og det de sletter, blir borte', async () => {
  const gammel = { personer: DEMO_PERSONER, relasjoner: DEMO_RELASJONER, bilder: [{ id: 'mitt', personId: 'farfar', ogsa: [], type: 'bilde' }], medlemmer: [{ brukerId: 'demo-admin', rolle: 'admin' }], brukere: {}, endringer: [], invitasjoner: [], ikkeSamme: [], privat: {} };
  lager.set('slekt.demo.v5', JSON.stringify(gammel));
  const api = await lagApi();
  assert.deepEqual(api.db.bilder.map((b) => b.id), ['mitt', ...DEMO_TEGNINGER.map((t) => t.id)]);
  api.db.bilder = api.db.bilder.filter((b) => b.id !== 'fela');
  api.skriv();
  assert.ok(!(await lagApi()).db.bilder.some((b) => b.id === 'fela'));
});
