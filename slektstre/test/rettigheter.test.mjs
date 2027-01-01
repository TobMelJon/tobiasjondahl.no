// node --test slektstre/test/rettigheter.test.mjs
// Hva et vanlig medlem får endre: reglene i js/regler.js, og de samme reglene i eksempelet (?demo).
// Databasen har sin egen prøve med de samme reglene: rettigheter-db.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';

const lager = new Map();
globalThis.localStorage = { getItem: (k) => lager.get(k) ?? null, setItem: (k, v) => { lager.set(k, String(v)); }, removeItem: (k) => { lager.delete(k); } };
globalThis.location = { search: '?demo', origin: 'https://eksempel.no', pathname: '/slektstre/', hash: '' };

const { erMin, kanRedigere, kanSlette, kanEndreRelasjon, kanStyreVedlegg, foreldreUtenfor, synligeIder } = await import('../js/regler.js');
const { byggSlekt } = await import('../js/relasjoner.js');
const { fyllUt } = await import('../js/person.js');
const { lagApi } = await import('../js/api.js');

// ---------- Reglene for seg ----------
const admin = { rolle: 'admin', brukerId: 'u-admin', personId: 'a' };
const kari = { rolle: 'medlem', brukerId: 'u-kari', personId: 'kari' };
const person = (id, mer = {}) => fyllUt({ id, fornavn: id, brukerId: null, opprettetAv: 'u-admin', ...mer });
const P = {
  kari: person('kari', { brukerId: 'u-kari' }), ola: person('ola', { brukerId: 'u-ola' }), far: person('far'), tante: person('tante'),
  egen: person('egen', { opprettetAv: 'u-kari' }), egenMedBruker: person('egenMedBruker', { opprettetAv: 'u-kari', brukerId: 'u-annen' }), fremmed: person('fremmed')
};

test('et medlem kan endre alle det ser av sin egen slekt, men ikke siden til en med egen bruker', () => {
  for (const id of ['kari', 'far', 'tante', 'egen']) assert.equal(kanRedigere(kari, P[id]), true, id);
  for (const id of ['ola', 'egenMedBruker']) assert.equal(kanRedigere(kari, P[id]), false, id);
  for (const p of Object.values(P)) assert.equal(kanRedigere(admin, p), true, p.id);
  assert.equal(kanRedigere({ brukerId: 'u-x', rolle: null }, P.far), false, 'uten medlemskap');
  assert.equal(kanRedigere(null, P.far) || kanRedigere(kari, null) || kanRedigere({}, {}), false);
});

test('med «Ser hele treet» kan medlemmet fortsatt bare endre i sin egen slekt', () => {
  const serAlt = { ...kari, egenSlekt: new Set(['kari', 'far', 'tante']) };
  assert.equal(kanRedigere(serAlt, P.far) && kanRedigere(serAlt, P.tante) && kanRedigere(serAlt, P.egen), true);
  assert.equal(kanRedigere(serAlt, P.fremmed), false);
  assert.equal(kanRedigere(kari, P.fremmed), true, 'uten settet er alle medlemmet ser, i slekta');
});

test('«mine» er min egen side og dem jeg selv har lagt inn, og bare dem kan jeg slette', () => {
  assert.deepEqual(Object.keys(P).filter((id) => erMin(kari, P[id])), ['kari', 'egen']);
  assert.deepEqual(Object.keys(P).filter((id) => kanSlette(kari, P[id])), ['egen']);
  assert.equal(erMin({ brukerId: 'u-kari', rolle: null }, P.kari), false);
});

test('vedlegg: legge til der jeg kan redigere, endre og slette bare mine egne eller på min egen side', () => {
  const mitt = { id: 'v1', opprettetAv: 'u-kari' }, andres = { id: 'v2', opprettetAv: 'u-admin' }, gammelt = { id: 'v3' };
  assert.equal(kanStyreVedlegg(kari, mitt, P.far), true);
  assert.equal(kanStyreVedlegg(kari, andres, P.far) || kanStyreVedlegg(kari, gammelt, P.far), false);
  assert.equal(kanStyreVedlegg(kari, andres, P.kari) && kanStyreVedlegg(kari, gammelt, P.egen), true, 'der jeg råder selv');
  assert.equal(kanStyreVedlegg(kari, mitt, P.ola), false, 'ikke hos en med egen bruker');
  assert.equal(kanStyreVedlegg(kari, { ...mitt, privat: true }, P.kari), false);
  assert.equal(kanStyreVedlegg(admin, { ...andres, privat: true }, P.ola), true);
});

