// node --test slektstre/test/fortellinger.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fortellinger } from '../js/api.js';
import { DEMO_PERSONER, DEMO_TEGNINGER } from '../js/demo-data.js';
import { tolkBlokker, renTekst } from '../js/wiki.js';
import { iRekkefolge, folkI, fortellingerOm, nesteFortelling, vedleggI, tidsrom, sokFortellinger, minutter, lenkeTilFortelling, bildeplass } from '../js/fortellingsdata.js';

const demo = iRekkefolge(await fortellinger({ erDemo: true }));
const byId = new Map(DEMO_PERSONER.map((p) => [p.id, { ...p, navn: [p.fornavn, p.etternavn].filter(Boolean).join(' ') }]));
const lag = (ekstra = {}) => ({ id: 'a', nr: 1, tittel: 'Tittel', ingress: '', bilde: null, tekst: 'Tekst.', personer: [], steder: [], fra: '1900', til: '1910', ...ekstra });

test('det ekte treet har ingen fortellinger, og spør ikke databasen', async () => {
  const api = new Proxy({}, { get: (_, navn) => { if (navn === 'erDemo') return false; throw new Error(`Brukte api.${String(navn)}`); } });
  assert.deepEqual(await fortellinger(api), []);
});

test('tom liste og halve rader tåles', () => {
  assert.deepEqual(iRekkefolge(null), []);
  assert.deepEqual(iRekkefolge([null, { id: 'x' }, lag()]).map((f) => f.id), ['a']);
  assert.deepEqual(fortellingerOm([], 'a'), []);
  assert.equal(nesteFortelling([], 'a'), null);
  assert.equal(nesteFortelling([lag()], 'a'), null);
  assert.deepEqual(sokFortellinger([], byId, 'buss'), []);
});

test('eksempelet: alle personer, bilder og filer finnes', () => {
  assert.ok(demo.length >= 3 && demo.length <= 5);
  assert.equal(new Set(demo.map((f) => f.id)).size, demo.length);
  for (const f of demo) {
    for (const id of folkI(f)) assert.ok(byId.has(id), `${f.id}: ${id}`);
    for (const id of vedleggI(f)) {
      const v = DEMO_TEGNINGER.find((x) => x.id === id);
      assert.ok(v, `${f.id}: bildet ${id}`);
      // Bildene hentes gjennom personene som er med
      assert.ok([v.personId, ...v.ogsa].some((p) => folkI(f).includes(p)), `${f.id}: ingen av folkene har bildet ${id}`);
      assert.match(readFileSync(new URL(`../${v.sti}`, import.meta.url), 'utf8'), /^<svg/);
    }
    assert.ok(f.ingress && tidsrom(f) && minutter(f) >= 1);
    // Ingen merker står igjen i teksten
    assert.doesNotMatch(renTekst(f.tekst).join(' '), /\{\{|\^\[|\]\(|##/);
    assert.ok(tolkBlokker(f.tekst).length > 2);
  }
});

test('folk: de som er satt opp, de teksten lenker til, og bare dem leseren ser', () => {
  const f = lag({ personer: ['far'], tekst: 'Om [ham](#/person/farfar), [ham igjen](#/person/farfar) og [en annen](#/person/borte).' });
  assert.deepEqual(folkI(f), ['far', 'farfar', 'borte']);
  assert.deepEqual(folkI(f, byId), ['far', 'farfar']);
  assert.deepEqual(fortellingerOm([f, lag({ id: 'b' })], 'farfar').map((x) => x.id), ['a']);
});

test('bildefokus: topp og bunn, ellers midten', () => {
  assert.equal(bildeplass(lag({ bildefokus: 'topp' })), '50% 0%');
  assert.equal(bildeplass(lag({ bildefokus: ' Bunn' })), '50% 100%');
  for (const verdi of [undefined, null, '', 'midt', 'constructor', 7]) assert.equal(bildeplass(lag({ bildefokus: verdi })), '50% 50%');
  for (const f of demo) assert.ok([undefined, 'topp', 'midt', 'bunn'].includes(f.bildefokus), f.id);
});

test('neste går rundt, og lenken tåler rare id-er', () => {
  assert.equal(nesteFortelling(demo, demo[0].id).id, demo[1].id);
  assert.equal(nesteFortelling(demo, demo.at(-1).id).id, demo[0].id);
  assert.equal(nesteFortelling(demo, 'finnes-ikke'), null);
  assert.equal(lenkeTilFortelling({ id: 'a/b?c' }), '#/fortellinger/a%2Fb%3Fc');
});

test('tidsrom', () => {
  assert.equal(tidsrom(lag()), '1900–1910');
  assert.equal(tidsrom(lag({ til: 1900 })), '1900');
  assert.equal(tidsrom(lag({ fra: null, til: '1910-05-02' })), '1910');
  assert.equal(tidsrom(lag({ fra: null, til: null })), '');
});

test('søk: tittel før navn og sted, og teksten til slutt', () => {
  const liste = [lag({ id: 'tekst', tittel: 'En', tekst: 'Det sto en buss der.' }), lag({ id: 'sted', tittel: 'To', steder: ['Bussholdeplassen'] }), lag({ id: 'tittel', tittel: 'Bussen' })];
  assert.deepEqual(sokFortellinger(liste, byId, 'buss').map((f) => f.id), ['tittel', 'sted', 'tekst']);
  assert.deepEqual(sokFortellinger(demo, byId, 'farmor brunost').map((f) => f.id), ['bussen-som-sto-fast']);
  assert.equal(sokFortellinger(demo, byId, '').length, demo.length);
  assert.deepEqual(sokFortellinger(demo, byId, 'romskip'), []);
});
