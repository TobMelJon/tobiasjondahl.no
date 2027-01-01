// Tall som tegnes på et lerret (antallet i et merke i 3D, teksten i bildet som lagres) skal ha like brede sifre.
// Kjør: node --test hus/test/tall.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { tallBredde, tallTekst } from '../3d/tall.js';

// Et lerret med en skrift der sifrene er ulike brede, slik de er i de fleste skrifter: 1 er smalest og 0 bredest. Alt annet er 7 bredt.
const SIFFER = { 0: 12, 1: 6, 2: 11, 3: 11, 4: 12, 5: 11, 6: 12, 7: 9, 8: 12, 9: 12 };
const bredde = (t) => [...t].reduce((s, x) => s + (SIFFER[x] ?? 7), 0);
function lerret(textAlign = 'left') {
  const tegnet = [], lag = []; let tx = 0, sx = 1;
  const tegn = (slag) => (t, x) => { const b = bredde(t) * sx, midt = tx + x * sx; tegnet.push({ slag, t, fra: c.textAlign === 'center' ? midt - b / 2 : c.textAlign === 'right' ? midt - b : midt, b }); };
  const c = {
    textAlign, measureText: (t) => ({ width: bredde(t) }), fillText: tegn('fyll'), strokeText: tegn('strek'),
    save: () => lag.push([tx, sx, c.textAlign]), restore: () => { [tx, sx, c.textAlign] = lag.pop(); },
    translate: (x) => { tx += x * sx; }, scale: (k) => { sx *= k; },
  };
  return { c, tegnet };
}
const fyll = (l) => l.tegnet.filter((x) => x.slag === 'fyll');

test('hvert siffer får like bred plass, og står midt i plassen sin', () => {
  const l = lerret(); tallTekst(l.c, '1017', 100, 0);
  assert.deepEqual(fyll(l).map((x) => x.t), ['1', '0', '1', '7']);
  // plassen er 12 bred (det bredeste sifferet): 1 er 6 bred og står 3 inn, 7 er 9 bred og står 1,5 inn
  assert.deepEqual(fyll(l).map((x) => x.fra), [103, 112, 127, 137.5]);
  assert.equal(tallBredde(l.c, '1017'), 48);
  assert.equal(tallBredde(l.c, '1111'), tallBredde(l.c, '0000'), 'like mange sifre er like langt');
});

test('tallet holder seg midtstilt eller høyrestilt slik lerretet er stilt inn', () => {
  const midt = lerret('center'); tallTekst(midt.c, '11', 0, 0);
  assert.deepEqual(fyll(midt).map((x) => [x.fra, x.fra + x.b]), [[-9, -3], [3, 9]], 'to ett-tall står like langt fra midten');
  assert.equal(midt.c.textAlign, 'center', 'lerretet står som før');
  const hoyre = lerret('right'); tallTekst(hoyre.c, '71', 50, 0);
  assert.deepEqual(fyll(hoyre).map((x) => x.fra), [27.5, 41], 'hele tallet slutter der det ble bedt om');
});

test('bokstaver holdes sammen, bare sifrene deles opp', () => {
  const l = lerret(); tallTekst(l.c, 'Stue 12,5 m²', 0, 0);
  assert.deepEqual(fyll(l).map((x) => x.t), ['Stue ', '1', '2', ',', '5', ' m²']);
  const uten = lerret('center'); tallTekst(uten.c, 'Kjøkken', 40, 0);
  assert.deepEqual(fyll(uten), [{ slag: 'fyll', t: 'Kjøkken', fra: 40 - 49 / 2, b: 49 }], 'tekst uten tall tegnes i ett, på samme sted som før');
});

test('kanten tegnes først, og teksten klemmes sammen når den er for bred', () => {
  const l = lerret('center'); tallTekst(l.c, '10', 0, 0, { strek: true, maks: 12 });
  assert.deepEqual(l.tegnet.map((x) => x.slag), ['strek', 'strek', 'fyll', 'fyll']);
  // 24 bredt klemmes til 12: hvert siffer får 6
  assert.deepEqual(fyll(l).map((x) => [x.fra, x.b]), [[-4.5, 3], [0, 6]]);
  const ok = lerret('center'); tallTekst(ok.c, '10', 0, 0, { maks: 30 });
  assert.deepEqual(fyll(ok).map((x) => x.b), [6, 12], 'får den plass, klemmes den ikke');
});

test('all tekst som kan inneholde tall, tegnes på lerretet gjennom tallTekst', () => {
  const HUS = fileURLToPath(new URL('../', import.meta.url)), funn = [];
  const filer = readdirSync(HUS, { recursive: true }).map((f) => f.replaceAll('\\', '/')).filter((f) => f.endsWith('.js') && !/(^|\/)(vendor|test|node_modules)\//.test(f));
  assert.ok(filer.includes('3d/merker.js') && filer.includes('3d/bildefil.js'));
  for (const f of filer) {
    // forslag 2 tegner med sin egen skrift, og den har like brede sifre i selve skriftfila (se forside/test/tall.test.mjs)
    if (f === 'forslag/2/side.js') continue;
    for (const [treff, , tekst] of readFileSync(HUS + f, 'utf8').matchAll(/\.(fillText|strokeText)\(\s*([^,)]*)/g))
      if (!/^(['"`])[^\d'"`$]*\1$/.test(tekst.trim())) funn.push(`${f}: ${treff}`); // en fast tekst uten sifre er greit
  }
  assert.deepEqual(funn, []);
});
