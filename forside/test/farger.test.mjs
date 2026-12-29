// Fargene i formene skal være som i skyen: myke, mest fersken, rosa og lilla, med litt blått, og ingen regnbue. Pekeren skal bare dreie dem litt. Kjøres med: node --test forside/test/farger.test.mjs
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { start } from './nettleser.mjs';

let N; before(async () => { N = await start(); }); after(() => N.slutt());
const NAVN = ['is', 'mint', 'lys gul', 'gul', 'oransje', 'rosa', 'lilla'];
// Fargetonene i grader, fra DYPE (dag) og NATT.perle (natt) i tegner-dogn.js
const TONER = { 12: [212, 175, 40, 33, 17, 344, 283], 22: [207, 171, 38, 29, 3, 329, 264] };
const FORMER = { treet: 1, huset: 2, avtrykket: 3, kontakt: 4 }, BLAATT = .04;

/** Hvilken av de sju fargene hvert punkt ligner mest på (-1 er papir, blekk og bokstaver), og hvor mettede de er */
const klasser = async (s, png, toner) => s.evaluate(async ([b64, toner]) => {
    const b = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob()), l = new OffscreenCanvas(b.width, b.height), c = l.getContext('2d'); c.drawImage(b, 0, 0);
    const d = c.getImageData(0, 0, b.width, b.height).data, ut = []; let met = 0, ant = 0;
    for (let i = 0; i < d.length; i += 4) {
        const [r, g, bl] = [d[i], d[i + 1], d[i + 2]], mx = Math.max(r, g, bl), mn = Math.min(r, g, bl), k = mx - mn;
        if (k < 44) { ut.push(-1); continue; }
        met += k / mx; ant++;
        const h = 60 * (mx === r ? ((g - bl) / k + 6) % 6 : mx === g ? (bl - r) / k + 2 : (r - g) / k + 4), av = toner.map(t => { const x = Math.abs(h - t); return Math.min(x, 360 - x); });
        ut.push(av.indexOf(Math.min(...av)));
    }
    return { k: ut, metning: met / ant };
}, [png.toString('base64'), toner]);

for (const [W, H] of [[1440, 900], [390, 844]]) for (const kl of [12, 22]) test(`${W} x ${H}, klokka ${kl}`, async () => {
    const s = await N.nettleser.newPage({ viewport: { width: W, height: H } });
    await s.goto(`${N.rot}/?skarp&kl=${kl}`); await s.waitForSelector('.levende');
    const tall = [];
    for (const [form, nr] of Object.entries(FORMER)) {
        await s.evaluate(nr => { const h = document.querySelector('.navn').offsetHeight, d = document.querySelectorAll('.prosjekt')[nr - 1]; scrollTo({ top: d.offsetTop + d.offsetHeight - h * 1.35 + 2, behavior: 'instant' }); }, nr);
        await s.evaluate(() => document.documentElement.dispatchEvent(new PointerEvent('pointerleave')));
        await s.waitForTimeout(2600);
        let uten;
        for (const [hvor, p] of [['uten peker'], ['venstre', [.2, .3]], ['midten', [.5, .45]], ['høyre', [.8, .6]]]) {
            if (p) { await s.mouse.move(W * p[0], H * p[1], { steps: 3 }); await s.waitForTimeout(1300); }
            const { k, metning } = await klasser(s, await s.screenshot(), TONER[kl]), n = NAVN.map((_, j) => k.filter(x => x === j).length), sum = n.reduce((a, b) => a + b);
            const deler = n.map(x => x / sum), varm = deler[3] + deler[4] + deler[5] + deler[6], tekst = `${form}, ${hvor}: metning ${metning.toFixed(2)}, ` + NAVN.map((x, j) => `${x} ${(deler[j] * 100).toFixed(0)} %`).join(', ');
            console.log(tekst);
            if (nr > 2 && !p) tall.push(deler[0]);
            assert.ok(metning < .62, `For sterke farger. ${tekst}`);
            assert.ok(deler[1] + deler[2] < .3, `For mye grønt og gult. ${tekst}`);
            assert.ok(varm > .4, `For lite fersken, rosa og lilla. ${tekst}`);
            if (!uten) uten = k; else if (nr > 2) { // treet og huset dreier seg etter pekeren, så der kan ikke punktene sammenlignes
                let felles = 0, langt = 0; k.forEach((x, i) => { if (x < 0 || uten[i] < 0) return; felles++; const d = Math.abs(x - uten[i]); if (Math.min(d, 7 - d) > 1) langt++; });
                assert.ok(langt / felles < .15, `Pekeren flytter fargene for mye: ${(langt / felles * 100).toFixed(1)} % av punktene. ${tekst}`);
            }
        }
    }
    assert.ok(Math.min(...tall) > BLAATT, `Blåfargen er borte i avtrykket eller i «kontakt»: ${tall}`);
    await s.close();
});
