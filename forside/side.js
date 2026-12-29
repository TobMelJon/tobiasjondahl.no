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
        tekst.append(el('a', '', p.tekst || `Åpne ${p.navn}`, p.lenke));
        if (p.gammel) tekst.append(el('a', '', 'Den gamle nettsiden', p.gammel));
        flate.append(el('h2', '', p.navn), tittel, tekst);
        del.append(flate);
        return del;
    }));
    rot.classList.add('levende');
    const deler = [...document.querySelectorAll('.prosjekt')].map((del, i) => ({ del, tekst: del.querySelector('.tekst'), tittel: del.querySelector('.tittel'), lenker: [...del.querySelectorAll('a')], ord: new Skrift.Ord(vises[i].navn) }));
    const navn = ['Tobias', 'Mellum', 'Jondahl'].map(t => new Skrift.Ord(t));

    /* ---------- Mål ---------- */
    // Hvor i fargeflakene (se tone i tegner-dogn.js) midten av formen ligger, og hvor stor den er der: på bred skjerm og på høykant
    const MOENSTER = { tre: [[.724, .688, .472], [.243, .985, .376]], hus: [[1.124, .666, .251], [.343, 1.008, .254]], avtrykk: [[1.115, .47, .195], [.334, .68, .271]] };
    let fest = [], W, H, tett, feltTett, smal, former, sted = {}, slutt = [], kvalitet = 1, menyPunkter;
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

        // Fargene følger formen og ikke skjermen: flakene legges etter midten og størrelsen på strekene, så hver form har samme farger overalt
        fest = former.map((f, i) => {
            const m = i && MOENSTER[vises[i - 1].form]; if (!m) return null;
            const [mx, my, ms] = m[smal ? 1 : 0], F = new Float32Array(N * M * FELT); f.gjor(F, 0, 0);
            let l = 0, x = 0, y = 0, xy = 0;
            for (let i = 0; i < N; i++) for (let k = 1; k < M; k++) {
                const o = (i * M + k) * FELT, v = Math.hypot(F[o] - F[o - FELT], F[o + 1] - F[o + 1 - FELT]) * F[o + 3] * F[o + 4];
                l += v; x += F[o] * v; y += F[o + 1] * v; xy += (F[o] * F[o] + F[o + 1] * F[o + 1]) * v;
            }
            x /= l; y /= l; const s = ms / Math.sqrt(xy / l - x * x - y * y);
            return [mx - x * s, my - y * s, s];
        });

        // Titlene: på strekene når det er plass, under dem på mobil
        sted.titler = deler.map((d, i) => {
            const f = former[i + 1].rot || { x: W * .6, y: H * .8 };
            let t;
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
    let romlig = null, hvile = 0; // hvile går mot 1 når alt skal falle til ro
    const X = new Float32Array(N * M), Y = new Float32Array(N * M);
    const tilfeldig = Float32Array.from({ length: N }, (_, i) => .5 + .3 * Math.sin(i * .11) + .2 * Math.sin(i * .043 + 2));
    const rekke = Float32Array.from({ length: M }, (_, k) => k / (M - 1));

    const jamn = x => x * x * x * (x * (x * 6 - 15) + 10);
    /* Å bygge en form: trådene ligger i en elv som bølger inn fra venstre, aldri som en rett strek. Hver tråd løper av sted når det er dens tur, reiser seg fra elva og tegner
       sin del av formen, til hele tråden er brukt opp. Baklengs trekker den seg ut igjen samme vei.
       Veien er elva (M punkter), svingen opp (STI punkter) og formen (M punkter), og tråden er alltid M punkter av den. */
    const Sn = new Float32Array(N * M * FELT), STI = Math.round(M * .34), tatt = new Float32Array(M * FELT), ALLE = new Float32Array(N), SPREDT = .62;
    const elv = (i, u, tid, x1, y0, ut) => {
        const v = i / N - .5, luft = 1 - .3 * mjuk(.6, 1, u);
        ut[0] = bland(-W * .14, x1, u);
        ut[1] = y0 + H * luft * (.055 * Math.sin(u * 7.4 - tid * .4 + v) + v * .15 * Math.cos(u * 5.6 + v * 1.6 - tid * .27) - .025 - .12 * (1 - u) * (1 - u));
    };
    const fotTil = (form, F, i) => (form.fot ? form.fot[i] : F[i * M * FELT] - H * .05) - H * .1;
    const E = [0, 0], P = [0, 0];
    /** Tråd i når formen er bygd så langt som s. F er formen, x1 og y0 er der elva slutter. */
    const bygg = (form, F, s, i, tid, x1, y0) => {
        const q = klem((s - form.tur[i] * SPREDT) / (1 - SPREDT)), skyv = (.35 * q + .65 * q * q * (3 - 2 * q)) * (M - 1 + STI), a0 = i * M * FELT;
        elv(i, 1, tid, x1, y0, E);
        const sx = F[a0], sy = F[a0 + 1], tx = F[a0 + 2 * FELT] - sx, ty = F[a0 + 2 * FELT + 1] - sy, l = Math.hypot(tx, ty) || 1, d = Math.hypot(sx - E[0], sy - E[1]) * .42;
        for (let k = 0, o = a0, n = i * M; k < M; k++, o += FELT, n++) {
            let j = k + skyv;
            if (j <= M - 1) {
                elv(i, j / (M - 1), tid, x1, y0, P);
                Sn[o] = P[0]; Sn[o + 1] = P[1]; Sn[o + 2] = 0; Sn[o + 3] = .9; Sn[o + 4] = .68; skjul[n] = 0; dyp[n] = 0;
            } else if (j < M - 1 + STI) { // slipper elva, og svinger inn i samme retning som linjen den skal tegne
                const r = (j - M + 1) / STI, m = 1 - r, b0 = m * m * m, b1 = 3 * m * m * r, b2 = 3 * m * r * r, b3 = r * r * r;
                Sn[o] = b0 * E[0] + b1 * (E[0] + d) + b2 * (sx - tx / l * d) + b3 * sx; Sn[o + 1] = b0 * E[1] + b1 * E[1] + b2 * Math.min(Math.max(E[1], sy), sy - ty / l * d) + b3 * sy;
                Sn[o + 2] = F[a0 + 2] * r; Sn[o + 3] = bland(.9, F[a0 + 3], r); Sn[o + 4] = bland(.68, F[a0 + 4], r);
                skjul[n] = form.dybde ? klem(r * 3 - 2) : 0; dyp[n] = form.dybde ? form.dybde[i * M] * r : 0;
            } else { // inne i formen: punktene står på hjørnene, bare tuppen beveger seg
                j -= M - 1 + STI;
                const h = Math.min(M - 1, Math.floor(j + 1e-4)), r = k === M - 1 && h < M - 1 ? j - h : 0, c0 = a0 + h * FELT;
                for (let c = 0; c < FELT; c++) Sn[o + c] = r ? bland(F[c0 + c], F[c0 + FELT + c], r) : F[c0 + c];
                skjul[n] = form.dybde ? 1 : 0; dyp[n] = form.dybde ? form.dybde[i * M + h] : 0;
            }
        }
    };
    // Treet og andre former som ikke bygges, synker ned langs seg selv før trådene blir til elva
    const synk = (s0, bunn) => {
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
    /** Fra én form til den neste når minst en av dem bygges. ned og opp er hvor mye som står av den gamle og den nye. */
    const strom = (t, fra, mot, ned, opp, tid) => {
        if (!fra.tur) synk(klem(t / .32), fra.rot ? fra.rot.y : H * .6);
        const bytte = jamn(klem((t - .3) / .35)), y0 = bland((fra.rot || mot.rot).y, (mot.rot || fra.rot).y, bytte);
        for (let i = 0; i < N; i++) {
            const f0 = fra.tur && fotTil(fra, A, i), f1 = mot.tur && fotTil(mot, Bf, i), x1 = fra.tur && mot.tur ? bland(f0, f1, bytte) : fra.tur ? f0 : f1;
            if (mot.tur && (opp > 0 || !fra.tur)) bygg(mot, Bf, opp, i, tid, x1, y0); else bygg(fra, A, ned, i, tid, x1, y0);
            const e = !fra.tur ? 1 - jamn(klem((t - .1 - .07 * (1 - i / N)) / .2)) : !mot.tur ? jamn(klem((t - .4 - .12 * i / N) / .46)) : 0, B = fra.tur ? Bf : A;
            if (e > 0) for (let o = i * M * FELT, n = o + M * FELT; o < n; o++) Sn[o] += (B[o] - Sn[o]) * e;
        }
    };

    const punkter = (p, tid, dt, inn) => {
        const i0 = Math.min(former.length - 1, Math.floor(p)), t = p - i0;
        const to = t > 0 && i0 + 1 < former.length, fra = former[i0], mot = to ? former[i0 + 1] : null;
        const bygges = to && (fra.tur || mot.tur), ned = 1 - klem(t / (mot && mot.tur ? .5 : .46)), opp = klem((t - (fra.tur ? .5 : .34)) / (fra.tur ? .47 : .62));
        fra.gjor(A, tid, sidelengs, bygges ? ned : undefined);
        if (to) mot.gjor(Bf, tid, sidelengs, bygges ? opp : undefined);
        if (bygges) strom(t, fra, mot, ned, opp, tid);
        romlig = fra.flater ? fra : mot && mot.flater ? mot : null; // formen som skjuler det som ligger bak
        const ETTER = .52, R = smal ? 95 : 165, R2 = 1 / (R * R), DYTT = (smal ? 34 : 62) * pek.paa;
        const k1 = 70, c1 = 10.5, midt = H * .52;
        for (let i = 0, n = 0, o = 0; i < N; i++) {
            const nole = tilfeldig[i] * .1;
            for (let k = 0; k < M; k++, n++, o += FELT) {
                let x = A[o], y = A[o + 1];
                if (!bygges) skjul[n] = romlig ? 1 : 0;
                if (bygges) { x = Sn[o]; y = Sn[o + 1]; A[o + 2] = Sn[o + 2]; A[o + 3] = Sn[o + 3]; A[o + 4] = Sn[o + 4]; } else if (to) {
                    // Roten går først, resten av tråden følger etter
                    const e = jamn(klem((t - (rekke[k] * .88 + nole) * ETTER) / (1 - ETTER)));
                    const buk = e * (1 - e) * 4;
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
        T.streker(X, Y, A, feltTett, romlig && romlig.dybde, skjul, bygges ? ALLE : null, dyp);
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
            if (vis <= 0 || av2 >= 1) return;
            const n = d.ord.n, tung = former[j + 1].rot.stor ? VEKT : TUNG, gaa = i => { const e = klem(av2 * 1.5 - (n - 1 - i) / n * .5); return e * e * e; }, kom = i => 1 - Math.pow(1 - klem(vis * 1.6 - (n - 1 - i) / n * .6), 3);
            settOrd(d.ord, t.x, t.y, t.str, t.L, i => tynnest(t.str) + (tung - tynnest(t.str)) * jamn(klem(kom(i) * 1.5 - .5)) * (1 - jamn(klem(av2 * 2.4 - (n - 1 - i) / n * .6))), 90, dt, tid, 0, vis * (1 - av2));
            for (let i = 0; i < n; i++) {
                const x = t.x + d.ord.x[i] * t.str - (1 - kom(i)) * (t.x + t.bredde + t.str) + gaa(i) * (W - t.x + t.str);
                nf = Skrift.tegnTil(T.flater, nf, d.ord.tegn[i], d.ord.w[i], d.ord.b[i], x * s, t.y * s, t.str * s);
            }
        });

        // Pastellene og hinnen hører til skyen, som er både først og sist
        const siste = former[former.length - 1].himmel ? klem(p - former.length + 2) : 0;
        const sky = Math.max(1 - jamn(klem(p * 1.6 - .2)), jamn(klem((siste - .5) / .5)));
        const i = Math.min(former.length - 1, Math.floor(p)), fa = fest[i] || fest[i + 1], fb = fest[i + 1] || fa, over = jamn(klem((p - i - .3) / .4));
        T.bilde({
            fest: fa ? fa.map((v, q) => bland(v, fb[q], over)) : undefined,
            W, H: maal.hoyde, tid, kvalitet, nf, front: inn < 1 ? klem(inn * 2.4) * 1.1 : 1e4, romlig: romlig && romlig.flater(), lys: pek,
            slor: former[0].slor, lag: [[0, N, sky, bland(.85, .92, sky)]],
            hinne: Math.max(jamn(klem(1 - p * 2.2)) * jamn(klem(inn * 2.2 - 1.1)), jamn(klem((siste - .82) / .18))),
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
    let mykt = scrollY, sidelengs = 0, forrige = 0, tid = +new URLSearchParams(location.search).get('tid') || 40, start = 0, gaar = false;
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
            pek.paa = 0; kvalitet = 1; ramme(tid, 0, p, p ? H * 2 : 0, 1); settMeny(p);
            return;
        }
        const inn0 = !foerste, dt = Math.min(.034, (naa - forrige) / 1000 || .016);
        if (forrige) paser(naa - forrige);
        // Når ingenting har skjedd på et halvt minutt, faller alt til ro, og da tegnes det ikke mer
        const stille = naa - Math.max(sistLiv, pek.sist), tilRo = inn0 && stille > 30000;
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
        const styrke = pek.maal ? 1 : naa - pek.sist > 1400 ? .22 * (1 - hvile) : 0, f = 1 - Math.exp(-dt * 9);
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
