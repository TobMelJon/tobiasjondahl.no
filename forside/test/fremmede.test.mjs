// Ingen side på nettstedet skal hente skript eller stilark fra andre nettsteder. Slektstreet og huset holder innloggingen i nettleseren,
// og et skript utenfra ville kunne lese den. Kjøres med: node --test forside/test/fremmede.test.mjs
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { start } from './nettleser.mjs';

const ROT = fileURLToPath(new URL('../../', import.meta.url));
const filer = readdirSync(ROT, { recursive: true }).map(f => f.replaceAll('\\', '/')).filter(f => !/(^|\/)(\.git|node_modules)\//.test(f));
const les = f => readFileSync(ROT + f, 'utf8');
const utenfra = adr => /^(https?:)?\/\//i.test(adr.trim()) && !/^(https?:)?\/\/tobiasjondahl\.no(\/|$)/i.test(adr.trim());

test('ingen side henter skript eller stilark utenfra', () => {
    const funn = [];
    for (const f of filer.filter(f => f.endsWith('.html'))) {
        const html = les(f).replace(/<!--[\s\S]*?-->/g, ''); // det som står i en kommentar, lastes ikke
        for (const [, adr] of html.matchAll(/<script\b[^>]*?\bsrc\s*=\s*["']?([^"'\s>]+)/gi)) if (utenfra(adr)) funn.push(`${f}: skript ${adr}`);
        for (const [lenke] of html.matchAll(/<link\b[^>]*>/gi)) {
            const rel = (lenke.match(/\brel\s*=\s*["']?([^"'>]+)/i) || [])[1] || '', adr = (lenke.match(/\bhref\s*=\s*["']?([^"'\s>]+)/i) || [])[1] || '';
            if (/stylesheet|preload|modulepreload/i.test(rel) && utenfra(adr)) funn.push(`${f}: ${rel} ${adr}`);
        }
    }
    // Skript kan også hente andre skript, og stilark kan hente stilark og skrifter
    for (const f of filer.filter(f => /\.(js|mjs)$/.test(f) && !/(^|\/)(vendor|test)\//.test(f) && !f.endsWith('.test.mjs')))
        for (const [treff] of les(f).matchAll(/(?:\bimport\s*\(?|\bfrom|\bimportScripts\s*\()\s*["'`](?:https?:)?\/\/[^"'`]*/g)) funn.push(`${f}: ${treff}`);
    for (const f of filer.filter(f => f.endsWith('.css')))
        for (const [treff, adr] of les(f).matchAll(/(?:@import\s+(?:url\(\s*)?|url\(\s*)["']?((?:https?:)?\/\/[^"')\s]+)/gi)) if (utenfra(adr)) funn.push(`${f}: ${treff}`);
    assert.deepEqual(funn, []);
});

let N; before(async () => { N = await start(); }); after(() => N.slutt());
// Åpner siden, stopper alt som skal til andre nettsteder, og sier hva det var
const aapne = async sti => {
    const s = await N.nettleser.newPage({ viewport: { width: 1280, height: 800 } }), fremmede = [], feil = [];
    s.on('pageerror', e => feil.push(String(e)));
    await s.route(u => !u.href.startsWith(N.rot), r => { fremmede.push(`${r.request().resourceType()} ${new URL(r.request().url()).host}`); return r.abort(); });
    await s.goto(N.rot + sti, { waitUntil: 'networkidle' });
    return { s, fremmede, feil };
};

test('den gamle forsiden tegner figuren med p5 som ligger her', async () => {
    const { s, fremmede, feil } = await aapne('/arkiv/index.html');
    assert.equal(await s.evaluate(() => window.p5 && window.p5.prototype.VERSION), '1.4.0');
    assert.equal(await s.locator('canvas').count(), 1, 'figuren har fått lerretet sitt');
    assert.deepEqual([fremmede, feil], [[], []]);
    await s.close();
});

test('bildene på den gamle siden kan dras og åpnes med Panzoom som ligger her', async () => {
    const { s, fremmede, feil } = await aapne('/arkiv/about.html');
    assert.equal(await s.evaluate(() => typeof window.Panzoom), 'function');
    await s.waitForFunction(() => /translate\(-?\d/.test(document.getElementById('panContent').style.transform)); // Panzoom har midtstilt bildene
    await s.evaluate(() => document.querySelector('.panzoom-item').dispatchEvent(new MouseEvent('dblclick', { bubbles: true })));
    assert.equal(await s.evaluate(() => document.getElementById('modal').classList.contains('hidden')), false, 'dobbeltklikk åpner bildet');
    assert.deepEqual([fremmede, feil], [[], []]);
    await s.close();
});

for (const sti of ['/', '/kontakt/', '/velg/', '/slektstre/?demo', '/slektstre/oppskrift/', '/hus/?demo']) test(`${sti} henter ingenting fra andre nettsteder når den åpnes`, async () => {
    const { s, fremmede } = await aapne(sti);
    assert.deepEqual(fremmede, []);
    await s.close();
});
