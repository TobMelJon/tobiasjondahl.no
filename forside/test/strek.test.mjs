// Huset og fingeravtrykket står fritt: ingen strek går ut til kanten av skjermen, og alle trådene er med i formen. Kjøres med: node --test forside/test/strek.test.mjs
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { start } from './nettleser.mjs';

let N; before(async () => { N = await start(); }); after(() => N.slutt());

for (const [W, H] of [[1440, 900], [390, 844]]) test(`${W} x ${H}`, async () => {
    const s = await N.nettleser.newPage({ viewport: { width: W, height: H } });
    await s.goto(`${N.rot}/?skarp&kl=12`); await s.waitForSelector('.levende');
    for (const [navn, nr] of [['huset', 2], ['avtrykket', 3]]) {
        await s.evaluate(nr => { const h = document.querySelector('.navn').offsetHeight, d = document.querySelectorAll('.prosjekt')[nr - 1]; scrollTo({ top: d.offsetTop + d.offsetHeight - h * 1.35 + 2, behavior: 'instant' }); }, nr);
        await s.waitForTimeout(2200);
        const ulike = await s.evaluate(async b64 => {
            const b = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob()), l = new OffscreenCanvas(b.width, b.height), c = l.getContext('2d'); c.drawImage(b, 0, 0);
            return [0, b.width - 4].map(x => { const d = c.getImageData(x, 60, 4, b.height - 60).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i] - d[0]) + Math.abs(d[i + 1] - d[1]) + Math.abs(d[i + 2] - d[2]) > 24) n++; return n; });
        }, (await s.screenshot()).toString('base64'));
        assert.deepEqual(ulike, [0, 0], `${navn}: noe når kanten av skjermen`);
    }
    await s.close();
});

test('kontaktsiden får trådene sine', async () => {
    const s = await N.nettleser.newPage(), feil = []; s.on('pageerror', e => feil.push(e.message));
    await s.goto(N.rot + '/kontakt/'); await s.waitForSelector('.levende'); await s.waitForTimeout(1500);
    assert.ok(await s.evaluate(() => document.getElementById('felt').width) > 0); assert.deepEqual(feil, []);
    await s.close();
});