test('foreldrene til en som har foreldre utenfor slekta, kan bare admin endre', () => {
  const rel = (type, fra, til, variant = type === 'partner' ? 'gift' : 'biologisk') => ({ id: `${fra}-${til}`, type, fra, til, variant });
  const relasjoner = [rel('forelder', 'far', 'kari'), rel('forelder', 'far', 'ola'), rel('partner', 'far', 'tante'), rel('forelder', 'fremmed', 'tante')];
  const mine = synligeIder(Object.values(P), relasjoner, 'kari', 'u-kari');
  assert.deepEqual([...mine].sort(), ['egen', 'egenMedBruker', 'far', 'kari', 'ola', 'tante']);
  assert.deepEqual([...foreldreUtenfor(relasjoner, mine)], ['tante']);
  const slekt = byggSlekt(Object.values(P).filter((p) => mine.has(p.id)), relasjoner.filter((r) => mine.has(r.fra) && mine.has(r.til)));
  assert.equal(kanEndreRelasjon(kari, slekt, 'forelder', 'egen', 'tante'), true, 'før lista er hentet, sier databasen nei');
  slekt.foreldreUtenfor = foreldreUtenfor(relasjoner, mine);
  assert.equal(kanEndreRelasjon(kari, slekt, 'forelder', 'egen', 'tante'), false);
  assert.equal(kanEndreRelasjon(kari, slekt, 'forelder', 'tante', 'egen'), true, 'barn kan hun få');
  assert.equal(kanEndreRelasjon(kari, slekt, 'partner', 'egen', 'tante'), true);
  assert.equal(kanEndreRelasjon(admin, slekt, 'forelder', 'egen', 'tante'), true);
  assert.equal(kanEndreRelasjon(kari, slekt, 'forelder', 'far', 'ola') || kanEndreRelasjon(kari, slekt, 'partner', 'ola', 'egen'), false, 'ikke til en med egen bruker');
  assert.equal(kanEndreRelasjon(kari, slekt, 'forelder', 'far', 'egen') && kanEndreRelasjon(kari, slekt, 'partner', 'far', 'egen'), true);
});

// ---------- Eksempelet følger de samme reglene ----------
const SOSTER = 'demo:soster@eksempel.no';
const somAdmin = () => lager.delete('slekt.demo.okt');
const somSoster = () => lager.set('slekt.demo.okt', SOSTER);
const nektet = (lofte, m = /ikke lov|bare endre og slette/) => assert.rejects(lofte, m);

const api = await lagApi();
// Admin inviterer søsteren, legger en forelder til tante i en annen slekt, og et vedlegg på søsterens side
const { kode } = await api.lagInvitasjon('soster');
const tantesFar = await api.lagrePerson({ fornavn: 'Tantes far', kjonn: 'm' });
await api.lagreRelasjon({ type: 'forelder', fra: tantesFar.id, til: 'tante', variant: 'biologisk' });
const adminsVedlegg = await api.leggTilVedlegg('soster', { lenke: 'https://eksempel.no/soster', tekst: 'Lagt inn av admin' });
lager.set('demo.slekt.invitasjon', kode);
await api.bekreftKode('soster@eksempel.no');
await api.brukInvitasjon(kode);

test('eksempelet: søsteren ser slekta si, og får vite hvem som har foreldre i en annen slekt', async () => {
  const meg = await api.hentMeg();
  assert.deepEqual([meg.rolle, meg.personId, meg.brukerId, 'egenSlekt' in meg], ['medlem', 'soster', SOSTER, false]);
  const ser = (await api.hentPersoner()).map((p) => p.id);
  assert.equal(ser.includes('farfar') && ser.includes('tante') && !ser.includes(tantesFar.id), true);
  assert.deepEqual(await api.hentForeldreUtenfor(), ['tante']);
  somAdmin();
  assert.deepEqual(await api.hentForeldreUtenfor(), [], 'admin ser alle');
  somSoster();
});

