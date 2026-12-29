// Felles for forslagene som ikke ruller gjennom formene: trådene går fra det de er, til en ny form, når noen velger den.
//
//   Motor({ lerret, N, maal(W, H, smal, M), ord(m) })
//     maal gir tilbake { former: [{ form, dx, dy, sky, slor }] } og kalles på nytt når vinduet endrer størrelse
//     ord tegner bokstavene for hvert bilde og bruker m.tegnOrd
//   motor.velg(i)   gå til form nummer i
function Motor({ lerret, N, maal, ord }) {
    const rot = document.documentElement, rolig = matchMedia('(prefers-reduced-motion: reduce)');
    const klem = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, jamn = x => x * x * x * (x * (x * 6 - 15) + 10);
    const M = innerWidth < 700 ? 72 : 104, T = Tegner(lerret, N, M);
    rot.classList.remove('venter');
    if (!T) return null;
    rot.classList.add('levende');
    const m = { T, M, N, W: 0, H: 0, tett: 1, smal: false, tid: 40, inn: rolig.matches ? 1 : 0, rolig, klem, jamn, pek: { x: -1e4, y: -1e4, tx: 0, ty: 0, paa: 0, maal: 0, sist: -1e9 }, nf: 0 };
    let former = [], valgt = 0, t = 1, skyhet = 1, kvalitet = 1, tregt = 0, rammer = 0;

    const nyeMaal = () => {
        m.W = rot.clientWidth; m.H = rot.clientHeight; m.smal = m.W < m.H * .85; m.tett = Math.min(devicePixelRatio || 1, 2);
        m.lerretH = lerret.offsetHeight;
        lerret.width = Math.round(m.W * m.tett); lerret.height = Math.round(m.lerretH * m.tett);
        m.marg = parseFloat(getComputedStyle(document.getElementById('meny')).paddingLeft);
        former = maal(m.W, m.H, m.smal, M).former;
    };

    const A = new Float32Array(N * M * FELT), Bf = new Float32Array(N * M * FELT), Fr = new Float32Array(N * M * FELT), av = new Float32Array(N * M * 4);
    const X = new Float32Array(N * M), Y = new Float32Array(N * M), skjul = new Float32Array(N * M);
    const nole = Float32Array.from({ length: N }, (_, i) => .06 + .05 * Math.sin(i * .11) + .03 * Math.sin(i * .43));
    let sidelengs = 0;
    const traader = dt => {
        const f = former[valgt], dx0 = f.dx || 0, dy0 = f.dy || 0, tt = m.tett * kvalitet, { pek, H } = m;
        // Huset legger seg først flatt på bakken, og reiser seg så
        const bygges = f.form.flater && t < 1, tt1 = bygges ? klem(t / .6) : t;
        f.form.gjor(Bf, m.tid, sidelengs, bygges ? .39 + .61 * klem((t - .5) / .5) : undefined);
        const flater = f.form.flater && f.form, R = m.smal ? 95 : 165, R2 = 1 / (R * R), DYTT = (m.smal ? 34 : 62) * pek.paa;
        for (let i = 0, n = 0, o = 0; i < N; i++) for (let k = 0; k < M; k++, n++, o += FELT) {
            const u = k / (M - 1), e = tt1 >= 1 ? 1 : jamn(klem((tt1 - (u * .8 + nole[i]) * .42) / .5)), buk = e * (1 - e) * 4;
            let x = Bf[o] + dx0, y = Bf[o + 1] + dy0;
            if (e < 1) {
                x = bland(Fr[o], x, e) + buk * H * .05 * Math.sin(u * 5 + i * .02 + 1); y = bland(Fr[o + 1], y, e) - buk * H * .06 * Math.sin(u * 6.3 + i * .013);
                for (let c = 2; c < FELT; c++) A[o + c] = bland(Fr[o + c], Bf[o + c], e);
            } else for (let c = 2; c < FELT; c++) A[o + c] = Bf[o + c];
            if (m.inn < 1) { const a = jamn(klem(m.inn * 1.75 - .5 - u * .28)); y = bland(H * .52, y, a); A[o + 4] = bland(.1, A[o + 4], a); A[o + 2] *= a; }
            A[o] = x; A[o + 1] = y;
            const fast = f.fast ? f.fast(i) : 0; // et hus gir ikke etter, det dreier seg i stedet
            skjul[n] = flater ? klem(e * 8 - 7) * (fast || 1) : 0;
            const q = n * 4, dx = x - pek.x, dy = y - pek.y, d2 = (dx * dx + dy * dy) * R2;
            let mx = 0, my = 0;
            if (d2 < 5 && DYTT > .1 && !fast) { const g = Math.exp(-d2) * DYTT / Math.sqrt(d2 / R2 + 900); mx = dx * g; my = dy * g; }
            if (dt) {
                av[q + 2] += ((mx - av[q]) * 70 - av[q + 2] * 10.5) * dt; av[q + 3] += ((my - av[q + 1]) * 70 - av[q + 3] * 10.5) * dt;
                av[q] += av[q + 2] * dt; av[q + 1] += av[q + 3] * dt;
            }
            X[n] = (x + av[q]) * tt; Y[n] = (y + av[q + 1]) * tt;
        }
        T.streker(X, Y, A, tt, flater ? flater.dybde : null, skjul, null, null);
        if (!flater || t < .6) return null;
        const p = flater.flater();
        if (dx0 || dy0) for (let i = 0; i < p.length; i += 3) { p[i] += dx0; p[i + 1] += dy0; }
        return p;
    };

    /** Tegner et ord som kjenner pekeren. vekt(i) er vekten hver bokstav har fra før, og kraft hvor mye pekeren får virke. */
    m.tegnOrd = (o, x, y, str, L, vekt, bredde, kraft, linje, dt) => {
        const cy = y - Skrift.storHoyde * str / 2, R = Math.max(str * .62, 60), { pek } = m;
        for (let i = 0; i < o.n; i++) {
            const dx = (x + o.midt[i] * str - pek.x) / R, dy = (cy - pek.y) / (R * .8), b = .5 + .5 * Math.sin(m.tid * .8 - i * .75 - linje * 1.1);
            const g = Math.max(Math.exp(-(dx * dx + dy * dy)) * pek.paa, b * b * .2 * (1 - .6 * pek.paa) * (rolig.matches ? 0 : 1)) * kraft;
            if (dt) { o.f[i] += ((g - o.g[i]) * 42 - o.f[i] * 9.5) * dt; o.g[i] += o.f[i] * dt; }
            o.w[i] = klem(vekt(i) + o.g[i] * 280, Skrift.minst, Skrift.mest); o.b[i] = bredde + o.g[i] * 46;
        }
        o.fyll(L);
        for (let i = 0; i < o.n; i++) m.nf = Skrift.tegnTil(T.flater, m.nf, o.tegn[i], o.w[i], o.b[i], (x + o.x[i] * str) * m.tett, y * m.tett, str * m.tett);
    };
    m.tynnest = str => Skrift.tynnest(1.35 / (str * m.tett));

    let slor0;
    const ramme = dt => {
        m.nf = 0; ord(m, dt);
        const flater = traader(dt), f = former[valgt];
        slor0 = f.slor || slor0 || former.find(x => x.slor).slor;
        const mot = f.sky ? 1 : 0; skyhet = dt ? skyhet + (mot - skyhet) * (1 - Math.exp(-dt * (mot ? 1.6 : 5))) : mot;
        const lag = [0, N, skyhet, bland(.85, .92, skyhet)];
        T.bilde({ W: m.W, H: m.lerretH, tid: m.tid, kvalitet, nf: m.nf, front: m.inn < 1 ? klem(m.inn * 2.4) * 1.1 : 1e4, romlig: flater, lys: m.pek, slor: slor0, lag: f.form.lag ? f.form.lag(lag, jamn(t)) : [lag], hinne: f.sky ? jamn(klem((t - .82) / .18)) * jamn(klem(m.inn * 2.2 - 1.1)) : 0 });
    };

    let gaar = false, forrige = 0, liv = 0;
    const slag = naa => {
        gaar = false;
        if (T.tapt || document.hidden) return;
        if (rolig.matches) { t = 1; m.inn = 1; m.pek.paa = 0; ramme(0); if (m.etter) m.etter(former[valgt]); return; }
        const ms = naa - forrige, dt = forrige ? Math.min(.034, ms / 1000) : .016;
        if (forrige && ms < 250 && ++rammer > 12) { tregt = tregt ? bland(tregt, ms, .08) : ms; if (rammer > 40) { if (tregt > 24 && kvalitet > .5) kvalitet *= .7; rammer = 0; tregt = 0; } }
        forrige = naa; m.tid += dt; m.inn = klem(m.inn + dt / 1.7); t = klem(t + dt / (former[valgt].form.flater ? 1.35 : 1.1));
        if (m.inn < 1 || t < 1) liv = naa;
        const { pek } = m, f = 1 - Math.exp(-dt * 9);
        pek.x += (pek.tx - pek.x) * f; pek.y += (pek.ty - pek.y) * f; pek.paa += (pek.maal - pek.paa) * (1 - Math.exp(-dt * (pek.maal ? 5 : 2.5)));
        sidelengs += ((pek.maal ? pek.x / m.W * 2 - 1 : 0) - sidelengs) * (1 - Math.exp(-dt * 2));
        if (m.hver) m.hver(dt);
        ramme(dt); if (m.etter) m.etter(former[valgt]);
        if (naa - Math.max(liv, pek.sist) < 30000) vekk(); else forrige = 0; // siden hviler når ingenting skjer
    };
    const vekk = () => { if (gaar) return; gaar = true; if (!forrige) liv = performance.now(); requestAnimationFrame(slag); };
    m.vekk = () => { liv = performance.now(); vekk(); };
    m.velg = i => { if (i === valgt) return; Fr.set(A); valgt = i; t = 0; m.vekk(); };
    Object.defineProperty(m, 'valgt', { get: () => valgt });
    Object.defineProperty(m, 'framme', { get: () => t }); // 1 når trådene er helt framme ved formen

    const flytt = e => { const p = m.pek; if (p.paa < .02 && !p.maal) { p.x = e.clientX; p.y = e.clientY; } p.tx = e.clientX; p.ty = e.clientY; p.maal = 1; p.sist = performance.now(); vekk(); };
    const slipp = () => { m.pek.maal = 0; };
    addEventListener('pointermove', flytt, { passive: true }); addEventListener('pointerdown', flytt, { passive: true });
    addEventListener('pointerup', e => e.pointerType !== 'mouse' && slipp()); addEventListener('pointercancel', slipp); rot.addEventListener('pointerleave', slipp);
    addEventListener('resize', () => { nyeMaal(); m.vekk(); }); addEventListener('scroll', vekk, { passive: true });
    document.addEventListener('visibilitychange', () => { forrige = 0; m.vekk(); }); rolig.addEventListener('change', m.vekk);
    T.vekk = vekk;
    m.start = () => { const klar = document.fonts.check('16px "Google Sans Flex"'); nyeMaal(); if (!klar) document.fonts.ready.then(() => { nyeMaal(); m.vekk(); }); m.vekk(); };
    return m;
}
