// Åpningen på forsiden: ingen tråd får begynne, slutte eller bli borte inne på skjermen. Kjøres med: node --test forside/test/aapning.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const kode = readFileSync(new URL('../former.js', import.meta.url), 'utf8');
const { FORMER, FELT, SLOR } = new Function(kode + '; return { FORMER, FELT, SLOR };')();
const VINDUER = [[1905, 870], [1440, 900], [1280, 600], [1920, 1080], [2560, 1200], [3440, 1300], [1024, 768], [820, 1180], [844, 390], [390, 844], [320, 568]];

test('slørene deler alle trådene mellom seg', () => {
    assert.equal(SLOR[0][0], 0); assert.equal(SLOR.at(-1)[1], 128);
    SLOR.slice(1).forEach((s, i) => assert.equal(s[0], SLOR[i][1]));
});

for (const [W, H] of VINDUER) test(`${W} x ${H}`, () => {
    const N = 128, M = W < 700 ? 72 : 104, ut = new Float32Array(N * M * FELT), form = FORMER.baand(N, M, W, H, W < H * .85, H * .56);
    for (let tid = 0; tid < 1800; tid += 7.3) {
        form.gjor(ut, tid);
        for (let i = 0; i < N; i++) {
            const a = i * M * FELT, b = a + (M - 1) * FELT;
            assert.ok(ut[a] < -20 && ut[b] > W + 20, `tråd ${i} har en ende på skjermen ved tid ${tid}: ${ut[a]} til ${ut[b]}`);
            for (let k = 0; k < M; k++) assert.ok(ut[a + k * FELT + 4] > .2, `tråd ${i} blir borte ved punkt ${k}, tid ${tid}`);
        }
    }
});
