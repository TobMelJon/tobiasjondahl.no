// Kjør: node --test slektstre/test/*.test.mjs. Alle personer er oppdiktede.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
globalThis.addEventListener ??= () => {}; // sider.js lytter etter tilbakeknappen
const { delSteder, lesSted } = await import('../js/steder.js');
const { brett } = await import('../js/sok.js');
const { kule, utsyn, plasser, samleBobler, tallBredde, tallTekst } = await import('../js/kart.js');

const sted = (navn, ...ider) => ({ id: brett(navn), navn, personer: new Map(ider.map((i) => [i, {}])) });
const les = (fil) => readFileSync(new URL(fil, import.meta.url));

test('flere steder i samme felt', () => {
  assert.deepEqual(delSteder('Kvam; senere Stord').flatMap(lesSted), ['Kvam', 'Stord']);
  assert.deepEqual(delSteder('Bakken, Voss;Seinere Bergen; '), ['Bakken, Voss', 'Bergen']);
  assert.deepEqual(delSteder('Siljan'), ['Siljan']);
  assert.deepEqual(delSteder(null), []);
});
test('navn på samme punkt blir ett, og ingen telles to ganger', () => {
  const { punkter, uten } = plasser([sted('Åsnes', 'a', 'b'), sted('Aasnes', 'b', 'c'), sted('Eksempelnes', 'd')], { Åsnes: [60.61, 12.01, 'omtrent'], Aasnes: [60.61, 12.01, 'omtrent'] });
  assert.equal(punkter.length, 1);
  assert.equal(punkter[0].ider.size, 3);
  assert.equal(punkter[0].omtrent, true);
  assert.deepEqual(uten.map((s) => s.navn), ['Eksempelnes']);
});
test('bobler oppå hverandre samles, og de andre får stå', () => {
  const p = (x, y, ...ider) => ({ x, y, ider: new Set(ider) });
  const b = samleBobler([p(0, 0, 1, 2, 3), p(8, 0, 3, 4), p(200, 0, 5)], 4, () => 10);
  assert.deepEqual(b.map((x) => x.ider.size), [4, 1]);
  assert.equal(b[0].punkter.length, 2);
});
test('kula er sett rett ovenfra', () => {
  const se = utsyn({ b: 60, l: 5 });
  const [x, y, z] = se(...kule(60, 5));
  assert.ok(Math.abs(x) < 1e-9 && Math.abs(y) < 1e-9 && Math.abs(z - 1) < 1e-9);
  assert.ok(se(...kule(60, 6))[0] > 0, 'øst er til høyre');
  assert.ok(se(...kule(61, 5))[1] < 0, 'nord er opp');
  assert.ok(se(...kule(-60, -175))[2] < 0, 'baksiden er bak');
});
test('kystlinjen er liten nok, og øyene er med', () => {
  const fil = les('../kart/kyst.json');
  assert.ok(gzipSync(fil).length < 200000);
  const { skala, flater } = JSON.parse(fil).land;
  const inne = (b, l) => flater.filter((f) => {
    let x = 0, y = 0, ut = false; const p = []; for (let i = 0; i < f.length; i += 2) p.push([(x += f[i]) / skala, (y += f[i + 1]) / skala]);
    for (let i = 0, j = p.length - 1; i < p.length; j = i++) if (p[i][1] > b !== p[j][1] > b && l < (p[j][0] - p[i][0]) * (b - p[i][1]) / (p[j][1] - p[i][1]) + p[i][0]) ut = !ut;
    return ut;
  });
  const [bergen, askoy, sotra] = [[60.36, 5.36], [60.42, 5.19], [60.3, 5.08]].map((k) => inne(...k));
  assert.ok(bergen.length === 1 && askoy.length === 1 && sotra.length === 1);
  assert.equal(new Set([bergen[0], askoy[0], sotra[0]]).size, 3, 'Askøy og Sotra er øyer for seg');
});

test('tall som tegnes på kartet, har like brede sifre', () => {
  // Et lerret med en skrift der sifrene er ulike brede: 1 er smalest. Alt annet er 7 bredt.
  const SIFFER = { 0: 12, 1: 6, 2: 11, 3: 11, 4: 12, 5: 11, 6: 12, 7: 9, 8: 12, 9: 12 }, bredde = (t) => [...t].reduce((s, x) => s + (SIFFER[x] ?? 7), 0);
  const lerret = (textAlign) => {
    const tegnet = [], tegn = (slag) => (t, x) => tegnet.push([slag, t, c.textAlign === 'center' ? x - bredde(t) / 2 : x]);
    const c = { textAlign, measureText: (t) => ({ width: bredde(t) }), fillText: tegn('fyll'), strokeText: tegn('kant') };
    return { c, tegnet };
  };
  // Antallet i en boble står midt i, og 11 tar like mye plass som 40
  const boble = lerret('center'); tallTekst(boble.c, '11', 100, 0);
  assert.deepEqual(boble.tegnet, [['kant', '1', 91], ['kant', '1', 103], ['fyll', '1', 91], ['fyll', '1', 103]]);
  assert.equal(boble.c.textAlign, 'center');
  assert.equal(tallBredde(boble.c, '11'), tallBredde(boble.c, '40'));
  // Stedsnavn uten tall tegnes i ett stykke, der de sto før
  const navn = lerret('start'); tallTekst(navn.c, 'Bergen m.fl.', 10, 0);
  assert.deepEqual(navn.tegnet, [['kant', 'Bergen m.fl.', 10], ['fyll', 'Bergen m.fl.', 10]]);
  assert.equal(tallBredde(navn.c, 'Bergen'), 42);
});

test('kartet tegner all tekst gjennom tallTekst', () => {
  const kode = readFileSync(new URL('../js/kart.js', import.meta.url), 'utf8');
  assert.deepEqual(kode.match(/\.(fillText|strokeText)\(/g), null, 'ingen tekst tegnes rett på lerretet');
  assert.ok(kode.match(/tallTekst\(c, /g).length >= 3, 'antallet i boblene og stedsnavnene');
});
