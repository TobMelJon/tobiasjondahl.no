// Formene feltet kan ta. Trådene er de samme hele veien; en form sier bare hvor hvert punkt på hver tråd skal være.
//
// En form er en funksjon (N, M, W, H, smal) => { gjor(ut, tid, pek) }.
// ut har fem tall per punkt: x, y (piksler), dybde (-1 bak til 1 foran), tykkelse (piksler) og styrke (0 til 1).
// u løper fra 0 til 1 langs tråden, v fra 0 til 1 på tvers av tråene.
const FELT = 5;
const FORMER = {};

const terning = fro => () => { fro = fro + 0x6D2B79F5 | 0; let t = Math.imul(fro ^ fro >>> 15, 1 | fro); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const mjuk = (a, b, x) => { x = (x - a) / (b - a); x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); };
const bland = (a, b, t) => a + (b - a) * t;
const klemt = x => x < -1 ? -1 : x > 1 ? 1 : x;

/* Båndet: alle trådene ved siden av hverandre, vridd langsomt om seg selv bak navnet */
FORMER.baand = (N, M, W, H, smal) => ({
    gjor(ut, tid) {
        const dyb = smal ? W * .7 : H; // hvor langt vridningen skyver sidelengs
        const cos = new Float32Array(M), sin = new Float32Array(M), cx = new Float32Array(M), cy = new Float32Array(M), rx = new Float32Array(M);
        for (let k = 0; k < M; k++) {
            const u = k / (M - 1);
            const vri = 1.15 + u * (smal ? 4.4 : 6.1) + .55 * Math.sin(u * 3.1 - tid * .11) + tid * .07;
            cos[k] = Math.cos(vri); sin[k] = Math.sin(vri);
            cx[k] = (smal ? bland(-.3, 1.3, u) : bland(-.12, 1.12, u)) * W;
            cy[k] = H * (.55 + .13 * Math.sin(u * 4.6 + .5 + tid * .13) + .04 * Math.sin(u * 11 - tid * .21) - .12 * (u - .5));
            rx[k] = .1 * dyb * Math.sin(u * 5.2 + 1.7 + tid * .09);
        }
        const R = H * (smal ? .3 : .43);
        let o = 0;
        for (let i = 0; i < N; i++) {
            const v = i / (N - 1) * 2 - 1, r = R * v;
            for (let k = 0; k < M; k++, o += FELT) {
                const u = k / (M - 1), bol = 1 + .16 * Math.sin(v * 2.4 + u * 7 + tid * .3);
                const z = sin[k] * v;
                ut[o] = cx[k] + rx[k] * v * 2 * cos[k] + z * dyb * .1;
                ut[o + 1] = cy[k] + r * cos[k] * bol + z * H * .05;
                ut[o + 2] = z > 0 ? z * Math.min(1, .12 + cos[k] * cos[k] * 1.5) : z;
                ut[o + 3] = 1 + .25 * z;
                ut[o + 4] = .5 + .28 * z;
            }
        }
    },
});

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
