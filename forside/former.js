// Formene feltet kan ta. Trådene er de samme hele veien; en form sier bare hvor hvert punkt på hver tråd skal være.
//
// En form er en funksjon (N, M, W, H, smal) => { gjor(ut, tid, pek) }.
// ut har fem tall per punkt: x, y (piksler), dybde (-1 bak til 1 foran), tykkelse (piksler) og styrke (0 til 1).
// u løper fra 0 til 1 langs tråden, v fra 0 til 1 på tvers av trådene.
//
// En form kan også ha
//   rot       { x, y } der streken på bakken møter formen, og eventuelt venstre (formens venstre kant) og under (det som stikker under streken)
//   tur       når hver tråd skal på plass, 0 først og 1 sist. Da synker den gamle formen ned i bakken, og trådene løper langs den til plassen sin.
//             En tråd med tur -1 blir liggende på bakken. gjor får da t som fjerde tall, og formen reiser seg fra bakken selv.
//   losner    formen kan synke ned i bakken igjen, og trådene trekkes ut som snorer langs den
//   dybde     avstanden til hvert punkt, og flater() trekanter som skjuler det som ligger bak
const FELT = 5;
const FORMER = {};

const terning = fro => () => { fro = fro + 0x6D2B79F5 | 0; let t = Math.imul(fro ^ fro >>> 15, 1 | fro); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const mjuk = (a, b, x) => { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
const bland = (a, b, t) => a + (b - a) * t;
const klemt = x => x < -1 ? -1 : x > 1 ? 1 : x;

/* Skyen bak navnet: et bredt, lavt bånd av silkestrøk, etter et bilde av perlemorskyer. Slørene er knipper av tråder som ligger nesten
   parallelt, klemmes sammen, krysser hverandre og åpner seg igjen, med ett bølgesøkk til høyre for midten. De siste er små løse flak.
   På en telefon ligger skyen under eller ved siden av navnet, og der har flakene ingenting å høre til. Da går trådene deres inn i de tre slørene.
   [første tråd, siste tråd, plass i høyden, tykkelse, vridning, fart, fra, til] */
const SLOR = [[0, 46, -.42, .5, 1.1, 5.2, -.2, 1.2], [46, 84, .1, .55, 2.6, 4.3, -.2, 1.2], [84, 108, .5, .36, .3, 6.4, -.2, 1.2],
    [108, 115, -1.25, .13, .4, 3, .1, .33], [115, 122, -1.12, .16, 1.9, 3, .68, .96], [122, 128, 1.22, .1, .9, 3, .3, .52]];
const SLOR_TELEFON = [[0, 54, ...SLOR[0].slice(2)], [54, 99, ...SLOR[1].slice(2)], [99, 128, ...SLOR[2].slice(2)]];
FORMER.baand = (N, M, W, H, smal, midt, slor = smal || H < 500 ? SLOR_TELEFON : SLOR) => {
    const R = smal ? Math.min(W * .4, H * .17) : Math.min(H * .25, W * .15);
    const [X, Y, C, Z, KS, KC, D] = Array.from({ length: 7 }, () => new Float32Array(M));
    return {
        slor,
        gjor(ut, tid) {
            let o = 0;
            for (const [fra, til, plass, tykk, vri, gang, u0, u1] of slor) {
                for (let k = 0; k < M; k++) { // det som er likt for alle trådene i sløret
                    const u = k / (M - 1), x = smal ? bland(-.35, 1.3, u) : bland(-.1, 1.1, u), f = vri + u * gang + .5 * Math.sin(u * 4 - tid * .09 + vri) + tid * .05, sokk = (x - .62) / (smal ? .19 : .14);
                    X[k] = x * W; C[k] = tykk * Math.cos(f); Z[k] = Math.sin(f); KS[k] = .1 * Math.sin(u * 19 + tid * .12); KC[k] = .1 * Math.cos(u * 19 + tid * .12);
                    Y[k] = plass * (.72 + .28 * Math.sin(u * 7.5 + vri * 2 + tid * .08)) + .62 * Math.exp(-sokk * sokk) + .2 * Math.sin(u * 5.4 + .6 + tid * .1) - .5 * (u - .5);
                    D[k] = u0 < 0 ? 1 : mjuk(u0, u0 + .1, x) * (1 - mjuk(u1 - .12, u1, x));
                }
                for (let i = fra; i < til; i++) {
                    const v = (i - fra) / (til - fra - 1) * 2 - 1, vc = v * Math.cos(v * 1.5), vs = v * Math.sin(v * 1.5);
                    for (let k = 0; k < M; k++, o += FELT) {
                        const z = Z[k] * v;
                        ut[o] = X[k] + .012 * W * z; ut[o + 1] = midt + R * (Y[k] + C[k] * v + KS[k] * vc + KC[k] * vs);
                        ut[o + 2] = z; ut[o + 3] = 1 + .2 * z; ut[o + 4] = (.5 + .25 * z) * D[k];
                    }
                }
            }
        },
    };
};

/* Standardformen, for prosjekter som ikke har sin egen: streken slår en sløyfe og fortsetter. Navnet avgjør hvordan sløyfa er tvunnet. */
FORMER.enkel = (N, M, W, H, smal, navn = '') => {
    const r = terning([...navn].reduce((s, b) => s * 31 + b.charCodeAt(0) | 0, 7)), TVINN = .5 * (1 + Math.floor(r() * 4)), TYKK = .3 + .14 * r(), FLAT = .1 + .22 * r(), HELL = .25 + .35 * r();
    const rot = smal ? { x: W * .5, y: H * .59 } : { x: W * .715, y: Math.min(H * .8, H - 180) };
    const R = Math.min((rot.y - 80) / (2 + TYKK), smal ? W * .34 : W * .19), INN = .27, UT = .86;
    rot.venstre = rot.x - R * 1.5;
    return {
        rot,
        gjor(ut, tid, pek) {
            const hell = HELL + .22 * Math.sin(tid * .21) + pek * .25, c = Math.cos(hell), s = Math.sin(hell);
            for (let i = 0, o = 0; i < N; i++) {
                const v = i / N * Math.PI * 2, bx = Math.cos(v), by = Math.sin(v) * FLAT;
                for (let k = 0; k < M; k++, o += FELT) {
                    const u = k / (M - 1), l = klemt(Math.max(0, (u - INN) / (UT - INN))), a = l * Math.PI * 2;
                    const f = a * TVINN + tid * .13 + HELL * 5, b = TYKK * mjuk(0, .3, l) * (1 - mjuk(.7, 1, l)), cf = Math.cos(f), sf = Math.sin(f);
                    const q = R * (1 + b * (bx * cf - by * sf)), z = R * b * (bx * sf + by * cf); // et flatt bånd som er vridd om seg selv
                    const flat = u < INN ? bland(-W * .1, rot.x, u / INN) - rot.x : u > UT ? bland(rot.x, W * 1.1, (u - UT) / (1 - UT)) - rot.x : 0;
                    ut[o] = rot.x + flat + q * Math.sin(a) * c + z * s; ut[o + 1] = rot.y - R + q * Math.cos(a) + (b ? 0 : (v / 3.14 - 1) * 2);
                    ut[o + 2] = z / R; ut[o + 3] = 1; ut[o + 4] = .5 + z / R * .6;
                }
            }
        },
    };
};

/* Slutten: alle trådene i én strek igjen, slik siden begynte */
FORMER.slutt = (N, M, W, H, smal) => {
    const rot = smal ? { x: W * .5, y: H * .52 } : { x: W * .695, y: Math.min(H * .79, H - 180) };
    rot.stor = true;
    return {
        rot,
        /** Tittelen: like bred som navnet øverst, og står på streken */
        tittel(ord, marg) {
            const cap = Skrift.storHoyde, h = Math.min((W - 2 * marg) / ord.naturlig(Skrift.navn, smal ? 45 : 110) * cap, rot.y - 120, H * .5);
            return { x: marg, str: h / cap, bredde: Math.min(W - 2 * marg, ord.naturlig(Skrift.navn, 138) * h / cap), y: rot.y - (smal ? 24 : 40) };
        },
        gjor(ut) { // ti av trådene bærer streken, like tykk som bakken under huset; resten går opp i den
            for (let i = 0, o = 0; i < N; i++) for (let k = 0, b = i - N + 10; k < M; k++, o += FELT) {
                ut[o] = bland(-W * .1, W * 1.1, k / (M - 1)); ut[o + 1] = rot.y + (b >= 0 ? (b - 4.5) * .32 : 0); ut[o + 2] = 0; ut[o + 3] = .9; ut[o + 4] = b >= 0 ? .8 : 0;
            }
        },
    };
};

/* Treet: 128 tråder er sju ledd bakover. Hver tråd går fra ett menneske, gjennom foreldre og besteforeldre, ut til én av 128. */
FORMER.tre = (N, M, W, H, smal) => {
    const LEDD = Math.round(Math.log2(N)), r = terning(FORMER.fro || 9);
    const LENGDE = [.42, .16, .15, .14, .13, .12, .11, .1], SPRIK = [.52, .46, .42, .4, .38, .36, .34];
    const rot = smal ? { x: W * .525, y: H * .59 } : { x: W * .715, y: Math.min(H * .8, H - 180) };
    const hoy = rot.y - (smal ? 84 : 78), halv = smal ? W * .43 : W * .255; // plassen krona har
    const e = Math.min(1, H / 900) * (smal ? .62 : 1);

    // Greinene, som punkter i rommet med y oppover
    const alle = [];
    const gren = (x, y, z, vinkel, dyp, ledd) => {
        const l = LENGDE[ledd] * (ledd ? .78 + .44 * r() : 1);
        const n = { x: x + Math.sin(vinkel) * l * Math.cos(dyp), y: y + Math.cos(vinkel) * l, z: z + Math.sin(dyp) * l, vinkel };
        alle.push(n);
        if (ledd < LEDD) {
            const s = SPRIK[ledd] * (.85 + .3 * r()), skjev = (r() - .5) * .3, opp = -vinkel * .06;
            n.v = gren(n.x, n.y, n.z, vinkel - s + skjev + opp, dyp + (r() - .5) * .9, ledd + 1);
            n.h = gren(n.x, n.y, n.z, vinkel + s + skjev + opp, dyp + (r() - .5) * .9, ledd + 1);
        }
        return n;
    };
    const stamme = gren(0, 0, 0, 0, 0, 0);
    // Krona skaleres så den fyller plassen sin akkurat
    const topp = Math.max(...alle.map(n => n.y)), side = Math.max(...alle.map(n => Math.abs(n.x)));
    const sy = hoy / topp, sx = Math.min(halv / side, sy * (H < 560 ? 1.9 : 1.25));

    const G = .27, BOY = .13; // så stor del av tråden er bakken og svingen
    const radius = smal ? H * .05 : H * .105;
    const FOT = .37 * e, MIDJE = .235 * e; // avstand mellom trådene i svingen og midt i stammen
    // Trådene ligger i bunter etter hvilken grein de skal ut i, med litt luft mellom, så forgreiningen synes helt ned i streken
    const rad = Float32Array.from({ length: N }, (_, i) => i + 5.5 * Math.floor(i / 16) + 2.2 * Math.floor(i / 8) + .5 * Math.floor(i / 4));
    const midten = (fra, antall) => (rad[fra] + rad[fra + antall - 1]) / 2;
    const P = new Float32Array(N * M * 4); // x, y, z og hvor høyt oppe (0 på bakken)
    for (let i = 0; i < N; i++) {
        const v = rad[i] - midten(0, N), topp = stamme.y * sy;
        // Punktene tråden går gjennom, flyttet til sin plass i bunten
        const vei = [[v * FOT, bland(topp, radius, 1.5), 0], [v * FOT, radius, 0], [v * bland(FOT, MIDJE, .62), bland(radius, topp, .5), 0]];
        let n = stamme, antall = N, plass = i;
        for (let l = 0; ; l++) {
            const a = (rad[i] - midten(i - plass, antall)) * bland(MIDJE, 1.5 * e, l / LEDD);
            vei.push([n.x * sx + a * Math.cos(n.vinkel), n.y * sy - a * Math.sin(n.vinkel), n.z * sy]);
            if (!n.v) break;
            antall /= 2;
            if (plass < antall) n = n.v; else { n = n.h; plass -= antall; }
        }
        const s1 = vei[vei.length - 1], s2 = vei[vei.length - 2];
        vei.push(s1.map((x, k) => 2 * x - s2[k]));
        const biter = vei.length - 3;
        for (let k = 0; k < M; k++) {
            const u = k / (M - 1), q = (i * M + k) * 4;
            let x, y, z = 0, h = 0;
            if (u < G) {                          // langs bakken fra venstre kant, først som én tynn strek
                const t = u / G;
                x = bland(-rot.x - W * .1, -radius, 1 - Math.pow(1 - t, 1.35)); y = -v * FOT * bland(.04, 1, mjuk(0, 1, t) * mjuk(0, 1, t));
            } else if (u < G + BOY) {             // svingen opp i stammen
                const a = (u - G) / BOY * Math.PI / 2;
                x = -radius + (radius + v * FOT) * Math.sin(a); y = radius - (radius + v * FOT) * Math.cos(a);
            } else {                              // stamme og greiner
                const s = (u - G - BOY) / (1 - G - BOY) * biter, j = Math.min(biter - 1, Math.floor(s)), t = s - j;
                const a = vei[j], b = vei[j + 1], c = vei[j + 2], d = vei[j + 3];
                const f = m => .5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t * t * t);
                x = f(0); y = f(1); z = f(2); h = s / biter;
            }
            P[q] = x; P[q + 1] = y; P[q + 2] = z; P[q + 3] = h;
        }
    }
    return {
        rot,
        gjor(ut, tid, pek) {
            const sving = .2 * Math.sin(tid * .16) + pek * .28, c = Math.cos(sving), s = Math.sin(sving);
            for (let i = 0, o = 0, q = 0; i < N * M; i++, o += FELT, q += 4) {
                const h = P[q + 3], x = P[q], z = P[q + 2];
                const vind = h * h * hoy * (.012 * Math.sin(tid * .7 + P[q + 1] * .006 + x * .003) + .005 * Math.sin(tid * 1.3 + x * .02));
                const zz = klemt((z * c - x * s * h) / hoy * 3);
                ut[o] = rot.x + (h > 0 ? x * bland(1, c, h) + z * s : x) + vind;
                ut[o + 1] = rot.y - P[q + 1] + vind * .3;
                ut[o + 2] = zz;
                ut[o + 3] = .8;
                ut[o + 4] = .74 + zz * .2;
            }
        },
    };
};

/* Huset: ekte 3D. Hver tråd er en sammenhengende strek langs noe på huset, og flatene skjuler det som ligger bak.
   Mål i frie enheter: x langs huset, y oppover, z mot den som ser. */
FORMER.hus = (N, M, W, H, smal) => {
    const LX = 7, LZ = 3.75, GULV = 2.4, VEGG = 4.95, MONE = 7;      // huset
    const TX = 8.8, TZ = 5.6, TYKK = .22, REKK = GULV + .98;          // terrassen
    const TAKX = LX + .65, TAKZ = LZ + .6, RAFT = VEGG - .6 * (MONE - VEGG) / LZ;
    const TRAPP = { v: 4.9, h: 6.2, ut: TZ + 3.3 };

    /* ---------- Trådenes veier ---------- */
    const veier = [];
    // punkter: [x, y, z, styrke = 1]
    const vei = (punkter, tykk, styrke, tur, ant = 1) => { for (let a = 0; a < ant; a++) veier.push({ punkter, tykk, styrke, tur: tur + a * .01 }); };
    const ring = (x, z, y) => [[-x, y, -z], [-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]];

    // Vinduer og dører: [vegg, fra, til, bunn, topp]
    const APNINGER = [
        ['f', -6.1, -4.6, 3.35, 4.45], ['f', -3.7, -2.2, 3.35, 4.45], ['f', -1.2, 1.2, 2.45, 4.45], ['f', 2.2, 3.7, 3.35, 4.45], ['f', 4.6, 6.1, 3.35, 4.45],
        ['h', -2.6, -.7, 3.35, 4.45], ['h', .8, 2.6, 2.45, 4.45], ['v', -2.6, -.7, 3.35, 4.45], ['v', .8, 2.6, 3.35, 4.45],
        ['b', -5.4, -3.6, 3.35, 4.45], ['b', -.9, .9, 3.35, 4.45], ['b', 3.6, 5.4, 3.35, 4.45],
        ['f', -5.8, -4, .9, 1.8], ['f', -2.4, -.6, .9, 1.8], ['f', 1, 2.1, .02, 1.95], ['h', -1, 1, .9, 1.8], ['v', -1, 1, .9, 1.8],
    ];
    const paa = (vegg, a, y, ut = .03) => vegg === 'f' ? [a, y, LZ + ut] : vegg === 'b' ? [-a, y, -LZ - ut] : vegg === 'h' ? [LX + ut, y, -a] : [-LX - ut, y, a];
    for (const [v, a, b, y0, y1] of APNINGER) {
        const m = (a + b) / 2;
        vei([paa(v, m, y0), paa(v, a, y0), paa(v, a, y1), paa(v, m, y1), paa(v, m, y0), paa(v, b, y0), paa(v, b, y1), paa(v, m, y1)], 1.25, .95, y0 > 3 ? .86 : y0 > 2 ? .6 : .3);
    }
    // Sokkelen: tette streker, tettest øverst der terrassen kaster skygge
    const SOKKEL = 19;
    for (let i = 0; i < SOKKEL; i++) {
        const y = .06 + (GULV - TYKK - .08) * Math.pow(i / (SOKKEL - 1), .72), p = [];
        for (const [v, l] of [['v', LZ], ['f', LX], ['h', LZ], ['b', LX]]) {
            p.push(paa(v, -l, y, .02));
            for (const [, a, b] of APNINGER.filter(o => o[0] === v && o[3] < 2 && y > o[3] - .04 && y < o[4] + .04))
                p.push(paa(v, a, y, .02), [...paa(v, a + .01, y, .02), 0], [...paa(v, b - .01, y, .02), 0], paa(v, b, y, .02));
        }
        p.push(paa('v', -LZ, y, .02));
        vei(p, .9, .62, .04 + .16 * i / SOKKEL);
    }
    // Terrassen: dekket, håndlisten og stolpene
    vei(ring(TX, TZ, GULV), 1.3, .95, .28, 2);
    vei(ring(TX, TZ, GULV - TYKK), 1.2, .9, .28, 2);
    const kant = [[TRAPP.h, TZ], [TX, TZ], [TX, -TZ], [-TX, -TZ], [-TX, TZ], [TRAPP.v, TZ]]; // rekkverket er åpent der trappa går ned
    vei(kant.map(([x, z]) => [x, REKK, z]), 1.35, .95, .5, 2);
    const stolper = [];
    for (const x of [-TX, -5.3, -1.8, 1.8, 4.7, TX]) stolper.push([x, TZ - .05]);
    for (const z of [1.9, -1.9]) stolper.push([TX - .05, z]);
    for (const x of [TX, 4.7, 1.8, -1.8, -5.3, -TX]) stolper.push([x, -TZ + .05]);
    for (const z of [-1.9, 1.9]) stolper.push([-TX + .05, z]);
    const topp = GULV - TYKK;
    for (const d of [-.07, .07]) vei(stolper.flatMap(([x, z]) => { // ned på den ene siden av stolpen og opp på den andre, foran og bak
        const s = Math.abs(z) > TZ - 1, p = a => s ? [x + a, z + d] : [x + d, z + a], [ax, az] = p(-.07), [bx, bz] = p(.07);
        return [[ax, topp, az], [ax, 0, az], [bx, 0, bz], [bx, topp, bz]];
    }), 1.1, .9, .06);
    // Spilene: noen få tråder som går opp og ned hele veien rundt
    const SPILER = 9, per = Math.floor((M - 6) / 2), alle = SPILER * per, langs = [];
    const lengder = kant.slice(1).map((k, i) => Math.hypot(k[0] - kant[i][0], k[1] - kant[i][1])), sum = lengder.reduce((a, b) => a + b);
    for (let i = 0; i <= alle; i++) {
        let l = i / alle * sum, j = 0;
        while (j < lengder.length - 1 && l > lengder[j]) l -= lengder[j++];
        const f = l / lengder[j]; langs.push([bland(kant[j][0], kant[j + 1][0], f), bland(kant[j][1], kant[j + 1][1], f)]);
    }
    for (let s = 0; s < SPILER; s++) vei(langs.slice(s * per, (s + 1) * per + 1).flatMap(([x, z], i) => { const o = [x, REKK, z], u = [x, GULV, z]; return i % 2 ? [o, u] : [u, o]; }), .8, .62, .52);
    // Trappa ned mot hagen
    const TRINN = 11, trinn = x => { const p = []; for (let i = 0; i <= TRINN; i++) { const z = bland(TZ, TRAPP.ut, i / TRINN), y = GULV * (1 - i / TRINN); p.push([x, y, z]); if (i < TRINN) p.push([x, y, bland(TZ, TRAPP.ut, (i + 1) / TRINN)]); } return p; };
    vei(trinn(TRAPP.v), 1.1, .9, .4); vei(trinn(TRAPP.h), 1.1, .9, .4);
    vei(Array.from({ length: TRINN + 1 }, (_, i) => { const z = bland(TZ, TRAPP.ut, i / TRINN), y = GULV * (1 - i / TRINN) + .01, a = [TRAPP.v, y, z], b = [TRAPP.h, y, z]; return i % 2 ? [b, a] : [a, b]; }).flat(), 1, .85, .42);
    for (const x of [TRAPP.v, TRAPP.h]) vei([[x, REKK, TZ], [x, .98, TRAPP.ut], [x, 0, TRAPP.ut], [x, .98, TRAPP.ut], ...Array.from({ length: 13 }, (_, i) => { const f = 1 - (i + 1) / 14, y = GULV * (1 - f), z = bland(TZ, TRAPP.ut, f); const o = [x, y + .98, z], u = [x, y + .05, z]; return i % 2 ? [u, o] : [o, u]; }).flat()], 1, .8, .5);
    // Veggene i andre etasje står lyse, bare hjørnene er trukket opp
    vei([[-LX, GULV, LZ], [-LX, VEGG - .22, LZ], [LX, VEGG - .22, LZ], [LX, GULV, LZ], [LX, GULV, -LZ], [LX, VEGG - .22, -LZ], [-LX, VEGG - .22, -LZ], [-LX, GULV, -LZ]].map(([x, y, z]) => [x * 1.003, y, z * 1.006]), 1.1, .85, .6, 2);
    for (const x of [-LX, LX]) vei([[x * 1.003, 0, LZ + .02], [x * 1.003, topp, LZ + .02], [x * 1.003, topp, -LZ - .02], [x * 1.003, 0, -LZ - .02]], 1.1, .9, .2);
    // Taket
    const tak = (x, s, ned = 0) => [x, (s ? RAFT : MONE) - ned + .02, s * TAKZ];
    for (let e = 0; e < 2; e++) vei([tak(-TAKX, 1, e * .17), tak(TAKX, 1, e * .17), tak(TAKX, 0, e * .17), tak(TAKX, -1, e * .17), tak(-TAKX, -1, e * .17), tak(-TAKX, 0, e * .17), tak(-TAKX, 1, e * .17)], 1.4, .95, .78, 2);
    vei([tak(-TAKX, 0), tak(TAKX, 0)], 1.4, .95, .8, 2);
    // Pipa ved den høyre gavlen
    const PX = 5.75, PB = .42, PD = .36, PY = 8.05, boks = (b, d, y) => [[PX - b, y, d], [PX + b, y, d], [PX + b, y, -d], [PX - b, y, -d], [PX - b, y, d]];
    vei([[PX - PB, 6.7, PD], [PX - PB, PY, PD], [PX + PB, PY, PD], [PX + PB, 6.7, PD], [PX + PB, PY, PD], [PX + PB, PY, -PD], [PX + PB, 6.7, -PD], [PX + PB, PY, -PD], [PX - PB, PY, -PD], [PX - PB, 6.7, -PD]], 1.2, .95, .92, 2);
    vei([...boks(PB + .09, PD + .09, PY), ...boks(PB + .09, PD + .09, PY + .16)], 1.2, .95, .96, 2);
    // Bakken: streken fortsetter forbi huset, fra kant til kant
    const BAKKE = 10;
    for (let i = 0; i < BAKKE; i++) veier.push({ bakke: (i - (BAKKE - 1) / 2) * .32, tykk: .9, styrke: .8, tur: 0 });
    // Resten av trådene blir takrenner: fra raft til raft over mønet
    const renner = N - veier.length;
    for (let i = 0; i < renner; i++) { const x = bland(-TAKX, TAKX, (i + 1) / (renner + 1)); vei([tak(x, 1), tak(x, 0), tak(x, -1)], .85, .6, .74 - .02 * x / TAKX); }

    // Tråder ved siden av hverandre i treet reiser seg ved siden av hverandre
    const lander = v => v.bakke !== undefined ? -99 + v.bakke : v.punkter[0][0] * Math.cos(.35) - v.punkter[0][2] * Math.sin(.35);
    veier.sort((a, b) => lander(b) - lander(a));
    for (const v of veier) if (v.bakke === undefined) v.tur = Math.max(0, Math.min(1, (lander(v) + 9) / 18)); // fra venstre mot høyre

    // Fordel punktene: hvert hjørne får sitt, resten legges der tråden er lang
    const P = new Float32Array(N * M * 4), tur = Float32Array.from({ length: N }, (_, i) => veier[i].bakke !== undefined ? -1 : veier[i].tur);
    veier.slice(0, N).forEach((v, i) => {
        if (v.bakke !== undefined) return;
        const p = v.punkter.slice(0, M), biter = p.slice(1).map((b, j) => Math.hypot(b[0] - p[j][0], b[1] - p[j][1], b[2] - p[j][2]));
        const sum = biter.reduce((a, b) => a + b), fri = M - p.length;
        let brukt = 0, gaatt = 0, k = 0;
        const sett = (a, b, f) => { const q = (i * M + k++) * 4; for (let c = 0; c < 3; c++) P[q + c] = bland(a[c], b[c], f); P[q + 3] = f < .5 ? a[3] ?? 1 : b[3] ?? 1; if (f && f < 1 && (a[3] === 0 || b[3] === 0)) P[q + 3] = 0; };
        for (let j = 0; j < biter.length; j++) {
            gaatt += biter[j];
            const her = Math.round(gaatt / sum * fri) - brukt; brukt += her;
            for (let m = 0; m <= her; m++) sett(p[j], p[j + 1], m / (her + 1));
        }
        sett(p[p.length - 1], p[p.length - 1], 0);
    });

    /* ---------- Kameraet ---------- */
    const AVSTAND = 36, NAER = 1 / (AVSTAND - 14), FJERN = 1 / (AVSTAND + 14);
    const skala = smal ? W / 24 : Math.min(W * .0262, H * .058, (Math.min(H * .79, H - 180) - 44) / 9.6);
    const rot = smal ? { x: W * .5, y: H * .52 } : { x: W * .695, y: Math.min(H * .79, H - 180) };
    rot.venstre = rot.x - skala * 11.8; rot.under = smal ? skala * 3 : 0;
    const dybde = new Float32Array(N * M);
    let co, si, ce, se;
    const vis = [0, 0, 0];
    const se3d = (x, y, z) => {
        const a = x * co - z * si, b = z * co + x * si, dyp = b * ce + y * se, f = AVSTAND / (AVSTAND - dyp);
        vis[0] = rot.x + a * skala * f; vis[1] = rot.y - (y * ce - b * se) * skala * f; vis[2] = (NAER - 1 / (AVSTAND - dyp)) / (NAER - FJERN);
    };

    /* Flatene som skjuler: vegger, tak, terrasse, pipe og trapp */
    const F = [], fire = (a, b, c, d) => { // delt i striper, så flatene kan følge bølgen
        const m = (p, q, f) => p.map((v, i) => bland(v, q[i], f)), S = Math.abs(a[0] - b[0]) > 3 ? 12 : 1;
        for (let i = 0; i < S; i++) { const e = m(a, b, i / S), f = m(a, b, (i + 1) / S), g = m(d, c, (i + 1) / S), h = m(d, c, i / S); F.push(e, f, g, e, g, h); }
    };
    const kasse = (x0, x1, y0, y1, z0, z1) => {
        const h = (x, y, z) => [x, y, z];
        fire(h(x0, y0, z1), h(x1, y0, z1), h(x1, y1, z1), h(x0, y1, z1)); fire(h(x0, y0, z0), h(x1, y0, z0), h(x1, y1, z0), h(x0, y1, z0));
        fire(h(x0, y0, z0), h(x0, y0, z1), h(x0, y1, z1), h(x0, y1, z0)); fire(h(x1, y0, z0), h(x1, y0, z1), h(x1, y1, z1), h(x1, y1, z0));
        fire(h(x0, y1, z0), h(x1, y1, z0), h(x1, y1, z1), h(x0, y1, z1));
    };
    kasse(-LX, LX, 0, VEGG, -LZ, LZ); kasse(-TX, TX, GULV - TYKK, GULV, -TZ, TZ); kasse(PX - PB, PX + PB, 6, PY, -PD, PD);
    for (const x of [-LX, LX]) F.push([x, VEGG, LZ], [x, VEGG, -LZ], [x, MONE, 0]);
    for (const s of [1, -1]) { fire(tak(-TAKX, s, .02), tak(TAKX, s, .02), tak(TAKX, 0, .02), tak(-TAKX, 0, .02)); fire(tak(-TAKX, s, .02), tak(TAKX, s, .02), tak(TAKX, s, .17), tak(-TAKX, s, .17)); for (const x of [-TAKX, TAKX]) fire(tak(x, s, .02), tak(x, 0, .02), tak(x, 0, .17), tak(x, s, .17)); }
    fire([TRAPP.v, GULV - .1, TZ], [TRAPP.h, GULV - .1, TZ], [TRAPP.h, -.1, TRAPP.ut], [TRAPP.v, -.1, TRAPP.ut]);
    const trekanter = new Float32Array(F.length * 3);

    /* Huset ligger først flatt på bakken, som en plantegning. Så løftes det, i en bølge fra venstre mot høyre. Alt som skal høyere opp,
       ligger så lenge som et teppe øverst på det som er bygd. */
    const VEKST = [[.4, 0], [.54, GULV], [.63, REKK], [.76, RAFT + .1], [.86, MONE + .02], [.93, PY + .2]];
    let vokst; // undefined når huset står ferdig
    const bygd = x => {
        const t = vokst - .06 * (x + 9) / 18;
        let i = 1; while (i < VEKST.length - 1 && t > VEKST[i][0]) i++;
        const [a, y] = VEKST[i - 1], [b, z] = VEKST[i], h = bland(y, z, Math.max(0, Math.min(1, (t - a) / (b - a))));
        return h + .5 * Math.sin(x * .62 - vokst * 16) * mjuk(0, 1.6, h) * (1 - mjuk(3.5, 6.5, h));
    };

    let start = 0, sist = -9; // huset begynner alltid med langsiden fram
    return {
        rot, tur, dybde, punkt(x, y, z) { se3d(x, y, z); return [vis[0], vis[1]]; }, midt: (NAER - 1 / AVSTAND) / (NAER - FJERN), losner: true,
        flater() { F.forEach((p, i) => { se3d(p[0], vokst === undefined ? p[1] : Math.min(p[1], bygd(p[0])), p[2]); trekanter.set(vis, i * 3); }); return trekanter; },
        gjor(ut, tid, pek, vokser) {
            vokst = vokser;
            if (tid < sist || tid - sist > .6) start = tid;
            sist = tid;
            const vri = .35 + .72 * Math.sin((tid - start) * .16) + pek * .3, hev = smal ? .27 : .19;
            co = Math.cos(vri); si = Math.sin(vri); ce = Math.cos(hev); se = Math.sin(hev);
            for (let i = 0, o = 0, q = 0, n = 0; i < N; i++) {
                const v = veier[i], b = v.bakke;
                for (let k = 0; k < M; k++, n++, o += FELT, q += 4) {
                    if (b !== undefined) { // streken på bakken ligger midt under huset og skjules av det
                        ut[o] = bland(-W * .1, W * 1.1, k / (M - 1)); ut[o + 1] = rot.y + b; ut[o + 4] = v.styrke; dybde[n] = (NAER - 1 / AVSTAND) / (NAER - FJERN);
                    } else {
                        se3d(P[q], vokser === undefined ? P[q + 1] : Math.min(P[q + 1], bygd(P[q])), P[q + 2]);
                        ut[o] = vis[0]; ut[o + 1] = vis[1]; dybde[n] = vis[2]; ut[o + 4] = v.styrke * P[q + 3];
                    }
                    ut[o + 2] = 0; ut[o + 3] = v.tykk;
                }
            }
        },
    };
};
