// Tegningen forklarer seg selv: leddene står på greinene, og delene av huset er innganger til det som ligger bak dem i appen.
const LEDD = ['Deg', 'Foreldre', 'Besteforeldre', 'Oldeforeldre'];
const INNGANGER = [ // navn, side i husappen, punktet på huset (se former.js), og om lappen står over eller under
    { navn: 'Vedlikehold', til: 'vedlikehold', punkt: [-5.2, 6.98, 0], opp: 1 },
    { navn: 'Rom', til: 'rom', punkt: [-2.95, 4.45, 3.78], opp: 1 },
    { navn: 'Saker', til: 'saker', punkt: [2.95, 3.9, 3.78], opp: 1 },
    { navn: 'El', til: 'kurser', punkt: [-4.9, .9, 3.78], opp: 0 },
    { navn: 'Plan', til: 'plan', punkt: [-.2, .05, 3.78], opp: 0 },
];
(() => {
    const NS = 'http://www.w3.org/2000/svg', svg = document.getElementById('streker'), klem = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, myk = x => x * x * (3 - 2 * x);
    const lag = (navn, foreldre, href) => {
        const e = document.createElement(href ? 'a' : 'span'); e.className = 'lapp'; e.textContent = navn; if (href) e.href = href; foreldre.append(e);
        const vei = document.createElementNS(NS, 'path'), prikk = document.createElementNS(NS, 'circle'); prikk.setAttribute('r', 4); svg.append(vei, prikk);
        return { e, vei, prikk, b: 0 };
    };
    const ledd = LEDD.map(n => lag(n, document.getElementById('ledd'))), inn = INNGANGER.map(i => ({ ...i, ...lag(i.navn, document.getElementById('innganger'), '/hus/#' + i.til) }));
    /** Fra punktet (x, y) på tegningen til lappen, som har venstre kant i lx og midten i ly */
    const sett = (l, vis, x, y, lx, ly, loddrett) => {
        const synlig = vis > .01;
        l.e.style.visibility = synlig ? 'visible' : 'hidden'; l.vei.style.display = l.prikk.style.display = synlig ? '' : 'none';
        if (!synlig) return;
        const s = myk(klem(vis * 1.6)), ex = loddrett ? x : lx - 7, ey = loddrett ? ly + (ly < y ? 14 : -14) : ly;
        l.vei.setAttribute('d', `M${x.toFixed(1)} ${y.toFixed(1)}L${bland(x, ex, s).toFixed(1)} ${bland(y, ey, s).toFixed(1)}`);
        l.prikk.setAttribute('cx', x); l.prikk.setAttribute('cy', y); l.prikk.setAttribute('r', 4 * klem(vis * 4));
        l.e.style.opacity = myk(klem(vis * 2 - 1)); l.e.style.transform = `translate(${lx.toFixed(1)}px,${(ly - 14).toFixed(1)}px)`;
    };
    const naar = (p, j, i, n) => klem((klem((p - j - .86) / .14) * (1 - klem((p - j - 1) / .06))) * (1 + n * .22) - i * .22);
    window.VED_BILDE = ({ p, former, A, N, M, W, H, smal, marg }) => {
        for (const l of [...ledd, ...inn]) if (!l.b) l.b = l.e.offsetWidth;
        // Leddene: punktet der tråden lengst til høyre går inn i neste ledd
        let over = 0; // lappene står under hverandre, med det øverste leddet øverst
        for (let i = ledd.length - 1; i >= 0; i--) {
            const l = ledd[i];
            const vis = naar(p, 0, i, ledd.length), o = ((N - 1) * M + Math.round((.4 + .6 * (i + 2) / 9) * (M - 1))) * FELT, x = A[o], y = A[o + 1];
            const lx = Math.min(x + (smal ? 24 : W * .032), W - marg - l.b), ly = Math.max(y + (smal ? 22 : 34), over + (smal ? 24 : 30)); over = ly;
            sett(l, vis, x, y, lx, ly, false);
        }
        const hus = former[2];
        if (!hus || !hus.punkt) return;
        // Inngangene: lappene over huset står på én linje, i den rekkefølgen punktene står nå, og skyver på hverandre når de blir for nære
        const tak = Math.min(hus.punkt(-7.6, 7, 0)[1], hus.punkt(7.6, 7, 0)[1], hus.punkt(5.75, 8.05, 0)[1]), under = Math.max(hus.punkt(4.9, 0, 8.9)[1], hus.punkt(6.2, 0, 8.9)[1], hus.rot.y);
        for (const opp of [1, 0]) {
            const rad = inn.filter(l => l.opp === opp).map(l => { const [x, y] = hus.punkt(...l.punkt); return { l, x, y, lx: x - l.b / 2 }; }).sort((a, b) => a.x - b.x);
            for (let r = 0; r < 6; r++) for (let i = 1; i < rad.length; i++) { const f = rad[i - 1].lx + rad[i - 1].l.b + 18 - rad[i].lx; if (f > 0) { rad[i - 1].lx -= f / 2; rad[i].lx += f / 2; } }
            for (const { l, x, y, lx } of rad) sett(l, naar(p, 1, inn.indexOf(l), inn.length), x, y, klem(lx, marg, W - marg - l.b), opp ? tak - (smal ? 34 : 46) : smal ? hus.rot.y + 34 : under + 12, true);
        }
    };
})();
