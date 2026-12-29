// node --test slektstre/test/liv-ukjent.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { livUkjent, livTekst, utenLivSetning } from '../js/person.js';
import { merkedagTekst } from '../js/historier.js';

const p = (historie, mer = {}) => ({ id: 'a', navn: 'Randi Eksempel', fornavn: 'Randi', fodt: '1950', historie, ...mer });
const SETNING = 'Vi vet ikke om Randi lever i dag.';

test('setningen gjør at alderen ikke vises, og at siden sier at det er ukjent', () => {
  assert.equal(livUkjent(p(SETNING)), true); assert.equal(livUkjent(p(`Randi var telefonist.^[Bok, s. 3.] ${SETNING}`)), true);
  assert.equal(livUkjent(p('Me veit ikkje om Randi lever i dag.')), true);
  assert.equal(livTekst(p(SETNING)), 'Født 1950, ukjent om personen lever');
  assert.match(livTekst(p('Randi var telefonist.')), /^Født 1950 \(.*år\)$/);
});

test('dødsdato, avkrysset død, egen bruker eller annen tekst slår av merket', () => {
  for (const x of [p(SETNING, { dod: '2001' }), p(SETNING, { erDod: true }), p(SETNING, { brukerId: 'b' }), p(''), p(null), p('Vi vet ikke om dette stemmer. Randi lever i Bergen.')]) assert.equal(livUkjent(x), false, JSON.stringify(x));
  assert.equal(livTekst(p(SETNING, { dod: '2001' })), livTekst(p('', { dod: '2001' })));
});

test('merkedager gratulerer ikke en som kanskje er død', () => {
  const m = { type: 'fodt', ider: ['a'], antall: 90 };
  assert.equal(merkedagTekst(m, new Map([['a', p(SETNING)]])), 'ble født for 90 år siden'); assert.equal(merkedagTekst(m, new Map([['a', p('')]])), 'fyller 90 år');
});

test('utdraget gjentar ikke setningen', () => {
  assert.equal(utenLivSetning(SETNING), ''); assert.equal(utenLivSetning(`Randi var telefonist. ${SETNING}`), 'Randi var telefonist.'); assert.equal(utenLivSetning(''), '');
});
