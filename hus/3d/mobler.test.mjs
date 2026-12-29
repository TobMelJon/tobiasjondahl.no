// Eksempelmøblene og rom.mobler. Kjør: node hus/3d/mobler.test.mjs. Bare oppdiktede hus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { moblerEtasje } from './mobler.js';
import { lesHus, inni, naermest } from './modell.js';
import { eksempelhus } from './eksempelhus.js';
import { demoData } from '../js/demo-data.js';

const kopi = (x) => JSON.parse(JSON.stringify(x));
const alle = (D) => { const H = lesHus(D); return H.etasjer.flatMap((e) => moblerEtasje(H, e)); };
const kort = (l) => l.map((q) => `${q.rom.navn}:${q.id} ${q.x},${q.y},${q.vinkel}`);
const flater = (l) => l.map((q) => q.flate);
const avstand = (a, b) => Math.max(...a.map((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1])));
const hus = (navn, plan, mobler) => ({ meta: {}, rom: { r: { navn, etasje: '1. etasje', plan: { x: 0, y: 0, ...plan }, ...(mobler === undefined ? {} : { mobler }) } } });
const ett = (l, id) => l.find((q) => q.id === id);
const inne = (q) => q.flate.every((p) => inni(q.rom.form, ...p) || naermest(q.rom.form, ...p).d <= 0.031);
/* Overlapper to flater? Prøvd i et rutenett, uavhengig av regningen i mobler.js */
const oppaa = (a, b) => { for (let i = 1; i < 20; i++) for (let j = 1; j < 20; j++) { const [p, q, , s] = a, x = p[0] + (q[0] - p[0]) * i / 20 + (s[0] - p[0]) * j / 20, y = p[1] + (q[1] - p[1]) * i / 20 + (s[1] - p[1]) * j / 20; if (inni(b, x, y) && naermest(b, x, y).d > 0.01) return true; } return false; };

/* Skrevet av før feltet fantes: plassene skal være de samme */
const FASIT = [
  'Gang:skoskap 0.1808,0.0209,0',
  'Hybel:seng 0.2364,0.5,270',
  'Hybel:klesskap 0.9284,0.8083,90',
  'Hybel:kommode 0.0545,0.8917,270',
  'Hybelbad:dusj 0.1068,0.1788,0',
  'Hybelbad:servant 0.9443,0.1808,90',
  'Hybelbad:toalett 0.9216,0.9154,90',
  'Kjellerstue:sofa 0.2536,0.5,270',
  'Kjellerstue:tv-benk 0.9464,0.3391,90',
  'Kjellerstue:plante 0.0643,0.0576,0',
  'Vaskerom:vaskemaskiner 0.2286,0.1161,0',
  'Vaskerom:benk 0.7786,0.8875,180',
  'WC:toalett 0.1571,0.1232,0',
  'WC:servant 0.8607,0.0964,90',
  'Bad:dusj 0.7957,0.8632,180',
  'Bad:servant 0.2043,0.0721,0',
  'Bad:toalett 0.85,0.0647,90',
  'Kjøkken:kjøkkenbenk 0.0956,0.5308,270',
  'Kontor:pult 0.7429,0.2476,90',
  'Kontor:hylle 0.7762,0.9167,180',
  'Soverom:seng 0.5165,0.6941,180',
  'Soverom:kommode 0.1182,0.0706,0',
  'Stue:sofa 0.1566,0.5151,270',
  'Stue:tv-benk 0.9669,0.6792,90',
  'Stue:spisebord 0.5221,0.5469,180',
  'Stue:plante 0.0397,0.9448,180',
  'Trappegang:skoskap 0.1382,0.0431,0',
  'Walk-in:klesskap 0.8857,0.6,90',
  'Bod:hylle 0.2067,0.0478,0',
  'Hybel:seng 0.74,0.4908,90',
  'Hybel:klesskap 0.77,0.0394,0',
  'Hybel:kommode 0.13,0.03,0',
  'Kjellergang:skoskap 0.9742,0.1343,90',
  'Vaskerom:vaskemaskiner 0.2133,0.0722,0',
  'Vaskerom:benk 0.895,0.1378,90',
  'Bad:dusj 0.1343,0.093,0',
  'Bad:servant 0.93,0.094,90',
  'Bad:toalett 0.9371,0.931,180',
  'Gang:skoskap 0.938,0.1343,90',
  'Kjøkken:kjøkkenbenk 0.9188,0.5657,90',
  'Kjøkken:spisebord 0.3875,0.4071,0',
  'Stue:sofa 0.1065,0.516,270',
  'Stue:tv-benk 0.9775,0.5156,90',
  'Stue:spisebord 0.645,0.6833,180',
  'Stue:plante 0.027,0.9411,180',
  'Gang oppe:skoskap 0.188,0.0194,0',
  'Gjesterom:seng 0.7029,0.5,90',
  'Gjesterom:kommode 0.1486,0.06,0',
  'Kontor:pult 0.2057,0.1538,0',
  'Kontor:hylle 0.95,0.1175,90',
  'Soverom lite:seng 0.5,0.26,0',
  'Soverom lite:kommode 0.13,0.06,0',
  'Soverom stort:seng 0.5,0.26,0',
  'Soverom stort:klesskap 0.23,0.9213,180',
  'Soverom stort:kommode 0.13,0.06,0'
];

