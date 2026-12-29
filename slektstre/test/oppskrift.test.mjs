// Kjør: node --test slektstre/test/*.test.mjs. Eksempelet folk kopierer, må virke, og teksten må nevne alle feltene.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { lesImport, byggPlan, IMPORTFELT } from '../js/import.js';
import { byggSlekt } from '../js/relasjoner.js';
import { fyllUt } from '../js/person.js';

const tekst = readFileSync(new URL('../oppskrift/oppskrift.txt', import.meta.url), 'utf8');
const eksempel = tekst.slice(tekst.indexOf('\n{\n') + 1, tekst.indexOf('\n}\n') + 2);

test('eksempelet i oppskriften leses uten advarsler', () => {
  const r = lesImport(eksempel);
  assert.equal(r.feil, undefined);
  assert.deepEqual(r.advarsler, []);
  assert.deepEqual([r.personer.length, r.koblinger.length, r.vedlegg.length], [3, 3, 1]);
});
test('eksempelet kan legges inn i et tre der Kari finnes', () => {
  const slekt = byggSlekt([fyllUt({ id: 'k', fornavn: 'Kari', etternavn: 'Hansen', fodt: '1945' })], []);
  const plan = byggPlan(slekt, lesImport(eksempel), { maal: new Map(), vedlegg: [] });
  assert.equal(plan.uklare.length, 0);
  assert.deepEqual(plan.personer.map((p) => p.maal), ['k', 'ny', 'ny']);
  assert.equal(plan.koblinger.filter((k) => k.status === 'feil').length, 0);
});
test('oppskriften nevner alle feltene en person kan ha', () => {
  const under = tekst.slice(tekst.indexOf('\nPERSONER\n'), tekst.indexOf('\nKOBLINGER\n'));
  for (const f of [...IMPORTFELT, 'historie', 'kilder', 'finn', 'rett', 'id', 'ref']) assert.match(under, new RegExp(`\\b${f}\\b`), f);
});
