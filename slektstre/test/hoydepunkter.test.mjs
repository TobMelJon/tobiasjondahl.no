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
const FYLL = `\n\n${'Resten av historien er lang og oppdiktet. '.repeat(45)}`;
test('åpningen av en lang historie teller mest, og får navnet når det mangler', () => {
  const ola = { fornavn: 'Ola', etternavn: 'Eksempel' };
  const [a, b] = i2026(p(`I Prøveby i 1903 satte Ola Eksempel fra seg sykkelen, og da han snudde seg, var den borte.${FYLL}\n\n## Brannen i 1907\n\nLåven brant.`, ola));
  assert.deepEqual([a.aar, a.slag, b.aar], [1903, 'annet', 1907]);
  assert.ok(a.vekt > b.vekt + 3);
  assert.equal(i2026(p(`Ingen av hestene på Liksomsletta i juli 1929 var raskere enn «Prøven», som han kjørte.${FYLL}`, ola))[0].tittel, 'Ingen av hestene på Liksomsletta i juli 1929 var raskere enn «Prøven», som Ola kjørte.');
  assert.equal(i2026(p(`Kvelden før premieren i november 1935 så scenen i Papirvik «mest ut som eit loppemarknad».${FYLL}`, ola))[0].aar, 1935);
  assert.equal(i2026(p(`Ola ble født i 1880 på Bakken.${FYLL}`, ola)).length, 0);
  assert.equal(i2026(p('I Prøveby i 1903 satte Ola fra seg sykkelen.', ola)).length, 0, 'kort historie');
});
test('setningen må kunne stå alene', () => {
  const ola = { fornavn: 'Ola', etternavn: 'Eksempel' };
  for (const t of ['Det ble til i 1917, da låven sto ferdig.', 'Det skjedde i 1931.', 'Den første kom i august 1908 med båt.', 'Slik var kjøkkenet på vertshuset i 1910.', 'I mars 1924 bodde de på Prøvelien.', 'I 1901 hadde de fire hester på stallen.'])
    assert.equal(i2026(p(`${t}${FYLL}`, ola)).length, 0, t);
  const [e] = i2026(p(`Det skjedde i 1931. En oktoberkveld i 1932 gikk Ola på ski over taket. Naboene klappet. ${FYLL}`, ola));
  assert.deepEqual([e.aar, e.tittel, e.tekst], [1932, 'En oktoberkveld i 1932 gikk Ola på ski over taket.', 'Naboene klappet.']);
  assert.equal(i2026(p(`I 1924 bygde Ola og broren et naust, og de brukte bare hammer.${FYLL}`, ola)).length, 1);
});
test('ord som ser ut som hendelser, men ikke er det', () => {
  for (const t of ['Han ble døpt 9. april 1899.', 'Han reiste 9. april 1899.', 'I 1901 giftet han seg med lensmannsdatteren.', 'I 1905 sto han i avisa under en spalte om Amerika.', 'I 1894, noen år før krigen, flyttet han til byen.',
    'I 1907 omkom broren hans på havet, og han arvet båten.', 'Fire husmenn omkom i 1908.', 'I 1902 kjøpte han en hest.']) assert.equal(i2026(p(t)).length, 0, t);
  assert.equal(i2026(p('9. april 1940 sto han på vakt.'))[0].slag, 'krig');
  assert.equal(i2026(p('I 1903 reiste han til Amerika.'))[0].slag, 'utvandring');
});
test('høyst tre i hvert tiår, og samme hendelse én gang', () => {
  const e = (id, aar, slag, vekt) => ({ id, aar, slag, vekt, tittel: id + aar });
  const t = velgHoydepunkter([e('a', 1940, 'krig', 9), e('b', 1940, 'krig', 8), e('c', 1941, 'brann', 7), e('d', 1949, 'gard', 6), e('f', 1945, 'annet', 5)]);
  assert.deepEqual(t.get(1940).map((x) => x.id), ['a', 'c', 'd']);
});
