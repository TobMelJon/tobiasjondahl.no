// Alle tall på nettstedet skal ha like brede sifre, uansett hvilket siffer det er: da står tall rett under hverandre,
// og et tall som teller (en klokke, et antall) flytter ikke på resten når det skifter.
// Tre ting må stemme: hver side ber om det i stilarket, skriftene har slike sifre, og det som tegnes utenom vanlig tekst, ordner det selv.
// Kjøres med: node --test forside/test/tall.test.mjs
import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { start } from './nettleser.mjs';

const ROT = fileURLToPath(new URL('../../', import.meta.url));
const filer = readdirSync(ROT, { recursive: true }).map(f => f.replaceAll('\\', '/')).filter(f => !/(^|\/)(\.git|node_modules)\//.test(f));
const les = f => readFileSync(ROT + f, 'utf8');
const SIFRE = [...'0123456789'];

let N; before(async () => { N = await start(); }); after(() => N.slutt());

// Skriftfilene er bygget slik at tegnene 0–9 peker på skriftens egne tabellsifre (de som «tnum» gir), så sifrene er like brede
// også der stilarket ikke når fram, som på et lerret. Byttes en skriftfil ut med en ny fra leverandøren, må det gjøres på nytt.
test('hver skriftfil som ligger her, har like brede sifre', async () => {
    const skrifter = filer.filter(f => f.endsWith('.woff2'));
    assert.ok(skrifter.length >= 9, 'fant skriftfilene');
    const s = await N.nettleser.newPage();
    await s.goto(N.rot + '/forside/test/finnes-ikke', { waitUntil: 'commit' }).catch(() => {}); // samme opphav som skriftfilene
    const funn = await s.evaluate(async ({ skrifter, SIFRE }) => {
        const c = document.createElement('canvas').getContext('2d'), ut = { medSifre: [], feil: [] };
        for (const [i, fil] of skrifter.entries()) {
            const navn = `P${i}`; document.fonts.add(await new FontFace(navn, `url("/${encodeURI(fil)}")`, { weight: '1 1000' }).load());
            const maal = (vekt, tekst, reserve = 'monospace') => { c.font = `${vekt} 200px ${navn}, ${reserve}`; return c.measureText(tekst).width; };
            // Har fila sifre i det hele tatt? Da er bredden den samme uansett hvilken reserveskrift som står bak.
            if (Math.abs(maal(400, '0123456789', 'monospace') - maal(400, '0123456789', 'serif')) > .01) continue;
            ut.medSifre.push(fil);
            for (const vekt of [100, 300, 400, 550, 700, 900]) {
                const b = SIFRE.map(d => maal(vekt, d)), en = b[0];
                if (Math.max(...b) - Math.min(...b) > .01) { ut.feil.push(`${fil} ved vekt ${vekt}: ${b.map(x => x.toFixed(1)).join(' ')}`); continue; }
                // heller ikke to sifre ved siden av hverandre skal trekkes sammen eller skyves fra hverandre
                for (const a of SIFRE) for (const d of SIFRE) if (Math.abs(maal(vekt, a + d) - 2 * en) > .01) ut.feil.push(`${fil} ved vekt ${vekt}: «${a}${d}» er ${maal(vekt, a + d).toFixed(1)}, ikke ${(2 * en).toFixed(1)}`);
            }
        }
        return ut;
    }, { skrifter, SIFRE });
    await s.close();
    assert.deepEqual(funn.feil.slice(0, 8), []);
    // Skriftene som brukes til tall: teksten og titlene på forsiden, husforslagene og boka i slektstreet
    for (const f of ['forside/skrift/google-sans-flex.woff2', 'forside/skrift/tittel.woff2', 'hus/forslag/skrift/gabarito.woff2', 'hus/forslag/skrift/national-park.woff2', 'hus/forslag/skrift/sometype-mono.woff2', 'slektstre/bok/normal.woff2', 'slektstre/bok/italic.woff2'])
        assert.ok(funn.medSifre.includes(f), `${f} er målt`);
});

// Sidene som bare sender videre, viser ingen tall. Alle andre skal be om like brede sifre i all tekst.
const sider = filer.filter(f => f.endsWith('.html') && !/(^|\/)vendor\//.test(f));
const videre = sider.filter(f => /location\.replace\(/.test(les(f)));
const apne = [...sider.filter(f => !videre.includes(f)).map(f => '/' + f.replace(/(^|\/)index\.html$/, '$1')),
    '/slektstre/?demo', '/slektstre/?demo#/steder', '/slektstre/?demo#/tidslinje', '/slektstre/?demo&stil=ny#/tidslinje', '/slektstre/?demo&stil=bok#/tidslinje', '/slektstre/?demo&stil=arkiv', '/hus/?demo', '/hus/?demo#/nett'];

/* Ser på alt som står på siden akkurat nå: ber hvert element om like brede sifre, og er sifrene faktisk like brede i skriftene som brukes?
   Skriftene som ligger her på nettstedet, er målt grundigere i prøven over (også to sifre ved siden av hverandre). Skrifter som hører til
   maskinen, kan vi bare be om like brede sifre; noen eldre (Arial, Times) trekker likevel «11» litt sammen, og det styrer ikke en nettside. */
const sjekk = async () => {
    const uten = [], skrifter = new Map();
    for (const e of document.querySelectorAll('html, body, body *')) {
        for (const del of [null, '::before', '::after']) {
            const s = getComputedStyle(e, del);
            if (del && (s.content === 'none' || s.content === 'normal')) continue;
            if (!s.fontVariantNumeric.includes('tabular-nums')) uten.push(`<${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : ''}>${del || ''}: ${s.fontVariantNumeric}`);
            // Skriften telles med når elementet selv viser tekst: egen tekst, et felt å skrive i, eller tekst lagt til av stilarket
            const viser = del ? /["']/.test(s.content) : /^(INPUT|TEXTAREA|SELECT|OPTION)$/.test(e.tagName) || [...e.childNodes].some(b => b.nodeType === 3 && b.data.trim());
            if (!viser || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE|TITLE)$/.test(e.tagName)) continue;
            const n = [s.fontFamily, s.fontWeight, s.fontStyle, s.fontStretch, s.fontVariantNumeric, s.fontFeatureSettings, s.fontVariantCaps, s.fontVariationSettings, s.fontKerning];
            if (!skrifter.has(n.join(' | '))) skrifter.set(n.join(' | '), n);
        }
    }
    // En prøvelapp får samme skrift som elementet, og hvert siffer måles
    const lapp = document.createElement('span'); lapp.style.cssText = 'position:absolute;left:-99999px;top:0;white-space:nowrap;font-size:100px;letter-spacing:0;visibility:hidden';
    document.body.append(lapp);
    const kle = n => { ['fontFamily', 'fontWeight', 'fontStyle', 'fontStretch', null, 'fontFeatureSettings', 'fontVariantCaps', 'fontVariationSettings', 'fontKerning'].forEach((k, i) => { if (k) lapp.style[k] = n[i]; }); lapp.style.setProperty('font-variant-numeric', n[4], 'important'); };
    for (const n of skrifter.values()) { kle(n); lapp.textContent = '0123456789'; lapp.getBoundingClientRect(); }
    await document.fonts.ready;
    const ulike = [];
    for (const [navn, n] of skrifter) {
        kle(n);
        const b = [...'0123456789'].map(d => { lapp.textContent = d; return lapp.getBoundingClientRect().width; });
        if (Math.max(...b) - Math.min(...b) > .02) ulike.push(`${navn}: ${b.map(x => x.toFixed(1)).join(' ')}`);
    }
    lapp.remove();
    return { uten: uten.slice(0, 6), ulike: ulike.slice(0, 8), antall: document.querySelectorAll('body *').length, skrifter: skrifter.size };
};

for (const sti of apne) test(`${decodeURI(sti)}: all tekst ber om like brede sifre, og får det`, async () => {
    const k = await N.nettleser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 800 } }), s = await k.newPage();
    await s.route(u => !u.href.startsWith(N.rot), r => r.abort());
    await s.goto(N.rot + sti, { waitUntil: 'networkidle' });
    const r = await s.evaluate(sjekk);
    await k.close();
    assert.ok(r.antall > 3 && r.skrifter > 0, 'siden har innhold');
    assert.deepEqual(r.uten, [], 'alle elementer har font-variant-numeric: tabular-nums');
    assert.deepEqual(r.ulike, [], 'sifrene er like brede i alle skriftene siden bruker');
});