test('uten feltet står alt nøyaktig som før', () => {
  assert.deepEqual([...kort(alle(eksempelhus)), ...kort(alle(demoData()))], FASIT);
  assert.ok(alle(eksempelhus).every((q) => q.flyttet === false));
});
test('tom liste og søppel i feltet gir det samme som uten', () => {
  const foer = flater(alle(hus('Soverom', { b: 5, d: 4 })));
  for (const m of [[], null, 'tull', { id: 'seng' }, [null, 3, {}, { id: 'badestamp', x: 0.5, y: 0.5 }, { id: 'seng', x: 'a', y: 0.5 }, { id: 'seng', x: NaN, y: 0.5 }, { id: 'seng', x: 1.4, y: 0.5 }, { id: 'seng', x: 0.5, y: 0.5, vinkel: '90' }, { id: 'seng' }, { id: 'seng', borte: 'ja' }]]) assert.deepEqual(flater(alle(hus('Soverom', { b: 5, d: 4 }, m))), foer);
});
test('id-ene er ulike i hvert rom og de samme når noe er flyttet eller borte', () => {
  for (const D of [eksempelhus, demoData()]) { const l = alle(D).map((q) => q.rom.id + '/' + q.id); assert.equal(new Set(l).size, l.length); }
  const id = (m) => alle(hus('Soverom', { b: 5, d: 4 }, m)).map((q) => q.id);
  assert.deepEqual(id(), ['seng', 'klesskap', 'kommode']);
  assert.deepEqual(id([{ id: 'klesskap', borte: true }]), ['seng', 'kommode']);
  assert.deepEqual(id([{ id: 'kommode', x: 0.5, y: 0.9, vinkel: 180 }]), ['seng', 'klesskap', 'kommode']);
});
test('x, y og vinkel som leses ut, gir samme plass når de skrives inn', () => {
  for (const kilde of [eksempelhus, demoData()]) {
    const D = kopi(kilde), foer = alle(D); for (const q of foer) (D.rom[q.rom.id].mobler ||= []).push({ id: q.id, x: q.x, y: q.y, vinkel: q.vinkel });
    const etter = alle(D); assert.equal(etter.length, foer.length); etter.forEach((q, i) => { assert.equal(q.id, foer[i].id); assert.ok(q.flyttet); assert.ok(avstand(q.flate, foer[i].flate) < 0.005); });
  }
});
test('0 grader har ryggen mot øvre kant, og vinkelen øker med klokka', () => {
  const s = (vinkel) => { const o = ett(alle(hus('Soverom', { b: 5, d: 5 }, [{ id: 'seng', x: 0.5, y: 0.5, vinkel }])), 'seng').sted; return [Math.round(o.nx) + 0, Math.round(o.ny) + 0]; };
  assert.deepEqual([0, 90, 180, 270, -90, 450].map(s), [[0, 1], [-1, 0], [0, -1], [1, 0], [1, 0], [-1, 0]]);
});
test('de andre blir stående, og viker bare for det som er flyttet', () => {
  const plan = { b: 5, d: 4 }, foer = alle(hus('Soverom', plan)), skap = ett(foer, 'klesskap');
  const etter = alle(hus('Soverom', plan, [{ id: 'kommode', x: skap.x, y: skap.y, vinkel: skap.vinkel }]));
  assert.deepEqual(ett(etter, 'seng').flate, ett(foer, 'seng').flate); assert.ok(ett(etter, 'kommode').flyttet);
  for (const a of etter) for (const b of etter) if (a !== b) assert.ok(!oppaa(a.flate, b.flate), `${a.id} står oppå ${b.id}`);
  assert.ok(avstand(ett(etter, 'kommode').flate, ett(foer, 'kommode').flate) > 0.5);
});
test('et flyttet møbel holdes inne når rommet blir mindre, også i et rom med hjørne', () => {
  const m = [{ id: 'seng', x: 0.95, y: 0.95, vinkel: 30 }, { id: 'klesskap', x: 0.02, y: 0.9, vinkel: 270 }];
  for (const [b, d] of [[6, 5], [4, 4], [3.4, 3.2], [3, 3], [2.6, 2.4]]) { const l = alle(hus('Soverom', { b, d }, m)); assert.ok(ett(l, 'seng'), `sengen mangler i ${b} x ${d}`); for (const q of l) assert.ok(inne(q), `${q.id} stikker ut i ${b} x ${d}`); }
  const D = kopi(eksempelhus), med = alle(D); for (const r of Object.values(D.rom)) if (r.plan) { const l = med.filter((q) => D.rom[q.rom.id] === r); r.mobler = l.map((q) => ({ id: q.id, x: 1, y: 1, vinkel: q.vinkel })); }
  for (const q of alle(D)) assert.ok(inne(q), `${q.rom.navn}: ${q.id} stikker ut`);
});
