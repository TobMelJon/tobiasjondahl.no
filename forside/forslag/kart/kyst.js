// En oppdiktet kyst, tegnet slik gamle sjøkart gjorde det: strandlinjen tykkest, og så linje etter linje utover til havet er blankt.
// Kysten finnes ikke. Alt er i egne enheter: u går fra havet i vest til land i øst (1 er høyre kant), v fra nord til sør.
const KYST = (() => {
    const FJORDER = [ // punktene fjorden går gjennom, og hvor bred den er der
        [[.38, .2, .05], [.56, .235, .034], [.68, .19, .026], [.8, .215, .02], [.9, .15, .012]],
        [[.68, .19, .02], [.73, .29, .014], [.83, .325, .008]],
        [[.36, .6, .07], [.52, .56, .042], [.63, .61, .032], [.76, .565, .026], [.88, .6, .016], [.97, .575, .008]],
        [[.63, .61, .024], [.68, .72, .016], [.79, .765, .008]],
        [[.5, .92, .035], [.64, .885, .022], [.77, .915, .01]],
    ];
    const OYER = [ // midten, halv lengde, halv bredde og retning
        [.33, .4, .085, .034, 1.25], [.405, .475, .04, .019, .9], [.255, .5, .034, .015, 1.4], [.42, .34, .026, .013, .4], [.3, .27, .03, .015, 1.1], [.36, .235, .016, .01, .3],
        [.3, .72, .075, .03, 1.75], [.385, .795, .045, .02, 1.3], [.225, .64, .02, .01, 1.2], [.21, .765, .016, .009, 1.7], [.33, .875, .03, .014, 1.9], [.42, .69, .018, .011, .8],
        [.17, .43, .013, .008, .6], [.195, .355, .011, .007, 1.5], [.46, .265, .013, .008, .1], [.345, .1, .035, .015, 1.4], [.26, .13, .014, .008, .9], [.4, .97, .025, .012, 1.2], [.49, .58, .012, .008, .2],
    ];
    const stoy = (x, y) => .5 * Math.sin(x * 23 + 1.3 * Math.sin(y * 17 + 2)) * Math.sin(y * 29 + 1.7 * Math.sin(x * 19)) + .3 * Math.sin(x * 61 + y * 37 + 2 * Math.sin(y * 41)) + .2 * Math.sin(y * 97 - x * 71 + Math.sin(x * 83));
    /** Omtrent hvor langt det er til land. Under null er på land. */
    const hav = (u, v) => {
        const r = stoy(u, v); u += .012 * r; v += .012 * stoy(v + 3, u);
        let sjo = .505 + .035 * Math.sin(v * 9 + .6) + .02 * Math.sin(v * 21) - u;
        for (const f of FJORDER) for (let i = 1; i < f.length; i++) {
            const [ax, ay, aw] = f[i - 1], [bx, by, bw] = f[i], dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((u - ax) * dx + (v - ay) * dy) / (dx * dx + dy * dy)));
            sjo = Math.max(sjo, aw + (bw - aw) * t - Math.hypot(u - ax - dx * t, v - ay - dy * t));
        }
        for (const [x, y, a, b, vri] of OYER) {
            const c = Math.cos(vri), s = Math.sin(vri), p = ((u - x) * c + (v - y) * s) / a, q = (-(u - x) * s + (v - y) * c) / b, l = Math.hypot(p, q);
            sjo = Math.min(sjo, l < 1e-6 ? -b : l * (l - 1) / Math.hypot(p / a, q / b));
        }
        return sjo;
    };
    /** Linjene der felt er lik niva, som lister med punkter */
    const linjer = (felt, B, H, niva) => {
        const ved = new Map(), kant = (a, b) => a * 4 * B * H + b, sted = new Map();
        const punkt = (i, j, i2, j2) => {
            const a = j * B + i, b = j2 * B + i2, n = kant(Math.min(a, b), Math.max(a, b));
            if (!sted.has(n)) { const t = (niva - felt[a]) / (felt[b] - felt[a]); sted.set(n, [i + (i2 - i) * t, j + (j2 - j) * t]); }
            return n;
        };
        const knytt = (a, b) => { for (const [x, y] of [[a, b], [b, a]]) { if (!ved.has(x)) ved.set(x, []); ved.get(x).push(y); } };
        for (let j = 0; j < H - 1; j++) for (let i = 0; i < B - 1; i++) {
            const k = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]], s = k.map(([x, y]) => felt[y * B + x] > niva), p = [];
            for (let e = 0; e < 4; e++) if (s[e] !== s[(e + 1) % 4]) p.push(punkt(...k[e], ...k[(e + 1) % 4]));
            if (p.length > 1) knytt(p[0], p[1]); if (p.length > 2) knytt(p[2], p[3]);
        }
        const ut = [], brukt = new Set();
        const folg = n => { const l = []; for (let f; n !== undefined; f = n, n = ved.get(f).find(x => !brukt.has(x))) { brukt.add(n); l.push(sted.get(n)); } return l; };
        for (const [n, v] of ved) if (v.length === 1 && !brukt.has(n)) ut.push(folg(n));
        for (const n of ved.keys()) if (!brukt.has(n)) { const l = folg(n); l.push(l[0]); ut.push(l); }
        return ut;
    };
    return { hav, linjer };
})();

