// node --test slektstre/test/historier.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { finnHistorier, sokHistorier } from '../js/historier.js';

const p = (historie) => ({ id: 'a', navn: 'Kari Eksempel', fornavn: 'Kari', historie });

test('bildetekster blir ikke med i utdraget, verken i innledningen eller i kapitlene', () => {
  const [x] = finnHistorier([p('Hei der.\n\n{{bilde: b1 | Setra om sommeren}}\n\nMer tekst.\n\n## Kapittel\n\n{{bilde: b2 | bred | Bussen}}\n\nDen sto fast.')]);
  assert.equal(x.tekst, 'Hei der. Mer tekst.');
  assert.equal(x.kapitler[0].tekst, 'Den sto fast.');
});

test('et kapittel med bare bilder er ikke noe å lese', () => {
  assert.deepEqual(finnHistorier([p('## Bilder\n\n{{bilde: b1 | Setra}}')]), []);
});

test('lister og vanlig tekst er med som før', () => {
  const [x] = finnHistorier([p('## Vinteren\n\nEn _lang_ vinter.\n\n- To døgn\n- Tolv spann')]);
  assert.equal(x.kapitler[0].tekst, 'En lang vinter. To døgn Tolv spann');
  assert.equal(sokHistorier([x], new Map([['a', p('')]]), 'spann').length, 1);
});