test('eksempelet: hun kan endre slektningene og legge til rundt seg, men ikke en med egen bruker eller utenfor slekta', async () => {
  assert.equal((await api.lagrePerson({ id: 'farfar', bosted: 'Voss' })).bosted, 'Voss');
  assert.equal((await api.lagrePerson({ id: 'tante', yrke: 'Lærer' })).yrke, 'Lærer');
  await nektet(api.lagrePerson({ id: 'tobias', bosted: 'Oslo' }));
  await nektet(api.lagrePerson({ id: tantesFar.id, bosted: 'Oslo' }));
  const barn = await api.lagrePerson({ fornavn: 'Barn' });
  await api.lagreRelasjon({ type: 'forelder', fra: 'soster', til: barn.id, variant: 'biologisk' });
  const k = await api.lagreRelasjon({ type: 'partner', fra: 'fetter', til: (await api.lagrePerson({ fornavn: 'Kjæreste' })).id, variant: 'samboer' });
  await api.lagreRelasjon({ id: k.id, variant: 'gift' });
  await api.slettRelasjon(k.id);
  await nektet(api.lagreRelasjon({ type: 'forelder', fra: 'tobias', til: barn.id, variant: 'biologisk' }));
  await nektet(api.lagreRelasjon({ type: 'forelder', fra: barn.id, til: 'tante', variant: 'adoptiv' }), /ikke lov/);
  await nektet(api.slettRelasjon('far>tobias'));
  await nektet(api.slettPerson('farfar'));
  await api.slettPerson(barn.id);
  somAdmin();
  assert.equal((await api.hentEndringer()).some((e) => e.brukerId === SOSTER && e.radId === 'farfar'), true, 'endringene hennes står i loggen');
  somSoster();
});

test('eksempelet: bilder kan hun legge til hos slektninger, men bare endre og slette sine egne', async () => {
  const mitt = await api.leggTilVedlegg('farfar', { lenke: 'https://eksempel.no/farfar', tekst: 'Fra søster' });
  assert.equal(mitt.opprettetAv, SOSTER);
  assert.equal((await api.endreVedlegg(mitt, { tekst: 'Rettet' })).tekst, 'Rettet');
  const bussen = (await api.hentVedlegg('farfar')).find((v) => v.id === 'bussen');
  await nektet(api.endreVedlegg(bussen, { tekst: 'Feil' }));
  await nektet(api.slettVedlegg(bussen));
  await api.slettVedlegg(mitt);
  assert.deepEqual((await api.hentVedlegg('farfar')).map((v) => v.id).sort(), ['bussen', 'klipp']);
  await nektet(api.leggTilVedlegg('tobias', { lenke: 'https://eksempel.no/x' }));
  // På sin egen side råder hun som før
  await api.slettVedlegg(adminsVedlegg);
  assert.deepEqual(await api.hentVedlegg('soster'), []);
});

test('eksempelet: «Ser hele treet» gir innsyn, ikke lov til å endre', async () => {
  somAdmin();
  await api.settSerAlt(SOSTER, true);
  somSoster();
  const meg = await api.hentMeg();
  assert.equal(meg.egenSlekt instanceof Set && meg.egenSlekt.has('farfar') && !meg.egenSlekt.has(tantesFar.id), true);
  const alle = await api.hentPersoner();
  const far = alle.find((p) => p.id === tantesFar.id);
  assert.ok(far, 'hun ser ham nå');
  assert.equal(kanRedigere(meg, far), false);
  assert.equal(kanRedigere(meg, alle.find((p) => p.id === 'farfar')), true);
  await nektet(api.lagrePerson({ id: tantesFar.id, bosted: 'Oslo' }));
  assert.deepEqual(await api.hentForeldreUtenfor(), ['tante']);
});
