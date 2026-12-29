// Kjør: node --test slektstre/test/*.test.mjs. Alt er oppdiktet.
import test from 'node:test';
import assert from 'node:assert/strict';
import { hendelserI, velgHoydepunkter } from '../js/hoydepunkter.js';

const p = (historie, mer = {}) => ({ id: 'a', fodt: '1880', dod: '1950', historie, ...mer });
const i2026 = (x) => hendelserI(x, 2026);

test('overskrift med årstall, og slag fra overskriften', () => {
  const [e] = i2026(p('Start.\n\n## Forliset i 1907\n\nBåten gikk ned ved Eksempeløya.'));
  assert.equal(e.aar, 1907);
  assert.equal(e.slag, 'forlis');
  assert.equal(e.anker, 'forliset-i-1907');
  assert.equal(e.tekst, 'Båten gikk ned ved Eksempeløya.');
});
test('hendelse og årstall i åpningen', () => {
  const [e] = i2026(p('Var gårdbruker. I 1903 utvandret han til Amerika. Han kom hjem igjen.'));
  assert.deepEqual([e.aar, e.slag, e.tittel], [1903, 'utvandring', 'I 1903 utvandret han til Amerika.']);
});
test('årstall utenfor livet og vanlige setninger er ikke hendelser', () => {
  assert.equal(i2026(p('Boka om krigen kom i 1995. Han var født i 1880.')).length, 0);
  assert.equal(i2026(p('## Barndommen\n\nHan gikk på skole.')).length, 0);
  assert.equal(i2026(p('Han kjøpte gården for 1900 daler.')).length, 0);
  assert.equal(i2026(p('Traskeveien i 1901 var lang.')).length, 0);
});
test('bryllup er med bare når det er et bilde fra det', () => {
  assert.equal(i2026(p('De giftet seg i 1905.')).length, 0);
  assert.equal(i2026(p('De giftet seg i 1905.\n\n{{bilde: b1 | Bryllupet på Eksempelgarden}}')).length, 1);
});
test('høyst tre i hvert tiår, og samme hendelse én gang', () => {
  const e = (id, aar, slag, vekt) => ({ id, aar, slag, vekt, tittel: id + aar });
  const t = velgHoydepunkter([e('a', 1940, 'krig', 9), e('b', 1940, 'krig', 8), e('c', 1941, 'brann', 7), e('d', 1949, 'gard', 6), e('f', 1945, 'annet', 5)]);
  assert.deepEqual(t.get(1940).map((x) => x.id), ['a', 'c', 'd']);
});
