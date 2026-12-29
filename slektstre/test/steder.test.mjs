// Kjør: node --test slektstre/test/*.test.mjs. Alle navn og steder er oppdiktede eksempler eller vanlige stedsnavn.
import test from 'node:test';
import assert from 'node:assert/strict';
globalThis.addEventListener ??= () => {}; // sider.js lytter etter tilbakeknappen
const { lesSted } = await import('../js/steder.js');

test('fra det store til det lille', () => {
  assert.deepEqual(lesSted('Bakken, Voss (Vossestrand), Hordaland'), ['Voss', 'Vossestrand', 'Bakken']);
  assert.deepEqual(lesSted('Kirkenes'), ['Kirkenes']);
  assert.deepEqual(lesSted(''), []);
});
test('sykehus og kirker ligger i en by', () => {
  assert.equal(lesSted('Haukeland')[0], 'Bergen');
  assert.equal(lesSted('Haukeland sykehus')[0], 'Bergen');
  assert.deepEqual(lesSted('Haukeland universitetssjukehus, Bergen'), ['Bergen', 'Haukeland universitetssjukehus']);
  assert.deepEqual(lesSted('Bergen, Haukeland sykehus'), ['Bergen', 'Haukeland sykehus']);
  assert.deepEqual(lesSted('Voss sjukehus'), ['Voss', 'Voss sjukehus']);
  assert.deepEqual(lesSted('Fana kyrkje'), ['Fana', 'Fana kyrkje']);
  assert.equal(lesSted('Sykehuset i Molde')[0], 'Molde');
  assert.deepEqual(lesSted('Sykehuset'), ['Sykehuset']);
});
test('en gård med samme navn i en annen bygd blir der', () => {
  assert.equal(lesSted('Haukeland, Samnanger')[0], 'Samnanger');
});