// Stedene på kartet, i samme rekkefølge som lenkene, og ledene mellom dem
const STEDER = [[.905, .148], [.497, .42], [.534, .8]];
const LEDER = [
    { fra: 0, til: 1, vei: [[.8, .213], [.68, .19], [.56, .235], [.475, .3], [.462, .375]] },
    { fra: 1, til: 2, vei: [[.455, .5], [.452, .6], [.458, .7], [.485, .77]] },
    { fra: 2, til: 0, vei: [[.46, .845], [.27, .82], [.12, .66], [.1, .42], [.2, .22], [.36, .165], [.5, .225], [.62, .21], [.74, .2], [.83, .205]] },
];

FORMER.kart = (N, M, W, H, { L, x0, y0, topp = -1e4, bunn = 1e5 }, styrke, pek) => {
    const NIVAER = [0, .0075, .017, .029, .044, .062, .084, .112, .15], RUTE = 4, LED = 7, ledN = LEDER.length * LED;
    const X = u => x0 + u * L, Y = v => y0 + v * L;
    const B = Math.ceil((W + 80) / RUTE), Hr = Math.ceil((H + 80) / RUTE), felt = new Float32Array(B * Hr);
    for (let j = 0, n = 0; j < Hr; j++) for (let i = 0; i < B; i++) felt[n++] = KYST.hav((i * RUTE - 40 - x0) / L, (j * RUTE - 40 - y0) / L);
    let alle = NIVAER.flatMap((niva, j) => KYST.linjer(felt, B, Hr, niva).map(l => {
        const p = l.map(([a, b]) => [a * RUTE - 40, b * RUTE - 40]), langs = [0]; for (let i = 1; i < p.length; i++) langs.push(langs[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
        return { p, langs, sum: langs[langs.length - 1], niva: j };
    })).filter(l => l.sum > (l.niva ? L * .11 : L * .02));
    // Hver linje får tråder etter hvor lang den er. Finnes det ikke nok tråder, får alle litt lengre mellom punktene.
    const plass = N - ledN; let skritt = 4, biter; do { skritt *= 1.12; biter = alle.map(l => Math.max(1, Math.ceil(l.sum / (skritt * (l.niva ? 1.6 : 1) * (M - 1))))); } while (biter.reduce((a, b) => a + b, 0) > plass && skritt < 60);
    if (biter.reduce((a, b) => a + b, 0) > plass) { alle = alle.sort((a, b) => b.sum - a.sum).slice(0, plass); biter = alle.map(() => 1); }
    const PX = new Float32Array(N * M), PY = new Float32Array(N * M), tykk = new Float32Array(N), svak = new Float32Array(N), fast = new Uint8Array(N);
    let i = ledN;
    alle.forEach((l, a) => { for (let b = 0; b < biter[a]; b++, i++) {
        let j = 0; tykk[i] = l.niva ? .85 : 1.7; svak[i] = l.niva ? .74 * Math.pow(1 - l.niva / NIVAER.length, 1.15) + .05 : 1; fast[i] = l.niva ? 0 : 1;
        for (let k = 0; k < M; k++) {
            const s = (b + k / (M - 1)) / biter[a] * l.sum; while (j < l.p.length - 2 && l.langs[j + 1] < s) j++;
            const t = Math.min(1, (s - l.langs[j]) / (l.langs[j + 1] - l.langs[j] || 1)); PX[i * M + k] = bland(l.p[j][0], l.p[j + 1][0], t); PY[i * M + k] = bland(l.p[j][1], l.p[j + 1][1], t);
        }
    } });
    // Ledene: myke buer gjennom punktene, der trådene ligger tett ved stedene og sprer seg litt på veien
    LEDER.forEach((led, a) => {
        const q = [STEDER[led.fra], ...led.vei, STEDER[led.til]].map(([u, v]) => [X(u), Y(v)]), n = q.length - 1;
        for (let b = 0; b < LED; b++) for (let k = 0; k < M; k++) {
            const s = k / (M - 1) * n, j = Math.min(n - 1, Math.floor(s)), t = s - j, P = [q[Math.max(0, j - 1)], q[j], q[j + 1], q[Math.min(n, j + 2)]];
            const c = e => .5 * (2 * P[1][e] + (P[2][e] - P[0][e]) * t + (2 * P[0][e] - 5 * P[1][e] + 4 * P[2][e] - P[3][e]) * t * t + (3 * P[1][e] - P[0][e] - 3 * P[2][e] + P[3][e]) * t * t * t);
            const spre = (b - (LED - 1) / 2) * L * .0042 * Math.sin(Math.PI * k / (M - 1)), m = (a * LED + b) * M + k; PX[m] = c(0) + spre; PY[m] = c(1) + spre * .8;
        }
    });
    const S = STEDER.map(([u, v]) => [X(u), Y(v)]);
    return {
        steder: S, slor: FORMER.baand(128, M, W, H, false, H / 2).slor,
        gjor(ut, tid) {
            for (let i = 0, n = 0, o = 0; i < N; i++) {
                const led = i < ledN ? LEDER[Math.floor(i / LED)] : null, paa = led ? Math.max(styrke[led.fra], styrke[led.til]) : 0;
                for (let k = 0; k < M; k++, n++, o += FELT) {
                    let x = PX[n], y = PY[n], st = led ? .3 + .7 * paa : svak[i];
                    if (led) { const b = (i % LED - 3) * .7; x += Math.sin(k * .16 - tid * 1.1 + b) * 2.2 * Math.sin(Math.PI * k / (M - 1)); y += Math.cos(k * .13 - tid * .9 + b) * 2.2 * Math.sin(Math.PI * k / (M - 1)); } else if (!fast[i]) {
                        y += Math.sin(x * .011 + tid * .5) * 1.1; // havet puster
                        const px = x - pek.x, py = y - pek.y, pd = Math.hypot(px, py) + 1, pr = pd / L;
                        if (pek.paa > .01 && pr < .5) { const f = pek.paa * Math.exp(-pr * pr * 55) * L * .0085 * Math.sin(pr * 78 - tid * 4) * Math.min(1, pr * 22); x += px / pd * f; y += py / pd * f; } // en krusning etter pekeren
                        for (let j = 0; j < 3; j++) if (styrke[j] > .01) { // ringer i vannet fra stedet noen peker på
                            const dx = x - S[j][0], dy = y - S[j][1], d = Math.hypot(dx, dy) + 1, r = d / L, f = styrke[j] * Math.exp(-r * r * 14) * L * .006 * Math.sin(r * 62 - tid * 3.2);
                            x += dx / d * f; y += dy / d * f; st = Math.min(1, st + styrke[j] * .4 * Math.exp(-r * r * 22));
                        }
                    }
                    ut[o] = x; ut[o + 1] = y; ut[o + 2] = 0; ut[o + 3] = led ? 1 + .5 * paa : tykk[i]; ut[o + 4] = st * mjuk(topp - 30, topp + 12, y) * (1 - mjuk(bunn - 40, bunn, y));
                }
            }
        },
    };
};
