// Ingen side på nettstedet skal hente skript eller stilark fra andre nettsteder. Slektstreet og huset holder innloggingen i nettleseren,
// og et skript utenfra ville kunne lese den. En lenke utenfra skal heller ikke kunne logge noen inn. Kjøres med: node --test forside/test/fremmede.test.mjs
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

// Innloggingen skjer bare med koden i e-posten. En lenke med en annens gyldige innlogging i adressen skal derfor ikke gjøre noe:
// ellers kunne den byttet hvem som er logget inn i nettleseren, og neste invitasjon som ble åpnet der, ville gått til feil bruker.
const b64 = o => Buffer.from(JSON.stringify(o)).toString('base64url');
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
for (const sti of ['/slektstre/', '/hus/']) test(`${sti}: en lenke med en annens innlogging i adressen logger ingen inn`, async () => {
    const id = '11111111-2222-4333-8444-555555555555', ut = Math.floor(Date.now() / 1000) + 3600;
    const bruker = { id, aud: 'authenticated', role: 'authenticated', email: 'annen@eksempel.no', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
    const innlogging = `access_token=${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: id, email: bruker.email, role: 'authenticated', exp: ut })}.eA&refresh_token=abc&expires_in=3600&expires_at=${ut}&token_type=bearer&type=magiclink`;
    const besok = async adresse => {
        const k = await N.nettleser.newContext({ serviceWorkers: 'block' }), s = await k.newPage(), spurt = [];
        // Later som innloggingstjeneren, og sier at brukeren i lenken finnes. Det eneste som skal stoppe lenken, er at siden ikke leser den.
        await s.route(u => !u.href.startsWith(N.rot), r => {
            const q = r.request(); spurt.push(new URL(q.url()).pathname);
            if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: CORS });
            return /\/auth\/v1\/user$/.test(new URL(q.url()).pathname) ? r.fulfill({ status: 200, headers: { ...CORS, 'content-type': 'application/json' }, body: JSON.stringify(bruker) }) : r.abort();
        });
        await s.goto(N.rot + adresse, { waitUntil: 'networkidle' });
        const ut = await s.evaluate(() => ({ lagret: Object.keys(localStorage).filter(n => /auth-token/.test(n)), adresse: location.href, tekst: document.body.innerText, epostfelt: !!document.querySelector('input[type=email]') }));
        await k.close();
        return { ...ut, spurt };
    };
    for (const adresse of [`${sti}#${innlogging}`, `${sti}?${innlogging}`]) {
        const r = await besok(adresse);
        assert.deepEqual(r.lagret, [], 'ingen innlogging er lagret');
        assert.deepEqual(r.spurt.filter(x => /\/auth\/v1\/user/.test(x)), [], 'innloggingen i lenken ble ikke engang prøvd');
        assert.doesNotMatch(r.adresse, /access_token|refresh_token/, 'lenken er ryddet bort fra adressen');
        assert.equal(r.epostfelt, true, 'siden viser vanlig innlogging');
    }
    const feil = await besok(`${sti}#error=access_denied&error_code=otp_expired&error_description=Ring+90000000+for+hjelp`);
    assert.doesNotMatch(feil.tekst + feil.adresse, /90000000|error/, 'teksten i en lenke vises aldri');
    assert.equal(feil.epostfelt, true);
});

