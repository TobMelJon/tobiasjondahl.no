(() => {
    const rot = document.documentElement, lerret = document.getElementById('felt');
    const rolig = matchMedia('(prefers-reduced-motion: reduce)');
    const klem = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x;

    /* ---------- Innholdet, fra prosjekter.js ---------- */
    const meny = document.querySelector('#meny nav'), hjem = document.querySelector('.hjem'), merke = document.getElementById('merke');
    const el = (tag, klasse, tekst, href) => { const e = document.createElement(tag); if (klasse) e.className = klasse; if (tekst) e.textContent = tekst; if (href) e.href = href; return e; };
    const om = document.getElementById('om'); // delen om meg står i index.html, og har ikke noe eget punkt i menyen
    const iMeny = [...PROSJEKTER, SLUTT], vises = [...PROSJEKTER, ...(om ? [{ navn: om.querySelector('h2').textContent, om: [...om.querySelectorAll('.tekst > *')], form: OMFORM }] : []), SLUTT];
    meny.replaceChildren(...iMeny.map(p => { const a = el('a', '', p.navn, p.lenke); a.dataset.navn = p.navn; return a; }));

    const N = 128, M = innerWidth < 700 ? 72 : 104;
    const T = Tegner(lerret, N, M);
    rot.classList.remove('venter');
    if (!T) return; // da står siden som ren tekst

    document.getElementById('prosjekter').replaceChildren(...vises.map(p => {
        const del = el('section', 'prosjekt'), flate = el('div', 'flate'), tekst = el('div', 'tekst');
        const tittel = el('a', 'tittel', '', p.lenke); // selve ordet i lerretet kan også trykkes på
        tittel.tabIndex = -1; tittel.setAttribute('aria-hidden', 'true');
        if (p.om) { // ingen lenke, bare teksten
            tekst.append(...p.om); flate.append(el('h2', '', p.navn), tekst); del.append(flate);
            return del;
        }
        if (p === SLUTT) tekst.classList.add('liten'); else tekst.append(el('p', '', p.setning));
        if (om && p === SLUTT) { // ordet trådene skriver, er lenken, og teksten under er en del av den
            tittel.className = 'tittel skrevet'; tittel.removeAttribute('tabindex'); tittel.removeAttribute('aria-hidden');
            tittel.append(el('span', 'skjult', p.navn + ': '), el('span', 'under', p.tekst));
        } else tekst.append(el('a', '', p.tekst || `Åpne ${p.navn}`, p.lenke));
        if (p.gammel) tekst.append(el('a', '', 'Den gamle nettsiden', p.gammel));
        flate.append(el('h2', '', p.navn), tittel, tekst);
        del.append(flate);
        return del;
    }));
    rot.classList.add('levende');
    const deler = [...document.querySelectorAll('.prosjekt')].map((del, i) => ({ del, tekst: del.querySelector('.tekst'), tittel: del.querySelector('.tittel'), lenker: [...del.querySelectorAll('a')], ord: new Skrift.Ord(vises[i].navn) }));
    const navn = ['Tobias', 'Mellum', 'Jondahl'].map(t => new Skrift.Ord(t));

    /* ---------- Mål ---------- */
    let W, H, tett, feltTett, smal, former, sted = {}, slutt = [], kvalitet = 1, menyPunkter;
    const VEKT = Skrift.navn, TUNG = Skrift.tittel;
    // Den tynneste vekten som fortsatt gir en hel strek på denne skjermen
    const tynnest = str => Skrift.tynnest(1.35 / (str * tett));
    const maal = () => {
        const linje = meny.parentElement;
        linje.classList.remove('trang');
        linje.classList.toggle('trang', hjem.offsetWidth + 24 > meny.getBoundingClientRect().left - hjem.offsetLeft || meny.scrollWidth > meny.clientWidth + 1);
        const nyW = rot.clientWidth, nyH = document.querySelector('.navn').offsetHeight;
        W = nyW; H = nyH; smal = W < H * .85;
        const hoyde = lerret.offsetHeight;
        tett = Math.min(devicePixelRatio || 1, 2);
        lerret.width = Math.round(W * tett); lerret.height = Math.round(hoyde * tett);
        maal.hoyde = hoyde;

        // Navnet: tre linjer som fyller bredden, så høye som skjermen tåler
        const marg = parseFloat(getComputedStyle(document.getElementById('meny')).paddingLeft);
        const cap = Skrift.storHoyde, over = Skrift.over, luft = (smal ? .075 : .055) + over; // luft mellom linjene, i em. over er det l og b stikker opp over de store bokstavene
        const plass = H - 58 - marg * (smal ? 1.4 : 1);
        let str = plass / (3 * cap + 2 * luft + over + .02);
        const trangest = Math.max(...navn.map(o => o.naturlig(VEKT, smal ? 30 : 62)));
        str = Math.min(str, (W - 2 * marg) / trangest);
        // På svært brede skjermer strekker ikke bokstavene til. Da er linjene fortsatt like lange, men kortere enn skjermen.
        const L = Math.min((W - 2 * marg) / str, ...navn.map(o => o.naturlig(VEKT, 138)));
        const topp = 58 + over * str;
        sted.navn = { x: marg, str, L, y: [0, 1, 2].map(i => topp + str * (cap + i * (cap + luft))) };

        const bunn = sted.navn.y[2];
        former = [FORMER.baand(N, M, W, H, smal, smal ? bunn + (H - bunn) * .4 : H * .56), ...vises.map(p => (FORMER[p.form] || FORMER.enkel)(N, M, W, H, smal, p.navn))];

        // Titlene: på strekene når det er plass, under dem på mobil
        sted.titler = deler.map((d, i) => {
            const f = former[i + 1].rot || { x: W * .6, y: H * .8 };
            let t;
            const skrift = former[i + 1].boks;
            if (skrift) { // trådene skriver ordet selv, så her trengs bare plassen til lenken
                Object.assign(d.tittel.style, { left: Math.max(0, skrift.x) + 'px', top: skrift.y + 'px', width: Math.min(W, skrift.b) + 'px', height: f.y - skrift.y + 76 + 'px' });
                Object.assign(d.tekst.style, { left: marg + 'px', right: marg + 'px', top: f.y + 96 + 'px' });
                return null;
            }
            if (f.stor) t = former[i + 1].tittel(d.ord, marg);
            else if (smal) {
                const h = Math.min(H * .115, 120, (W - 2 * marg) / d.ord.naturlig(TUNG, 32) * cap), bredde = Math.min(W - 2 * marg, d.ord.naturlig(TUNG, 125) * h / cap);
                t = { x: marg, str: h / cap, bredde, y: f.y + 34 + h + (f.under || 0) };
            } else {
                const plass = Math.min(f.venstre ? f.venstre - marg - 24 : f.x - marg - H * .2, W * .47), em = d.ord.naturlig(TUNG, 112);
                const h = Math.min(H * .15, plass / em * cap), bredde = em * h / cap;
                t = { x: marg, str: h / cap, bredde, y: f.y - (former[i + 1].rot ? Math.max(40, Math.max(...d.ord.tegn.map(c => Skrift.rekker(c)[1])) * h / cap + 24) : 0) }; // en g skal ikke ned i streken
            }
            t.L = t.bredde / t.str;
            if (d.tittel) Object.assign(d.tittel.style, { left: t.x + 'px', top: t.y - t.str * .76 + 'px', width: t.bredde + 'px', height: t.str * .78 + 'px' });
            Object.assign(d.tekst.style, { left: t.x + 'px', top: (smal && !f.stor ? t.y + 26 + Math.max(0, Math.max(...d.ord.tegn.map(c => Skrift.rekker(c)[1])) * t.str - 8) : f.y + (smal ? 28 : 40)) + 'px', right: smal ? marg + 'px' : 'auto' });
            return t;
        });

        // Hvor i rullingen hver form står ferdig
        slutt = [0, ...deler.map(d => d.del.offsetTop + d.del.offsetHeight - H * 1.35)];
        const boks = meny.parentElement.getBoundingClientRect();
        menyPunkter = [[marg, 0], ...[...meny.children].map(a => { const r = a.getBoundingClientRect(); return [r.left - boks.left + meny.scrollLeft, r.width]; }), [W - marg, 0]];
        if (om) { const n = iMeny.length, a = menyPunkter[n - 1], b = menyPunkter[n]; menyPunkter.splice(n, 0, [(a[0] + a[1] + b[0]) / 2, 0]); } // streken i menyen er borte mens delen om meg vises
        maal.meny = meny.scrollWidth - meny.clientWidth;
    };

    /* ---------- Peker ---------- */
    const pek = { x: -1e4, y: -1e4, paa: 0, maal: 0, tx: 0, ty: 0, sist: -1e9 };
    const flytt = e => { if (pek.paa < .02 && !pek.maal) { pek.x = e.clientX; pek.y = e.clientY; } pek.tx = e.clientX; pek.ty = e.clientY; pek.maal = 1; pek.sist = performance.now(); vekk(); };
    addEventListener('pointermove', flytt, { passive: true });
    addEventListener('pointerdown', flytt, { passive: true });
    addEventListener('touchmove', e => flytt(e.touches[0]), { passive: true }); // pointermove stopper når siden ruller
    const slipp = () => { pek.maal = 0; };
    addEventListener('pointerup', e => e.pointerType !== 'mouse' && slipp()); addEventListener('touchend', slipp);
    rot.addEventListener('pointerleave', slipp);

    /* ---------- Tegning ---------- */
    const A = new Float32Array(N * M * FELT), Bf = new Float32Array(N * M * FELT);
    const av = new Float32Array(N * M * 4); // hvor langt pekeren har dyttet hvert punkt, og farten
    const skjul = new Float32Array(N * M), dyp = new Float32Array(N * M);
    let romlig = null, snor = null, hvile = 0; // hvile går mot 1 når alt skal falle til ro
    const X = new Float32Array(N * M), Y = new Float32Array(N * M);
    const tilfeldig = Float32Array.from({ length: N }, (_, i) => .5 + .3 * Math.sin(i * .11) + .2 * Math.sin(i * .043 + 2));
    const rekke = Float32Array.from({ length: M }, (_, k) => k / (M - 1));

    const jamn = x => x * x * x * (x * (x * 6 - 15) + 10);
    /* Snorene: først synker den gamle formen tilbake langs seg selv, ned i streken den vokste opp av. Så løper hver tråd langs bakken
       til sin plass og tegner sin del av den nye formen.
       Veien er bakken (M punkter), svingen inn (STILK punkter) og den nye formen (M punkter), og tråden er alltid M punkter av den. */
    const Sn = new Float32Array(N * M * FELT), STILK = Math.round(M * .22), LOP = .24, tatt = new Float32Array(M * FELT);
    const synk = (t, bunn) => {
        const s0 = klem(t / .32);
        for (let i = 0; i < N; i++) {
            const a0 = i * M * FELT, s = jamn(klem(s0 * 1.35 - .35 * (1 - i / N)));
            let b = 0; // så langt ligger tråden allerede på bakken
            while (b < M - 1 && A[a0 + b * FELT + 1] > bunn - 26) b++;
            for (let c = 0; c < M * FELT; c++) tatt[c] = A[a0 + c];
            for (let k = 0, o = a0; k < M; k++, o += FELT) {
                const j = k * (1 - s * (1 - b / (M - 1))), h = Math.min(M - 2, Math.floor(j)), r = j - h, q = h * FELT;
                for (let c = 0; c < FELT; c++) A[o + c] = tatt[q + c] + (tatt[q + FELT + c] - tatt[q + c]) * r;
                const over = bunn - A[o + 1]; // grenene siger mens de trekkes ned
                if (over > 0) A[o + 1] += over * .3 * s;
            }
        }
    };
    const snorer = (t, fra, mot) => {
        synk(t, fra.rot ? fra.rot.y : H * 2);
        for (let i = 0; i < N; i++) {
            const tur = mot.tur[i];
            if (tur < 0) continue;
            const a0 = i * M * FELT, a = a0 + (M - 1) * FELT, x3 = Bf[a0], y3 = Bf[a0 + 1];
            const ende = x3 - H * .2, e = jamn(klem((t - .1 - .06 * (1 - i / N)) / .19)), y0 = mot.rot.y + (i / N - .5) * 5;
            for (let k = 0, o = a0; k < M; k++, o += FELT) { // langs bakken, tett i tett
                A[o] += (bland(-W * .1, ende, k / (M - 1)) - A[o]) * e; A[o + 1] += (y0 - A[o + 1]) * e;
                A[o + 2] *= 1 - e; A[o + 3] += (1 - A[o + 3]) * e; A[o + 4] += (.7 - A[o + 4]) * e;
            }
            const s = klem((t - .21 - tur * .07) / LOP), skyv = (s * s * (3 - 2 * s) * .6 + s * .4) * (M - 1 + STILK), x0 = A[a], xm = (x0 + x3) / 2;
            for (let k = 0, o = a0, n = i * M; k < M; k++, o += FELT, n++) {
                let j = k + skyv;
                if (j <= M - 1) { // fortsatt i den gamle formen
                    const h = Math.min(M - 2, Math.floor(j)), r = j - h, q = a0 + h * FELT;
                    for (let c = 0; c < FELT; c++) Sn[o + c] = A[q + c] + (A[q + FELT + c] - A[q + c]) * r;
                    skjul[n] = klem(t * 6 - 2.4); dyp[n] = mot.midt; continue;
                } else if (j < M - 1 + STILK) {
                    const r = (j - M + 1) / STILK, m = 1 - r, b0 = m * m * m, b1 = 3 * m * m * r, b2 = 3 * m * r * r, b3 = r * r * r;
                    Sn[o] = b0 * x0 + (b1 + b2) * xm + b3 * x3; Sn[o + 1] = A[a + 1] + (y3 - A[a + 1]) * (1.5 * b1 + 1.5 * b2 + 3 * b3) / 3;
                    for (let c = 2; c < FELT; c++) Sn[o + c] = A[a + c] + (Bf[a0 + c] - A[a + c]) * r;
                    skjul[n] = klem(t * 6 - 2.4); dyp[n] = bland(mot.midt, mot.dybde[i * M], r); continue;
                } else {          // inne i den nye: punktene står på hjørnene, bare tuppen beveger seg
                    j -= M - 1 + STILK;
                    const h = Math.min(M - 1, Math.floor(j + 1e-4)), r = k === M - 1 && h < M - 1 ? j - h : 0, q = a0 + h * FELT;
                    for (let c = 0; c < FELT; c++) Sn[o + c] = r ? Bf[q + c] + (Bf[q + FELT + c] - Bf[q + c]) * r : Bf[q + c];
                    skjul[n] = 1; dyp[n] = r ? mot.dybde[i * M + h] + (mot.dybde[i * M + h + 1] - mot.dybde[i * M + h]) * r : mot.dybde[i * M + h];
                    continue;
                }
            }
        }
    };

    /* Den andre veien: når formen ligger flatt, trekkes trådene ut av den, løper mot venstre langs bakken og kommer inn igjen som den neste formen.
       Har den neste formen føtter (fot), løper trådene dit i stedet og reiser seg derfra, synlige hele veien. */
    const DRAG = Math.round(M * .7), STI = Math.round(M * .34); // de siste STI punktene av veien går fra streken og opp
    // Fra streken og opp dit formen begynner: tråden slipper bakken i fot, og svinger inn i samme retning som linjen den skal tegne
    const reis = (o, a0, a, g, y3, r) => {
        const sx = Bf[a0], sy = Bf[a0 + 1], tx = Bf[a0 + 2 * FELT] - sx, ty = Bf[a0 + 2 * FELT + 1] - sy, l = Math.hypot(tx, ty) || 1, h = y3 - sy, d = Math.min(H * .2, h * .45 + 12);
        const m = 1 - r, b0 = m * m * m, b1 = 3 * m * m * r, b2 = 3 * m * r * r, b3 = r * r * r;
        Sn[o] = b0 * g + b1 * (g + (sx < g ? -d : d)) + b2 * (sx - tx / l * d) + b3 * sx; Sn[o + 1] = (b0 + b1) * y3 + b2 * Math.min(y3, sy - ty / l * d) + b3 * sy;
        for (let c = 2; c < FELT; c++) Sn[o + c] = bland(A[a + c], Bf[a0 + c], r);
    };
    const losne = (t, fra, mot, tur) => {
        for (let i = 0; i < N; i++) {
            if (tur[i] < 0) continue;
            const g = mot.fot ? mot.fot[i] : NaN, opp = g === g; // g er foten; uten den kommer tråden inn fra venstre kant
            const s = mot.orden ? klem((t - .3 - mot.orden[i] * .2) / .48) : klem((t - .02 - tur[i] * .1 - .32) / .54), skyv = s * s * (1.5 - .5 * s) * (M - 1 + DRAG);
            const a0 = i * M * FELT, a = a0 + (M - 1) * FELT, x0 = A[a], y0 = A[a + 1], y3 = mot.rot.y, x3 = opp ? g : -W * .15, x1 = bland(x0, x3, .33), x2 = opp ? g + (Bf[a0] < g ? 1 : -1) * H * .16 : bland(x0, x3, .6), LANGS = opp ? DRAG - STI : DRAG;
            for (let k = 0, o = a0, n = i * M; k < M; k++, o += FELT, n++) {
                let j = k + skyv;
                if (j <= M - 1) { // punktene står på hjørnene, bare enden beveger seg
                    const h = Math.min(M - 1, Math.floor(j + 1e-4)), r = !k && h < M - 1 ? j - h : 0, q = a0 + h * FELT;
                    for (let c = 0; c < FELT; c++) Sn[o + c] = r ? A[q + c] + (A[q + FELT + c] - A[q + c]) * r : A[q + c];
                    skjul[n] = 1; dyp[n] = fra.dybde[i * M + h];
                } else if (j < M - 1 + DRAG) {
                    skjul[n] = klem(1 - (j - M + 1) / DRAG * 12); dyp[n] = fra.dybde[i * M + M - 1];
                    if (j > M - 1 + LANGS) { reis(o, a0, a, g, y3, (j - M + 1 - LANGS) / STI); continue; }
                    const r = (j - M + 1) / LANGS, m = 1 - r, b0 = m * m * m, b1 = 3 * m * m * r, b2 = 3 * m * r * r, b3 = r * r * r;
                    Sn[o] = b0 * x0 + b1 * x1 + b2 * x2 + b3 * x3; Sn[o + 1] = b0 * y0 + b1 * bland(y0, y3, .7) + (b2 + b3) * y3;
                    for (let c = 2; c < FELT; c++) Sn[o + c] = A[a + c];
                } else {
                    j -= M - 1 + DRAG;
                    const h = Math.min(M - 2, Math.floor(j)), r = j - h, q = a0 + h * FELT;
                    for (let c = 0; c < FELT; c++) Sn[o + c] = Bf[q + c] + (Bf[q + FELT + c] - Bf[q + c]) * r;
                    skjul[n] = 0; dyp[n] = 0;
                }
            }
        }
    };

    const punkter = (p, tid, dt, inn) => {
        const i0 = Math.min(former.length - 1, Math.floor(p)), t = p - i0;
        const to = t > 0 && i0 + 1 < former.length, fra = former[i0], mot = to ? former[i0 + 1] : null;
        const slipp = to && !mot.tur && fra.losner && mot.rot ? fra.turUt || fra.tur : null;
        fra.gjor(A, tid, sidelengs, slipp ? 1 - .64 * klem(t / .5) : undefined); // synker ned samme vei som den kom opp
        if (to) mot.gjor(Bf, tid, sidelengs, mot.tur ? t : undefined);
        const tur = snor = mot && mot.tur;
        if (tur) snorer(t, fra, mot);
        if (slipp) { losne(t, fra, mot, slipp); snor = slipp; }
        romlig = fra.flater ? fra : mot && mot.flater ? mot : null; // formen som skjuler det som ligger bak
        const ETTER = .52, R = smal ? 95 : 165, R2 = 1 / (R * R), DYTT = (smal ? 34 : 62) * pek.paa * (1 - .75 * Math.min(1, former[former.length - 1].trykk || 0)); // ordet «kontakt» skal kunne leses mens pekeren står på det
        const k1 = 70, c1 = 10.5, midt = H * .52;
        for (let i = 0, n = 0, o = 0; i < N; i++) {
            const nole = tilfeldig[i] * .1;
            for (let k = 0; k < M; k++, n++, o += FELT) {
                let x = A[o], y = A[o + 1];
                if (!(snor && snor[i] >= 0)) skjul[n] = romlig ? 1 : 0;
                if (snor && snor[i] >= 0) { x = Sn[o]; y = Sn[o + 1]; A[o + 2] = Sn[o + 2]; A[o + 3] = Sn[o + 3]; A[o + 4] = Sn[o + 4]; } else if (to) {
                    // Roten går først, resten av tråden følger etter
                    const e = tur ? jamn(klem((t - .07 - rekke[k] * .05) / .2)) : jamn(klem((t - (rekke[k] * .88 + nole) * ETTER) / (1 - ETTER)));
                    const buk = snor ? 0 : e * (1 - e) * 4;
                    if (romlig) skjul[n] = tur ? klem(t * 6 - 2.4) : romlig === mot ? klem(e * 8 - 7) : klem(1 - e * 8);
                    x = bland(x, Bf[o], e) + buk * H * .05 * Math.sin(rekke[k] * 5 + i * .02 + 1);
                    y = bland(y, Bf[o + 1], e) - buk * H * .07 * Math.sin(rekke[k] * 6.3 + i * .013);
                    A[o + 2] = bland(A[o + 2], Bf[o + 2], e); A[o + 3] = bland(A[o + 3], Bf[o + 3], e); A[o + 4] = bland(A[o + 4], Bf[o + 4], e);
                }
                if (inn < 1) { // åpningen: én strek som åpner seg
                    const a = jamn(klem((inn * 1.75 - .5 - rekke[k] * .28)));
                    y = bland(midt, y, a); A[o + 4] = bland(.1, A[o + 4], a); A[o + 2] *= a;
                }
                // Pekeren. En form med vegger gir ikke etter, den dreier seg i stedet
                const q = n * 4, dx = x - pek.x, dy = y - pek.y, d2 = (dx * dx + dy * dy) * R2;
                let mx = 0, my = 0;
                if (d2 < 5 && DYTT > .1) { const g = Math.exp(-d2) * DYTT * (1 - skjul[n]) / Math.sqrt(d2 * R * R + 900); mx = dx * g; my = dy * g; }
                if (dt) {
                    av[q + 2] += ((mx - av[q]) * k1 - av[q + 2] * c1) * dt; av[q + 3] += ((my - av[q + 1]) * k1 - av[q + 3] * c1) * dt;
                    av[q] += av[q + 2] * dt; av[q + 1] += av[q + 3] * dt;
                }
                X[n] = (x + av[q]) * feltTett; Y[n] = (y + av[q + 1]) * feltTett;
            }
        }
        T.streker(X, Y, A, feltTett, romlig && romlig.dybde, skjul, snor, dyp);
    };

    /** Et ord som kjenner pekeren. vekt(i) er vekten hver bokstav har fra før. */
    const settOrd = (ord, x, y, str, L, vekt, bredde, dt, tid, linje, kraft) => {
        const cap = Skrift.storHoyde * str, cy = y - cap / 2, R = Math.max(str * .62, 60);
        for (let i = 0; i < ord.n; i++) {
            const dx = (x + ord.midt[i] * str - pek.x) / R, dy = (cy - pek.y) / (R * .8);
            const bolge = .5 + .5 * Math.sin(tid * .8 - i * .75 - linje * 1.1);
            const m = Math.max(Math.exp(-(dx * dx + dy * dy)) * pek.paa, bolge * bolge * .2 * (1 - .6 * pek.paa) * (1 - hvile)) * kraft;
            if (dt) { ord.f[i] += ((m - ord.g[i]) * 42 - ord.f[i] * 9.5) * dt; ord.g[i] += ord.f[i] * dt; }
            const g = ord.g[i];
            ord.w[i] = klem(vekt(i) + g * 280 * kraft, Skrift.minst, Skrift.mest);
            ord.b[i] = bredde + g * 46;
        }
        ord.fyll(L);
    };

    // Ordet «kontakt» kjenner pekeren, markøren og fingeren
    const lenke = document.querySelector('.skrevet'), trykket = () => lenke.matches(':active') ? 1.3 : lenke.matches(':focus-visible') || matchMedia('(hover: hover)').matches && lenke.matches(':hover') ? 1 : 0;
    if (lenke) lenke.addEventListener('click', () => { try { sessionStorage.fraOrdet = 1; } catch { /* privat modus */ } }); // kontaktsiden begynner med ordet
    if (lenke) for (const h of ['pointerenter', 'pointerleave', 'pointerdown', 'pointerup', 'pointercancel', 'focus', 'blur']) lenke.addEventListener(h, () => { sistLiv = performance.now(); vekk(); });

    const ramme = (tid, dt, p, rull, inn) => {
        feltTett = tett * kvalitet;
        punkter(p, tid, dt, inn);
        let nf = 0;
        const s = tett, sett = sted.navn, tynt = tynnest(sett.str);
        // Navnet følger rullingen ut og blir tynt som strekene på veien
        const ut = klem(rull / (H * .8));
        if (rull < H * 1.05) navn.forEach((ord, l) => {
            settOrd(ord, sett.x, sett.y[l] - rull, sett.str, sett.L, i => {
                const kom = jamn(klem(inn * 2.1 - .75 - i * .055 - l * .09));
                return tynt + (VEKT - tynt) * kom * (1 - jamn(klem(ut * 1.5 - (ord.n - i) * .045 - (2 - l) * .06)));
            }, 100, dt, tid, l, (1 - ut) * inn);
            for (let i = 0; i < ord.n; i++) nf = Skrift.tegnTil(T.flater, nf, ord.tegn[i], ord.w[i], ord.b[i], (sett.x + ord.x[i] * sett.str) * s, (sett.y[l] - rull) * s, sett.str * s);
        });
        // Titlene kommer langs streken fra venstre, tynne først
        deler.forEach((d, j) => {
            const t = sted.titler[j], inn2 = p - j;
            const vis = klem((inn2 - (smal ? .37 : .47)) / (smal ? .55 : .48)), av2 = klem((p - j - 1) / .36); // inn fra venstre, ut mot høyre langs samme strek
            d.tekst.style.setProperty('--vis', (klem((inn2 - .8) / .2) * (1 - klem(av2 * 3))).toFixed(3));
            if (d.tittel) d.tittel.style.pointerEvents = inn2 > .9 && av2 < .2 ? 'auto' : 'none';
            d.tekst.style.pointerEvents = inn2 > .85 && av2 < .3 ? 'auto' : 'none';
            if (!t) { d.tittel.style.setProperty('--vis', klem((inn2 - .86) / .14).toFixed(3)); return; }
            if (vis <= 0 || av2 >= 1) return;
            const n = d.ord.n, tung = former[j + 1].rot.stor ? VEKT : TUNG, gaa = i => { const e = klem(av2 * 1.5 - (n - 1 - i) / n * .5); return e * e * e; }, kom = i => 1 - Math.pow(1 - klem(vis * 1.6 - (n - 1 - i) / n * .6), 3);
            settOrd(d.ord, t.x, t.y, t.str, t.L, i => tynnest(t.str) + (tung - tynnest(t.str)) * jamn(klem(kom(i) * 1.5 - .5)) * (1 - jamn(klem(av2 * 2.4 - (n - 1 - i) / n * .6))), 90, dt, tid, 0, vis * (1 - av2));
            for (let i = 0; i < n; i++) {
                const x = t.x + d.ord.x[i] * t.str - (1 - kom(i)) * (t.x + t.bredde + t.str) + gaa(i) * (W - t.x + t.str);
                nf = Skrift.tegnTil(T.flater, nf, d.ord.tegn[i], d.ord.w[i], d.ord.b[i], x * s, t.y * s, t.str * s);
            }
        });

        const siste = former[former.length - 1];
        if (siste.boks) siste.trykk = dt ? siste.trykk + (trykket() - siste.trykk) * (1 - Math.exp(-dt * 9)) : trykket();
        const lag = [0, N, 1 - jamn(klem(p * 1.6 - .2)), bland(.92, .85, klem(p * 1.4 - .2))];
        T.bilde({
            W, H: maal.hoyde, tid, kvalitet, nf, front: inn < 1 ? klem(inn * 2.4) * 1.1 : 1e4, romlig: romlig && romlig.flater(), lys: pek,
            slor: former[0].slor, lag: siste.lag ? siste.lag(lag, jamn(klem(p - former.length + 2))) : [lag],
            hinne: jamn(klem(1 - p * 2.2)) * jamn(klem(inn * 2.2 - 1.1)), // den finnes bare i skyen
        });
        if (window.VED_BILDE) VED_BILDE({ p, former, A, N, M, W, H, smal, marg: sted.navn.x }); // for sider som legger noe oppå tegningen
    };

    /* ---------- Menyen ---------- */
    const settMeny = p => {
        const i = Math.min(menyPunkter.length - 1, Math.floor(p)), e = jamn(klem((p - i - .35) / .6));
        const a = menyPunkter[i], b = menyPunkter[Math.min(menyPunkter.length - 1, i + 1)];
        // Streken strekker seg mot neste punkt før den slipper det forrige
        const v = bland(a[0], b[0], e * e), h = bland(a[0] + a[1], b[0] + b[1], 1 - (1 - e) * (1 - e));
        const skyv = maal.meny > 1 ? klem((v + h) / 2 - W * .62, 0, maal.meny) : 0; // en lang meny følger med
        if (skyv !== settMeny.skyv) meny.scrollLeft = settMeny.skyv = skyv;
        merke.style.transform = `translateX(${(v - skyv).toFixed(1)}px) scaleX(${Math.max(0, h - v).toFixed(1)})`;
        [...meny.children].forEach((a, j) => { a.style.fontWeight = Math.round(400 + 300 * jamn(klem(1 - Math.abs(p - (om && j === iMeny.length - 1 ? j + 2 : j + 1)) * 2.2))); });
        const n = klem((p - .3) / .3);
        hjem.style.clipPath = `inset(0 ${((1 - jamn(n)) * 100).toFixed(1)}% 0 0)`;
        hjem.style.visibility = n > 0 ? '' : 'hidden';
    };

    /* ---------- Gangen ---------- */
    let mykt = scrollY, sidelengs = 0, forrige = 0, tid = 40, start = 0, gaar = false;
    const fremdrift = y => { let i = 0; while (i < slutt.length - 1 && y >= slutt[i + 1]) i++; const fra = slutt[i] + (i ? H * .35 : 0); return i >= slutt.length - 1 ? i : i + klem((y - fra) / (slutt[i + 1] - fra)); }; // hver form står litt før den slipper
    let foerste = scrollY < 40 && !rolig.matches;
    try { if (sessionStorage.sett) foerste = false; sessionStorage.sett = 1; } catch { /* privat modus */ }
    const APNING = 1900;

    /* Når det går tregt, tegnes trådene grovere mens noe rører seg. Når alt er i ro, tegnes ett skarpt bilde, og så hviler siden. */
    let nivaa = 1, foer = 0, tregt = 0, rammer = 0, laast = location.search.includes('skarp'), forsok = 0, iRo = false, sistLiv = 0, rolige = 0, sover = false;
    const paser = ms => {
        if (laast || ms > 250 || ++rammer < 12) return;
        tregt = tregt ? bland(tregt, ms, .08) : ms;
        if (rammer < 40) return;
        rammer = 0;
        if (foer && tregt > foer * .9) { nivaa = Math.min(1, nivaa / .7); laast = true; } // hjalp ikke, så da er det noe annet som bremser
        else if (tregt > 24 && nivaa > .4) { foer = tregt; nivaa *= .7; } else foer = 0;
        tregt = 0;
    };

    const slag = naa => {
        gaar = false;
        if (T.tapt || document.hidden) return;
        if (rolig.matches) { // stille bilder: hver form står ferdig, og bytter når man ruller forbi
            const p = Math.round(fremdrift(scrollY));
            pek.paa = 0; kvalitet = 1; ramme(40, 0, p, p ? H * 2 : 0, 1); settMeny(p);
            return;
        }
        const inn0 = !foerste, dt = Math.min(.034, (naa - forrige) / 1000 || .016);
        if (forrige) paser(naa - forrige);
        // På slutten av siden, eller når ingenting har skjedd på et halvt minutt, faller alt til ro, og da tegnes det ikke mer
        const stille = naa - Math.max(sistLiv, pek.sist), tilRo = inn0 && stille > (fremdrift(mykt) >= slutt.length - 1 ? 1500 : 30000);
        hvile = klem(hvile + (tilRo ? dt / 1.6 : -dt / .5));
        forrige = naa; tid += dt * (1 - hvile);
        if (!start) start = naa;
        const inn = foerste ? klem((naa - start) / APNING) : 1;
        if (inn >= 1) foerste = false;
        mykt += (scrollY - mykt) * (1 - Math.exp(-dt * 8.5));
        if (Math.abs(scrollY - mykt) < .05) mykt = scrollY;
        if (mykt !== scrollY || inn < 1) sistLiv = naa;
        if (nivaa < 1 && naa - Math.max(sistLiv, pek.sist) > 1100) {
            const p = fremdrift(mykt);
            kvalitet = 1; ramme(tid, dt, p, mykt, inn); settMeny(p);
            iRo = true; return;
        }
        kvalitet = nivaa;
        // Uten peker går det en svak bølge gjennom av seg selv
        if (!pek.maal && naa - pek.sist > 1400) { const a = tid * .33; pek.tx = W * (.5 + .42 * Math.sin(a)); pek.ty = H * (.5 + .3 * Math.sin(a * 1.62 + 1)); if (pek.paa < .02) { pek.x = pek.tx; pek.y = pek.ty; } }
        const styrke = pek.maal ? 1 : naa - pek.sist > 1400 && fremdrift(mykt) < slutt.length - 1.1 ? .22 * (1 - hvile) : 0, f = 1 - Math.exp(-dt * 9);
        pek.x += (pek.tx - pek.x) * f; pek.y += (pek.ty - pek.y) * f;
        pek.paa += (styrke * (inn >= 1 ? 1 : 0) - pek.paa) * (1 - Math.exp(-dt * (styrke > pek.paa ? 5 : 2.5)));
        sidelengs += ((pek.maal ? pek.x / W * 2 - 1 : 0) - sidelengs) * (1 - Math.exp(-dt * 2));
        const p = fremdrift(mykt);
        if (hvile >= 1 && rolige++ > 90) { kvalitet = 1; ramme(tid, dt, p, mykt, inn); rolige = 0; forrige = 0; sover = true; return; }
        if (hvile < 1) rolige = 0;
        ramme(tid, dt, p, mykt, inn); settMeny(p);
        vekk();
    };
    const vekk = () => {
        if (gaar) return;
        if (sover) { sover = false; sistLiv = performance.now(); }
        if (iRo) { // etter en hvil prøves et trinn skarpere, i tilfelle det bare var noe forbigående
            iRo = false; forrige = 0; rammer = 0; tregt = 0; foer = 0; sistLiv = performance.now();
            if (!laast && forsok++ < 3) nivaa = nivaa / .7 > .95 ? 1 : nivaa / .7;
        }
        gaar = true;
        requestAnimationFrame(slag);
    };

    let bredde = 0;
    addEventListener('resize', () => { if (innerWidth === bredde && 'ontouchstart' in window && Math.abs(document.querySelector('.navn').offsetHeight - H) < 2) return; bredde = innerWidth; maal(); vekk(); });
    document.addEventListener('visibilitychange', () => { forrige = 0; vekk(); });
    addEventListener('scroll', vekk, { passive: true });
    rolig.addEventListener('change', vekk);
    // Med tastatur: rull til formen som hører til lenken
    deler.forEach((d, i) => d.lenker.forEach(l => l.addEventListener('focus', () => { if (l.matches(':focus-visible')) scrollTo({ top: slutt[i + 1] + 2, behavior: 'instant' }); })));
    hjem.addEventListener('click', e => { e.preventDefault(); scrollTo({ top: 0, behavior: rolig.matches ? 'auto' : 'smooth' }); });

    T.vekk = vekk;
    const skriftKlar = document.fonts.check('16px "Google Sans Flex"'); // da er målene riktige med en gang
    maal(); bredde = innerWidth;
    const hit = om && { '#om': slutt.length - 2, '#kontakt': slutt.length - 1 }[location.hash]; // rett til en av de siste delene
    if (hit) { scrollTo({ top: slutt[hit] + 2, behavior: 'instant' }); mykt = scrollY; foerste = false; }
    if (!skriftKlar) document.fonts.ready.then(() => { maal(); vekk(); });
    vekk();
})();