test('sidene som bare sender videre, viser ingen tall', () => {
    assert.ok(videre.length >= 3);
    for (const f of videre) assert.doesNotMatch(les(f).replace(/<script[\s\S]*?<\/script>|<[^>]*>/g, ' '), /\d/, f);
});

test('årstallet øverst på tidslinja har fortsatt store sifre, og de er like brede', async () => {
    const s = await N.nettleser.newPage({ viewport: { width: 1280, height: 800 } });
    await s.route(u => !u.href.startsWith(N.rot), r => r.abort());
    await s.goto(N.rot + '/slektstre/?demo&stil=bok#/tidslinje', { waitUntil: 'networkidle' });
    const h = s.locator('.magasin.side-innhold .tid-hode h2').first(); await h.waitFor();
    assert.equal(await h.evaluate(e => getComputedStyle(e).fontVariantNumeric), 'lining-nums tabular-nums');
    await s.close();
});

test('forsidens egen bokstavtegner gir alle sifre like bred plass', () => {
    const k = vm.createContext({ Float32Array, Int16Array, Math });
    vm.runInContext(`${les('forside/bokstaver.js')}\n${les('forside/skrift.js')}\nthis.Skrift = Skrift;`, k);
    const { Skrift } = k;
    // plassen et tegn tar mellom to l-er: lengden på «l0l» minus lengden på «ll»
    const plass = (t, w, b) => new Skrift.Ord(`l${t}l`).naturlig(w, b) - new Skrift.Ord('ll').naturlig(w, b);
    for (const [w, b] of [[850, 100], [400, 100], [100, 25], [900, 151], [850, 60], [620, 133]]) {
        const p = SIFRE.map(d => plass(d, w, b)), rute = Math.max(...p);
        assert.ok(rute - Math.min(...p) < 1e-5, `vekt ${w}, bredde ${b}: ${p.map(x => x.toFixed(4)).join(' ')}`);
        for (const d of SIFRE) { // tegningen står inne i plassen sin, omtrent midt i
            const ut = new Float32Array(20000), n = Skrift.tegnTil(ut, 0, d, w, b, 0, 0, 1); let fra = 1e9, til = -1e9;
            for (let i = 0; i < n; i += 2) { fra = Math.min(fra, ut[i]); til = Math.max(til, ut[i]); }
            assert.ok(fra > -1e-4 && til < rute + 1e-4, `«${d}» ved vekt ${w}, bredde ${b} står inne i plassen: ${fra.toFixed(3)}–${til.toFixed(3)} av ${rute.toFixed(3)}`);
            assert.ok(Math.abs(fra - (rute - til)) < .09 * Math.max(rute, .4), `«${d}» ved vekt ${w}, bredde ${b} står midt i plassen: ${fra.toFixed(3)} og ${(rute - til).toFixed(3)}`);
        }
    }
    // Bokstavene er som før: bare sifrene har fått ny plass
    assert.ok(plass('i', 850, 100) < plass('m', 850, 100) * .6, 'i er fortsatt mye smalere enn m');
    // To tall med like mange sifre fyller like mye, bortsett fra luften helt ytterst i det første og siste sifferet
    assert.ok(Math.abs(new Skrift.Ord('l111l').naturlig(850, 100) - new Skrift.Ord('l404l').naturlig(850, 100)) < 1e-5);
});