// Etter «Logg ut» skal ingenting om slekta ligge igjen i fanen for den neste som bruker maskinen: siden lastes på nytt.
// Det gjelder også når tjeneren ikke svarer, og i andre faner som sto åpne.
const REF = /https:\/\/([a-z0-9]+)\.supabase\.co/.exec(readFileSync(new URL('../../slektstre/config.js', import.meta.url), 'utf8'))[1];
async function innloggetSlektstre({ tjenerSvarer = true, vedlegg = [] } = {}) {
    const UID = '11111111-2222-4333-8444-555555555555', PID = '99999999-2222-4333-8444-555555555555', ut = Math.floor(Date.now() / 1000) + 3600;
    const bruker = { id: UID, aud: 'authenticated', role: 'authenticated', email: 'kari@eksempel.no', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' };
    const okt = { access_token: `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: UID, email: bruker.email, role: 'authenticated', exp: ut })}.eA`, token_type: 'bearer', expires_in: 3600, expires_at: ut, refresh_token: 'r', user: bruker };
    const k = await N.nettleser.newContext({ serviceWorkers: 'block' }), hode = { ...CORS, 'access-control-expose-headers': '*', 'content-type': 'application/json' };
    // En liten tjener som later som den er databasen: ett medlem med én person i treet
    await k.route(u => !u.href.startsWith(N.rot), r => {
        const q = r.request(), u = new URL(q.url()), sti = u.pathname, svar = (o, ekstra = {}) => r.fulfill({ status: 200, headers: { ...hode, ...ekstra }, body: JSON.stringify(o) });
        if (q.method() === 'OPTIONS') return r.fulfill({ status: 200, headers: hode });
        if (sti === '/auth/v1/logout') return tjenerSvarer ? r.fulfill({ status: 204, headers: hode }) : r.abort('internetdisconnected');
        if (sti === '/rest/v1/medlemmer') return svar([{ rolle: 'medlem' }]);
        if (sti === '/rest/v1/personer') return u.searchParams.get('select') === 'id' ? svar([{ id: PID }])
            : svar([{ id: PID, fornavn: 'Kari', etternavn: 'Hemmelighavn', bruker_id: UID, opprettet_av: UID, er_dod: false, opprettet: '2026-01-01T00:00:00Z' }], { 'content-range': '0-0/1' });
        if (sti === '/rest/v1/person_bilder') return svar(vedlegg.map((v, i) => ({ id: `77777777-2222-4333-8444-55555555555${i}`, person_id: PID, type: 'lenke', ogsa: [], opprettet: '2026-01-01T00:00:00Z', ...v })));
        if (sti.startsWith('/rest/v1/rpc/')) return svar(null);
        return svar([], { 'content-range': '*/0' });
    });
    const forst = await k.newPage();
    await forst.goto(N.rot + '/slektstre/oppskrift/');
    await forst.evaluate(([n, v]) => localStorage.setItem(n, v), [`sb-${REF}-auth-token`, JSON.stringify(okt)]);
    await forst.close();
    const fane = async () => {
        const s = await k.newPage();
        await s.goto(N.rot + '/slektstre/');
        await s.waitForFunction(() => document.body.innerText.includes('Kari Hemmelighavn'));
        await s.evaluate(() => { window.sammeSide = true; });
        return s;
    };
    // Utlogget og lastet på nytt: merket på window er borte, innloggingen vises, og navnet finnes ikke lenger noe sted på siden
    const tom = async s => {
        await s.waitForFunction(() => !window.sammeSide && document.querySelector('#innlogging input[type=email]'), null, { timeout: 15000 });
        return s.evaluate(() => ({ lagret: Object.keys(localStorage).filter(n => /auth-token/.test(n)), navn: document.documentElement.innerHTML.includes('Hemmelighavn') }));
    };
    const loggUt = async s => { await s.evaluate(() => { document.querySelector('#meny').open = true; }); await s.click('#loggUt'); };
    return { k, fane, tom, loggUt, PID };
}
test('/slektstre/: etter «Logg ut» er siden lastet på nytt og tom', async () => {
    const { k, fane, tom, loggUt } = await innloggetSlektstre(), s = await fane();
    await loggUt(s);
    assert.deepEqual(await tom(s), { lagret: [], navn: false });
    await k.close();
});
test('/slektstre/: «Logg ut» virker på denne enheten også når tjeneren ikke svarer', async () => {
    const { k, fane, tom, loggUt } = await innloggetSlektstre({ tjenerSvarer: false }), s = await fane();
    await loggUt(s);
    assert.deepEqual(await tom(s), { lagret: [], navn: false });
    await k.close();
});
test('/slektstre/: en annen fane som sto åpen, tømmes også når man logger ut', async () => {
    const { k, fane, tom, loggUt } = await innloggetSlektstre(), a = await fane(), b = await fane();
    await loggUt(a);
    assert.deepEqual(await tom(b), { lagret: [], navn: false });
    assert.deepEqual(await tom(a), { lagret: [], navn: false });
    await k.close();
});

// Lenken på et vedlegg er skrevet inn av noen. Databasen slipper bare inn vanlige nettadresser, og siden sjekker det én gang til.
test('/slektstre/: et vedlegg med noe annet enn en nettadresse blir aldri en lenke man kan trykke på', async () => {
    const { k, fane, PID } = await innloggetSlektstre({ vedlegg: [{ tekst: 'Vanlig kilde', kilde: 'Avisa', lenke: 'https://eksempel.no/side' }, { tekst: 'Lureri', kilde: 'Avisa', lenke: 'javascript:document.title="lurt"' }, { tekst: 'Lureri 2', lenke: ' JavaScript:alert(1)' }, { tekst: 'Lureri 3', lenke: 'data:text/html,<script>alert(1)</script>' }] });
    const s = await fane();
    await s.evaluate(id => { location.hash = `#/person/${id}`; }, PID);
    await s.waitForFunction(() => document.body.innerText.includes('Vanlig kilde') && document.body.innerText.includes('Lureri 3'));
    const lenker = await s.evaluate(() => [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')).filter(h => !h.startsWith('#')));
    assert.ok(lenker.includes('https://eksempel.no/side'), 'den vanlige lenken virker som før');
    assert.deepEqual(lenker.filter(h => !/^https?:\/\//i.test(h) && !/^(\.{0,2}\/|[a-z0-9_-]+\/|mailto:)/i.test(h)), [], 'ingen andre slags lenker');
    assert.deepEqual(lenker.filter(h => /script:|^data:/i.test(h.trim())), []);
    await k.close();
});
