// 404-siden: tre knipper av tråder som løper inn fra venstre og ender i løse lufta. Endene leter etter pekeren.
(() => {
    const rot = document.documentElement, lerret = document.getElementById('felt'), bunn = document.querySelector('.bunn');
    const rolig = matchMedia('(prefers-reduced-motion: reduce)'), klem = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;
    const N = 128, M = innerWidth < 700 ? 72 : 104, T = Tegner(lerret, N, M);
    rot.classList.remove('venter');
    if (!T) return; // da står siden som ren tekst
    rot.classList.add('levende');

    const KNIPPER = [[0, 46], [46, 90], [90, 128]], r = terning(4);
    const traad = Array.from({ length: N }, (_, i) => { const j = KNIPPER.findIndex(k => i < k[1]), [a, b] = KNIPPER[j]; return { j, v: (i - a) / (b - a - 1) * 2 - 1, ende: .72 + .28 * r(), fase: r() * 6.28, bend: r() - .5 }; });
    const ord = new Skrift.Ord('404'), cap = Skrift.storHoyde, VEKT = Skrift.navn;
    let W, H, tett, str, L, marg, y0, smal;
    const maal = () => {
        W = rot.clientWidth; H = lerret.offsetHeight; smal = W < H * .85; tett = Math.min(devicePixelRatio || 1, 2);
        lerret.width = Math.round(W * tett); lerret.height = Math.round(H * tett);
        marg = parseFloat(getComputedStyle(document.getElementById('meny')).paddingLeft);
        // Ordet fyller bredden, og er så høyt som plassen over teksten tåler
        const ledig = bunn.getBoundingClientRect().top + scrollY + 24 - 58, over = Math.max(0, Skrift.over);
        str = Math.min((ledig - (smal ? 40 : 20)) / (cap + over), (W - 2 * marg) / ord.naturlig(VEKT, smal ? 32 : 62));
        L = Math.min((W - 2 * marg) / str, ord.naturlig(VEKT, 138));
        y0 = smal ? 58 + (ledig + (cap + over) * str) / 2 : 58 + (cap + over) * str;
    };

    const pek = { x: 0, y: 0, tx: 0, ty: 0, paa: 0, maal: 0, sist: -1e9 };
    const flytt = e => { if (pek.paa < .02 && !pek.maal) { pek.x = e.clientX; pek.y = e.clientY; } pek.tx = e.clientX; pek.ty = e.clientY; pek.maal = 1; pek.sist = performance.now(); vekk(); };
    addEventListener('pointermove', flytt, { passive: true }); addEventListener('pointerdown', flytt, { passive: true });
    addEventListener('pointerup', e => e.pointerType !== 'mouse' && (pek.maal = 0)); addEventListener('pointercancel', () => { pek.maal = 0; });
    rot.addEventListener('pointerleave', () => { pek.maal = 0; });

    const A = new Float32Array(N * M * FELT), X = new Float32Array(N * M), Y = new Float32Array(N * M), skjul = new Float32Array(N * M);
    const slor = KNIPPER, PLASS = [[.6, .3], [.9, .56], [.74, .84]]; // hvor hvert knippe slutter, og hvor høyt i ordet det løper
    const ramme = (tid, dt, inn) => {
        const hoy = cap * str;
        for (let i = 0, n = 0, o = 0; i < N; i++) {
            const t = traad[i], [px, py] = PLASS[t.j], ex = W * px * t.ende + W * .1 * t.v * t.bend, y = y0 - hoy * (1 - py), sprik = hoy * (.2 + .1 * t.j) * t.v + hoy * .16 * t.bend;
            // Enden svaier for seg selv, og strekker seg mot pekeren når den er der
            const sx = Math.sin(tid * .5 + t.fase) * W * .012, sy = Math.sin(tid * .37 + t.fase * 1.7) * hoy * .05, dx = Math.max(pek.x - ex, -W * .1), dy = pek.y - y - sprik, d = Math.hypot(dx, dy) || 1, drag = pek.paa * Math.min(.62 * d, (smal ? .5 : .3) * W) / d * (.75 + .25 * t.ende);
            for (let k = 0; k < M; k++, n++, o += FELT) {
                const u = k / (M - 1), los = mjuk(.3, 1, u), e = los * los, g = 1 - Math.pow(1 - inn, 2 + t.ende);
                const x = bland(-W * .08, ex, u) * g - W * .08 * (1 - g) + (sx + dx * drag) * e;
                const vri = Math.sin(u * 7 + t.j * 2 + tid * .12), z = Math.cos(u * 7 + t.j * 2 + tid * .12) * t.v;
                X[n] = x * tett; Y[n] = (y + hoy * (.045 * vri * t.v * (1 - e) + .05 * Math.sin(u * 5 + t.j * 1.9 + tid * .17)) + (sprik + sy + dy * drag) * e) * tett;
                A[o + 2] = klemt(z + (t.v > .2 ? .35 : -.1)); A[o + 3] = 1; A[o + 4] = (.62 + .2 * z) * (1 - .75 * mjuk(.9, 1, u));
            }
        }
        T.streker(X, Y, A, tett, null, skjul, null, null);
        for (let i = 0; i < ord.n; i++) {
            const R = Math.max(str * .62, 60), ax = (marg + ord.midt[i] * str - pek.x) / R, ay = (y0 - hoy / 2 - pek.y) / (R * .8), b = .5 + .5 * Math.sin(tid * .8 - i * .75), m = Math.max(Math.exp(-(ax * ax + ay * ay)) * pek.paa, b * b * .2 * (1 - .6 * pek.paa));
            if (dt) { ord.f[i] += ((m - ord.g[i]) * 42 - ord.f[i] * 9.5) * dt; ord.g[i] += ord.f[i] * dt; }
            ord.w[i] = klem(VEKT + ord.g[i] * 280, Skrift.minst, Skrift.mest); ord.b[i] = 100 + ord.g[i] * 46;
        }
        ord.fyll(L);
        let nf = 0; for (let i = 0; i < ord.n; i++) nf = Skrift.tegnTil(T.flater, nf, ord.tegn[i], ord.w[i], ord.b[i], (marg + ord.x[i] * str) * tett, (y0 - scrollY) * tett, str * tett);
        T.bilde({ W, H, tid, kvalitet: 1, nf, front: 1e4, lys: pek, slor, lag: [[0, N, 1, .92]], hinne: 0 });
    };

    let gaar = false, forrige = 0, tid = 40, inn = rolig.matches ? 1 : 0, liv = 0;
    const slag = naa => {
        gaar = false; if (T.tapt || document.hidden) return;
        if (rolig.matches) { pek.paa = 0; ramme(40, 0, 1); return; }
        const dt = forrige ? Math.min(.034, (naa - forrige) / 1000) : .016; forrige = naa; tid += dt; inn = klem(inn + dt / 1.5); if (inn < 1) liv = naa;
        const f = 1 - Math.exp(-dt * 7); pek.x += (pek.tx - pek.x) * f; pek.y += (pek.ty - pek.y) * f; pek.paa += (pek.maal - pek.paa) * (1 - Math.exp(-dt * (pek.maal ? 4 : 2)));
        ramme(tid, dt, inn);
        if (naa - Math.max(liv, pek.sist) < 45000) vekk(); else forrige = 0; // siden hviler når ingenting skjer
    };
    const vekk = () => { if (!gaar) { gaar = true; if (!forrige) liv = performance.now(); requestAnimationFrame(slag); } };
    T.vekk = vekk;
    addEventListener('resize', () => { maal(); vekk(); }); addEventListener('scroll', vekk, { passive: true });
    document.addEventListener('visibilitychange', () => { forrige = 0; vekk(); }); rolig.addEventListener('change', vekk);
    maal(); document.fonts.ready.then(() => { maal(); vekk(); }); vekk();
})();