// Når sifrene er stilt til lik bredde, gir nettleseren en tom tekst for den samlede skriftverdien (getComputedStyle(x).font).
// Kode som kopierer skriften fra et element til et annet, må derfor hente delene hver for seg.
test('ingen kode leser den samlede skriftverdien fra et element', () => {
    const funn = [];
    for (const f of filer.filter(f => /\.(js|mjs|html)$/.test(f) && !/(^|\/)(vendor|test|arkiv)\//.test(f) && !f.endsWith('.test.mjs')))
        for (const [treff] of les(f).matchAll(/getComputedStyle\([^)]*\)\.font\b(?![\w-])|\.style\.font\s*=\s*[\w.]+\.font\b(?![\w-])/g)) funn.push(`${f}: ${treff}`);
    assert.deepEqual(funn, []);
});

test('kontaktsiden: hjelperen som finner hvor markøren står, har samme skrift som feltet', async () => {
    const s = await N.nettleser.newPage({ viewport: { width: 390, height: 844 } });
    await s.route(u => !u.href.startsWith(N.rot), r => r.abort());
    await s.goto(N.rot + '/kontakt/', { waitUntil: 'networkidle' });
    const felt = s.locator('input, textarea').first(); await felt.click(); await s.keyboard.type('Kari 1911');
    const r = await felt.evaluate(e => {
        const speil = [...document.body.children].find(x => x.getAttribute('aria-hidden') === 'true' && x.style.position === 'absolute' && x.style.visibility === 'hidden');
        const les = x => { const c = getComputedStyle(x); return [c.fontFamily, c.fontSize, c.fontWeight, c.fontStyle, c.lineHeight, c.fontVariantNumeric]; };
        return { felt: les(e), speil: speil && les(speil) };
    });
    await s.close();
    assert.deepEqual(r.speil, r.felt);
});

// Et bilde som er tegnet med tekst (SVG), får ikke med seg stilarket til siden det vises på. Det må be om like brede sifre selv.
test('bildefiler med tall i teksten ber selv om like brede sifre', () => {
    const funn = [];
    for (const f of filer.filter(f => f.endsWith('.svg'))) {
        const t = les(f), tekster = [...t.matchAll(/<text\b[^>]*>([^<]*)</g)].map(m => m[1]);
        if (tekster.some(x => /\d/.test(x)) && !/font-variant-numeric:\s*tabular-nums/.test(t)) funn.push(f);
    }
    assert.deepEqual(funn, []);
});
