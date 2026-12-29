// Trådene skriver: «kontakt» nederst på forsiden. Ordet er lenken til /kontakt/, og kontaktsiden begynner med det samme ordet. Hentes etter former.js.
//
// Bokstavene er veier for en skrå penn, i et rutenett der små bokstaver er 1 høye, y oppover. Skriften står på streken og er en del av den.
// Tråden har få punkter, så ordet er delt på flere knipper som tar hver sine bokstaver. Tverrstreker og prikker er egne, små knipper.
const PENN = {
    k: { b: 1.34, v: [[.3, .42], [.6, 1.2], [.74, 2], [.6, 2.42], [.42, 2.05], [.36, 1.2], [.33, .04], [.42, .5], [.7, .98], [.92, .84], [.78, .58], [.52, .5], [.7, .4], [.88, .08], [1.1, .04]] },
    o: { b: 1.06, v: [[.36, .72], [.6, .97], [.34, .92], [.15, .48], [.36, .03], [.7, .16], [.8, .62], [.6, .97], [.84, .84]] },
    n: { b: 1.2, v: [[.12, .92], [.27, .82], [.29, .04], [.38, .55], [.64, .97], [.86, .84], [.89, .4], [1, .04]] },
    t: { b: .82, v: [[.24, .75], [.42, 1.78], [.38, 1.1], [.36, .32], [.52, .02]], bar: [.06, .82, 1.13] },
    a: { b: 1.12, v: [[.5, .9], [.72, .9], [.42, .98], [.14, .5], [.32, .03], [.6, .28], [.79, .95], [.75, .36], [.9, .03]] },
    T: { b: 1.05, v: [[.78, 2.3], [.7, 1.3], [.58, .3], [.76, .02], [.94, .1]], bar: [-.05, 1.5, 2.3] },
    b: { b: 1.08, v: [[.3, .42], [.6, 1.2], [.74, 2], [.6, 2.42], [.42, 2.05], [.35, 1.2], [.32, .3], [.54, .02], [.84, .3], [.8, .8], [.62, .92], [.9, .78]] },
    i: { b: .66, v: [[.2, .5], [.36, .98], [.33, .42], [.47, .04]], prikk: [.44, 1.5] },
    s: { b: 1, v: [[.2, .45], [.46, 1.06], [.52, .72], [.66, .3], [.44, .02], [.24, .14], [.5, .04], [.8, .06]] },
};
FORMER.skriv = (N, M, W, H, smal, ord, plass) => {
    const GRUNN = 10, INN = 6, UT = 4, tegn = [...ord], SMAA = 9;
    const rot = plass.rot, start = [];
    let bredde = 0;
    for (const c of tegn) { start.push(bredde); bredde += PENN[c].b; }
    const topp = Math.max(...tegn.map(c => Math.max(...PENN[c].v.map(p => p[1])))) + .2;
    // Høyere enn brede på telefon, så ordet fyller mer
    const s = Math.min(plass.bredde / (bredde + .2), (rot.y - plass.tak) / topp), h = Math.min(s * (smal ? 1.45 : 1.12), (rot.y - plass.tak) / topp), x0 = plass.x - bredde * s / 2, y0 = rot.y - .15 * s;
    const px = (p, i) => [x0 + (start[i] + p[0]) * s, y0 - p[1] * h];

    /* ---------- Hvem skriver hva ---------- */
    const veier = [], smaa = [];
    tegn.forEach((c, i) => {
        const { bar, prikk } = PENN[c];
        if (bar) smaa.push({ fra: px([bar[0], bar[2] - .03], i), til: px([bar[1], bar[2] + .03], i), i });
        if (prikk) { const p = px(prikk, i); smaa.push({ fra: [p[0] - .02 * s, p[1] - .09 * h], til: [p[0] + .03 * s, p[1] + .08 * h], i }); }
    });
    const KNIPPER = Math.min(5, Math.ceil(tegn.length * 46 / (M - INN - UT))), SKRIFT = N - GRUNN - smaa.length * SMAA;
    for (let j = 0; j < KNIPPER; j++) {
        const a = Math.round(j * tegn.length / KNIPPER), b = Math.round((j + 1) * tegn.length / KNIPPER), v = [];
        if (a) v.push(px(PENN[tegn[a - 1]].v.at(-2), a - 1), px(PENN[tegn[a - 1]].v.at(-1), a - 1)); else v.push([x0 - .5 * s, rot.y], [x0 - .1 * s, rot.y - .07 * h]);
        for (let i = a; i < b; i++) for (const p of PENN[tegn[i]].v) v.push(px(p, i));
        if (b === tegn.length) v.push([x0 + (bredde + .1) * s, rot.y - .04 * h], [x0 + (bredde + .5) * s, rot.y]);
        // En jevn kurve gjennom punktene, og flest punkter der den svinger
        const fin = [], mid = v.map((p, k) => k ? Math.sqrt(Math.hypot(p[0] - v[k - 1][0], p[1] - v[k - 1][1])) : 0);
        for (let k = 0; k < v.length - 1; k++) {
            const p1 = v[k], p2 = v[k + 1], p0 = v[k - 1] || p1, p3 = v[k + 2] || p2, d1 = mid[k] || mid[k + 1], d2 = mid[k + 1], d3 = mid[k + 2] || d2; // sentripetal, så den ikke slår krøll i skarpe vendinger
            const tan = m => [d2 * ((p1[m] - p0[m]) / d1 - (p2[m] - p0[m]) / (d1 + d2) + (p2[m] - p1[m]) / d2), d2 * ((p2[m] - p1[m]) / d2 - (p3[m] - p1[m]) / (d2 + d3) + (p3[m] - p2[m]) / d3)];
            const [tx, ty] = [tan(0), tan(1)];
            for (let f = 0; f < 24; f++) { const t = f / 24, t2 = t * t, t3 = t2 * t, a0 = 2 * t3 - 3 * t2 + 1, a1 = t3 - 2 * t2 + t, a2 = 3 * t2 - 2 * t3, a3 = t3 - t2; fin.push([a0 * p1[0] + a1 * tx[0] + a2 * p2[0] + a3 * tx[1], a0 * p1[1] + a1 * ty[0] + a2 * p2[1] + a3 * ty[1]]); }
        }
        fin.push(v[v.length - 1]);
        const lengde = [0], vinkel = k => Math.atan2(fin[k + 1][1] - fin[k][1], fin[k + 1][0] - fin[k][0]);
        for (let k = 1; k < fin.length; k++) {
            const dv = k < fin.length - 1 ? vinkel(k) - vinkel(k - 1) : 0, sving = Math.abs(Math.atan2(Math.sin(dv), Math.cos(dv)));
            const l = Math.hypot(fin[k][0] - fin[k - 1][0], fin[k][1] - fin[k - 1][1]); lengde.push(lengde[k - 1] + l + 1.6 * Math.sqrt(sving * l * s));
        }
        const siste = b === tegn.length, inn = a ? 0 : INN, ut = siste ? UT : 0, midt = M - inn - ut, P = [];
        // Det første knippet kommer inn langs streken og blir en del av den. De andre reiser seg fra streken der de skal skrive (se fot)
        for (let k = 0; k < inn; k++) P.push([bland(-W * .1, fin[0][0], 1 - Math.pow(1 - k / INN, 2.4)), rot.y]);
        for (let k = 0, q = 0; k < midt; k++) {
            const l = k / (midt - 1) * lengde[lengde.length - 1];
            while (q < lengde.length - 2 && lengde[q + 1] < l) q++;
            const f = (l - lengde[q]) / (lengde[q + 1] - lengde[q]); P.push([bland(fin[q][0], fin[q + 1][0], f), bland(fin[q][1], fin[q + 1][1], f)]);
        }
        const e = P[P.length - 1];
        for (let k = 1; k <= ut; k++) P.push([bland(e[0], W * 1.1, Math.pow(k / ut, 2.6)), rot.y]);
        veier.push({ P, fra: Math.round(j * SKRIFT / KNIPPER), til: Math.round((j + 1) * SKRIFT / KNIPPER), foerst: !a, siste });
    }

    const c = Math.cos(.62), sn = -Math.sin(.62), hele = [];
    for (let i = 0; i < N; i++) hele.push(i < SKRIFT ? veier.find(v => i < v.til) : i < N - GRUNN ? smaa[Math.floor((i - SKRIFT) / SMAA)] : null);
    // Der tråden slipper streken, og når den skal av sted: ordet skrives fra venstre mot høyre, og strekene over t-ene til slutt
    const fot = Float32Array.from(hele, v => !v || v.foerst ? NaN : (v.P ? v.P[0][0] : v.fra[0]) - .35 * s), orden = Float32Array.from(hele, v => !v ? 0 : v.P ? .8 * veier.indexOf(v) / KNIPPER : .7 + .3 * v.i / tegn.length);
    return {
        fot, orden, rot, boks: { x: x0 - .15 * s, y: y0 - (topp - .1) * h, b: (bredde + .3) * s, h: (topp - .1) * h },
        trykk: 0, // 1 når pekeren eller markøren står på ordet: pennen blir bredere og fargene lyser opp
        lag([fra, til, sky, glod]) { return [[fra, til, sky, glod + .12 * this.trykk]]; },
        gjor(ut, tid) {
            const penn = s * (.33 + .11 * this.trykk), tykk = Math.max(.9, Math.min(1.7, penn / (SKRIFT / KNIPPER) * 1.12));
            for (let i = 0, o = 0; i < N; i++) {
                const v = hele[i];
                if (!v) { // streken
                    const y = rot.y + (i - N + GRUNN - 4.5) * (.32 + .22 * this.trykk);
                    for (let k = 0; k < M; k++, o += FELT) { ut[o] = bland(-W * .1, W * 1.1, k / (M - 1)); ut[o + 1] = y; ut[o + 2] = 0; ut[o + 3] = .9; ut[o + 4] = .8; }
                } else if (v.P) {
                    const w = (i - v.fra) / (v.til - v.fra - 1) * 2 - 1;
                    for (let k = 0; k < M; k++, o += FELT) {
                        const [x, y] = v.P[k], u = k / (M - 1);
                        const smalt = (v.foerst ? mjuk(INN - 4, INN + 3, k) : 1) * (v.siste ? 1 - mjuk(M - UT - 11, M - UT, k) : 1), b = penn * .5 * w * bland(.06, 1 + .1 * Math.sin(u * 9 - tid * .5), smalt);
                        ut[o] = x + b * c; ut[o + 1] = y + b * sn + s * .016 * smalt * Math.sin(u * 14 - tid * .8);
                        ut[o + 2] = w * .5; ut[o + 3] = tykk; ut[o + 4] = .62;
                    }
                } else { // tverrstrek eller prikk
                    const w = ((i - SKRIFT) % SMAA) / (SMAA - 1) * 2 - 1, b = penn * .36 * w;
                    for (let k = 0; k < M; k++, o += FELT) {
                        const l = k / (M - 1);
                        ut[o] = bland(v.fra[0], v.til[0], l) + b * c; ut[o + 1] = bland(v.fra[1], v.til[1], l) + b * sn;
                        ut[o + 2] = 0; ut[o + 3] = Math.max(1, penn * .72 / SMAA * 1.15); ut[o + 4] = .66;
                    }
                }
            }
        },
    };
};

/* Slutten av forsiden */
FORMER.kontakt = (N, M, W, H, smal) => {
    const rot = smal ? { x: W * .5, y: H * .52 } : { x: W * .5, y: Math.min(H * .79, H - 180) }, marg = Math.max(18, Math.min(56, W * .028));
    return FORMER.skriv(N, M, W, H, smal, 'kontakt', { rot, x: W * .5, bredde: Math.min(W - 2 * marg, smal ? 1e4 : W * .72), tak: smal ? 90 : 84 });
};
if (typeof SLUTT !== 'undefined' && document.getElementById('om')) SLUTT.form = 'kontakt';
