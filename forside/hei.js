// Forslag, slås på med ?slutt=hei: på slutten av forsiden skriver trådene «hei» før de blir til strek igjen. Hentes etter former.js.
// Trekkspill bruker den også. Der står skriften på selve bakken: plass er { tak, bakke, x }, der x er midten av ordet.
// Pennen er skrå, så skriften blir tykk nedover og tynn oppover av seg selv.
if (typeof SLUTT !== 'undefined') SLUTT.form = 'hei';
FORMER.hei = (N, M, W, H, smal, navn, plass) => {
    const strek = FORMER.slutt(N, M, W, H, smal), GRUNN = 10, PRIKK = 14, SKRIFT = N - GRUNN - PRIKK;
    // Skriften i et rutenett der små bokstaver er 1 høye, y oppover
    const VEI = [[0, .06], [.3, .4], [.62, 1.2], [.78, 2], [.62, 2.42], [.42, 2.05], [.36, 1.2], [.33, .02], [.44, .55], [.7, .98], [.95, .86], [1, .42], [1.1, .06], [1.36, .1],
        [1.72, .42], [1.98, .8], [1.84, 1.04], [1.6, .84], [1.56, .4], [1.78, .02], [2.14, .14], [2.4, .56], [2.56, 1], [2.54, .46], [2.68, .04], [2.96, .1], [3.3, .3]];
    const marg = Math.max(18, Math.min(56, W * .028)), t = !plass && strek.tittel(new Skrift.Ord(navn), marg);
    const tak = plass ? plass.tak : 62, gulv = plass ? plass.bakke : t.y - t.str * Skrift.storHoyde * 1.14; // mellom menyen og toppen av ordet «Kontakt»
    const s = Math.min((gulv - tak) / 2.9, W * (smal ? .74 : .4) / 3.3), x0 = plass ? plass.x - 1.6 * s : (W - 3.2 * s) * (smal ? .5 : .62), y0 = plass ? gulv - .16 * s : bland(tak + 2.6 * s, gulv - .32 * s, .5);
    if (s < 34) return plass ? null : strek; // liggende telefon: ikke plass, så da er det bare streken
    const px = p => [x0 + p[0] * s, y0 - p[1] * s];
    // En jevn kurve gjennom punktene. Tråden har få punkter, så de legges tettest der den svinger. Rett inn og ut trengs det nesten ingen.
    const fin = [], v = VEI.map(px);
    for (let j = 0; j < v.length - 1; j++) {
        const a = v[j - 1] || [2 * v[0][0] - v[1][0], v[0][1]], b = v[j], c = v[j + 1], d = v[j + 2] || c;
        for (let k = 0; k < 24; k++) { const t = k / 24; fin.push([0, 1].map(m => .5 * (2 * b[m] + (c[m] - a[m]) * t + (2 * a[m] - 5 * b[m] + 4 * c[m] - d[m]) * t * t + (3 * b[m] - a[m] - 3 * c[m] + d[m]) * t * t * t))); }
    }
    fin.push(v[v.length - 1]);
    const INN = 5, UT = 3, midt = M - INN - UT, P = [], lengde = [0];
    const vinkel = i => Math.atan2(fin[i + 1][1] - fin[i][1], fin[i + 1][0] - fin[i][0]);
    for (let i = 1; i < fin.length; i++) {
        const sving = i < fin.length - 1 ? Math.abs(Math.atan2(Math.sin(vinkel(i) - vinkel(i - 1)), Math.cos(vinkel(i) - vinkel(i - 1)))) : 0;
        lengde.push(lengde[i - 1] + Math.hypot(fin[i][0] - fin[i - 1][0], fin[i][1] - fin[i - 1][1]) + sving * s * .6);
    }
    // De to første punktene ligger utenfor skjermen, så trådene ikke skjærer over hjørnet på vei inn
    for (let k = 0; k < INN; k++) { const t = Math.max(0, (k - 1) / (INN - 1)); P.push([bland(-W * .1, fin[0][0], t), fin[0][1] + s * .12 * Math.sin(t * Math.PI)]); }
    for (let k = 0, j = 0; k < midt; k++) {
        const l = k / (midt - 1) * lengde[lengde.length - 1];
        while (j < lengde.length - 2 && lengde[j + 1] < l) j++;
        const f = (l - lengde[j]) / (lengde[j + 1] - lengde[j]); P.push([bland(fin[j][0], fin[j + 1][0], f), bland(fin[j][1], fin[j + 1][1], f)]);
    }
    const e = P[P.length - 1];
    for (let k = 1; k <= UT; k++) { const t = k / UT; P.push([bland(e[0], W * 1.1, t), e[1] - s * .12 * Math.sin(t * Math.PI)]); }
    const PENN = s * .34, px0 = Math.cos(.62), py0 = -Math.sin(.62), prikk = px([2.78, 1.55]);
    const bunn = new Float32Array(N * M * FELT);
    strek.gjor(bunn);
    if (plass) for (let o = 4; o < bunn.length; o += FELT) bunn[o] = 0; // skriften er streken
    return {
        rot: strek.rot, tittel: strek.tittel,
        /** Prikken er liten, så litt lys faller alltid på den når skriften er framme. Ellers ble den grå når flakene lå et annet sted. */
        lag: ([, , sky, glod], framme) => [[0, SKRIFT, sky, glod], [SKRIFT, SKRIFT + PRIKK, sky, glod, { x: prikk[0], y: prikk[1], paa: framme * .5 }], [SKRIFT + PRIKK, N, sky, glod]],

                gjor(ut, tid) {
            ut.set(bunn);
            for (let i = 0, o = 0; i < N - GRUNN; i++) {
                const p = i - SKRIFT, w = i / (SKRIFT - 1) * 2 - 1;
                for (let k = 0; k < M; k++, o += FELT) {
                    const u = k / (M - 1);
                    if (p >= 0) { // prikken over i-en: en kort dask med samme skrå penn, ned og halvveis opp igjen. Trådene kommer usynlige langs skriften
                        const v = (p / (PRIKK - 1) * 2 - 1) * s * .125, l = u < .8 ? mjuk(.58, .8, u) : 1 - .55 * mjuk(.8, 1, u), y = (l - .5) * s * .2, brett = s * .05 * mjuk(.8, 1, u);
                        const q = u > .52 ? [prikk[0] + v * px0 - y * .16 + brett, prikk[1] + v * py0 + y] : P[Math.round(u / .52 * (M - UT - 1))];
                        ut[o] = q[0]; ut[o + 1] = q[1]; ut[o + 2] = 0; ut[o + 3] = Math.max(1, s * .25 / PRIKK + .3); ut[o + 4] = .62 * mjuk(.55, .59, u);
                        continue;
                    }
                    const b = PENN * (.5 + .08 * Math.sin(u * 9 - tid * .5)) * w * mjuk(-.02, .1, u) * (1 - .6 * mjuk(.93, 1, u));
                    ut[o] = P[k][0] + b * px0; ut[o + 1] = P[k][1] + b * py0 + s * .02 * Math.sin(u * 14 - tid * .8);
                    ut[o + 2] = w * .5; ut[o + 3] = .9; ut[o + 4] = .56;
                }
            }
        },
    };
};
