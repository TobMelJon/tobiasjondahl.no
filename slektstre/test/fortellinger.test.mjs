// node --test slektstre/test/fortellinger.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fortellinger } from '../js/api.js';
import { DEMO_PERSONER, DEMO_TEGNINGER } from '../js/demo-data.js';
import { tolkBlokker, renTekst } from '../js/wiki.js';
import { iRekkefolge, folkI, fortellingerOm, nesteFortelling, vedleggI, tidsrom, sokFortellinger, minutter, lenkeTilFortelling, bildeplass, lesing, medSted, medFerdig, lesVidere } from '../js/fortellingsdata.js';

const demo = iRekkefolge(await fortellinger({ erDemo: true }));
const byId = new Map(DEMO_PERSONER.map((p) => [p.id, { ...p, navn: [p.fornavn, p.etternavn].filter(Boolean).join(' ') }]));
const lag = (ekstra = {}) => ({ id: 'a', nr: 1, tittel: 'Tittel', ingress: '', bilde: null, tekst: 'Tekst.', personer: [], steder: [], fra: '1900', til: '1910', ...ekstra });

test('det ekte treet får fortellingene fra databasen, aldri de oppdiktede', async () => {
  assert.deepEqual(await fortellinger({ erDemo: false, hentFortellinger: async () => [lag()] }), [lag()]);
  assert.deepEqual(await fortellinger({ erDemo: false, hentFortellinger: async () => [] }), []);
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

test('lesingen: hver fortelling har sitt bokmerke, og den neste uleste kommer etter en ferdig', () => {
  const liste = ['a', 'b', 'c'].map((id, i) => lag({ id, nr: i + 1 })), sted = { blokk: 3, del: 0.5, andel: 0.4 };
  const videre = (l) => { const v = lesVidere(liste, l); return v && [v.f.id, v.andel]; };
  for (const rot of [null, undefined, 7, 'x', [], { lest: 'a' }, { steder: null }]) assert.equal(videre(lesing(rot)), null);
  // Den eldre formen med bare ett sted
  assert.deepEqual(videre(lesing({ id: 'b', ...sted })), ['b', 0.4]);
  let l = medSted(medSted(lesing(null), 'c', sted), 'a', { ...sted, andel: 0.2 });
  assert.deepEqual(videre(l), ['a', 0.2]);
  assert.equal(l.steder.c.andel, 0.4);
  l = medFerdig(l, 'a');
  assert.deepEqual(videre(l), ['b', undefined]);
  l = medFerdig(l, 'b');
  assert.deepEqual(videre(l), ['c', 0.4]);
  l = medFerdig(medFerdig(l, 'c'), 'c');
  assert.equal(videre(l), null);
  assert.deepEqual(l.lest, ['a', 'b', 'c']);
  // En som er slettet siden sist
  assert.equal(videre(medSted(lesing(null), 'borte', sted)), null);
  assert.deepEqual(lesing(JSON.parse(JSON.stringify(l))), l);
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
