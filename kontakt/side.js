// Det levende på kontaktsiden. Den som skriver, får navnet sitt i de store bokstavene med skyen gjennom, og meldingen står på streken.
(() => {
    const rot = document.documentElement, id = x => document.getElementById(x);
    const lerret = id('felt'), sone = id('ord'), strek = id('strek'), vanlig = id('vanlig'), skjema = id('skjema'), linja = id('meny'), meny = linja.querySelector('nav'), hjem = linja.querySelector('.hjem');
    const { navn, melding, hvem, lytt } = Skjema;
    const rolig = matchMedia('(prefers-reduced-motion: reduce)');
    const klem = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, jamn = x => x * x * x * (x * (x * 6 - 15) + 10);

    meny.replaceChildren(...[...PROSJEKTER, SLUTT].map(p => { const a = document.createElement('a'); a.href = p.lenke; a.textContent = a.dataset.navn = p.navn; if (p === SLUTT) a.setAttribute('aria-current', 'page'); return a; }));

    /* De 108 første trådene er skyen, og de 20 siste er streken man skriver på */
    const N = 128, SKY = 108, M = innerWidth < 700 ? 72 : 104;
    const T = Tegner(lerret, N, M);
    rot.classList.remove('venter');
    if (T) rot.classList.add('levende'); else rot.classList.remove('holdt');

    const SLOR_HER = [[0, 46], [46, 84], [84, SKY]].map((d, i) => [...d, ...SLOR[i].slice(2)]); // de samme slørene som på forsiden, med litt færre tråder

    /* ---------- Mål ---------- */
    let W, H, SH, tett, smal, marg, topp, hoy, mellom, strekY, foersteStrek, sky, skyH;
    const VEKT = Skrift.navn;
    const maal = () => {
        W = rot.clientWidth; SH = id('skjerm').offsetHeight; smal = W < SH * .85;
        linja.classList.remove('trang');
        linja.classList.toggle('trang', hjem.offsetWidth + 24 > meny.getBoundingClientRect().left - hjem.offsetLeft || meny.scrollWidth > meny.clientWidth + 1);
        marg = parseFloat(getComputedStyle(linja).paddingLeft);
        tett = Math.min(devicePixelRatio || 1, 2);
        if (T) {
            H = lerret.offsetHeight;
            const b = Math.round(W * tett), h = Math.round(H * tett);
            if (lerret.width !== b || lerret.height !== h) { lerret.width = b; lerret.height = h; }
            sky = FORMER.baand(N, M, W, skyH = smal ? Math.min(SH, 760) : SH, smal, 0, SLOR_HER);
            foersteStrek = FORMER.slutt(N, M, W, SH, smal);
        }
        plasser();
    };

    /* Meldingen vokser oppover fra streken, og de store bokstavene gir plass. Med tastaturet oppe får alt mindre plass, så navnet og feltet synes samtidig. */
    const plasser = () => {
        const vv = window.visualViewport, synlig = vv ? vv.height * vv.scale : innerHeight, skriver = matchMedia('(pointer: coarse)').matches && skjema.contains(document.activeElement) && document.activeElement.matches('input, textarea') && synlig < SH - 110;
        rot.classList.toggle('skriver', skriver);
        const stil = getComputedStyle(melding), linje = parseFloat(stil.lineHeight), under = parseFloat(stil.paddingBottom);
        const rull = scrollY; // siden blir kortere mens feltet måles
        melding.style.height = 'auto';
        const trenger = melding.scrollHeight, ledig = skriver ? synlig - 10 : SH - 76;
        melding.style.height = linje + under + 'px'; // så resten av skjemaet kan måles med én linje
        const opp = strek.offsetTop - skjema.offsetTop + 8, hele = skriver ? opp : skjema.offsetHeight;
        const minst = Math.min(ledig * .34, 260), linjerPlass = Math.max(skriver ? 2 : 3, Math.floor((ledig - hele - minst) / linje) + 1);
        const h = Math.min(trenger, linjerPlass * linje + under);
        melding.style.height = h + 'px'; melding.style.overflowY = trenger > h + 1 ? 'auto' : 'hidden';
        if (trenger > h + 1 && melding.selectionEnd === melding.value.length) melding.scrollTop = trenger;
        sone.style.flex = 'none';
        sone.style.height = Math.max(skriver ? 76 : 120, ledig - (skriver ? strek.offsetTop - skjema.offsetTop + 8 : skjema.offsetHeight)) + 'px';
        if (skriver && document.activeElement.getBoundingClientRect().bottom + scrollY < synlig) scrollTo(0, 0);
        else if (!skriver && scrollY !== rull) scrollTo({ top: rull, behavior: 'instant' });
        mellom = sone.offsetHeight; topp = sone.offsetTop; strekY = strek.offsetTop + 2;
        sett();
    };

    /* ---------- Bokstavene ---------- */
    const cap = Skrift.storHoyde;
    let linjer = [], doende = [], sist = '';
    // Bokstaver som ä, ł og ễ ligger i egne filer, som bare hentes når noen skriver dem
    const filer = {}; // false mens fila er på vei, så true
    const hent = fil => { filer[fil] = false; const s = document.createElement('script'); s.src = fil; s.onload = s.onerror = () => { filer[fil] = true; sett(); }; document.head.append(s); };
    const MAKS = 48; // så mange bokstaver tegnes; feltet viser alltid alt

    /* Alle måtene å dele ordene på linjer på, og den som gir mest svarte bokstaver. Ett ord per linje går foran når det er nesten like godt. */
    const del = ord => {
        const n = ord.length, valg = [], luft = smal ? .075 : .055, B = W - 2 * marg;
        if (n > 7) { const k = Math.ceil(n / 4), ut = []; for (let i = 0; i < n; i += k) ut.push(ord.slice(i, i + k).join(' ')); ord = ut; }
        for (let m = 0; m < 1 << ord.length - 1; m++) {
            const ut = [ord[0]];
            for (let i = 1; i < ord.length; i++) if (m >> i - 1 & 1) ut.push(ord[i]); else ut[ut.length - 1] += ' ' + ord[i];
            const o = ut.map(t => new Skrift.Ord(t)), r = o.map(x => x.tegn.reduce(([a, b], c) => { const [d, e] = Skrift.rekker(c); return [Math.max(a, d), Math.max(b, e)]; }, [cap, 0]));
            let em = r[0][0]; const y = [em];
            for (let i = 1; i < o.length; i++) y.push(em += r[i - 1][1] + luft + r[i][0]);
            em += r[o.length - 1][1];
            const str = Math.min((hoy - 16) / em, B / Math.max(...o.map(x => x.naturlig(VEKT, smal ? 30 : 42))));
            const L = o.map(x => Math.min(B / str, x.naturlig(VEKT, 138)));
            valg.push({ o, y, em, str, L, sum: L.reduce((a, b) => a + b) * str * str * (ut.length === n ? 1.25 : 1) });
        }
        return valg.sort((a, b) => b.sum - a.sum)[0];
    };

    const sett = () => {
        hoy = mellom;
        const helt = hvem().normalize('NFC'), alle = [...(helt || 'Hei')];
        const mangler = alle.filter(c => !Skrift.har(c));
        const trengs = [...new Set(mangler.filter(c => /\p{Script=Latin}|['’()/]/u.test(c)).map(c => c.codePointAt(0) < 256 || c === '’' ? 'bokstaver-latin1.js' : 'bokstaver-resten.js'))].filter(f => !filer[f]);
        if (T && trengs.length) { trengs.forEach(f => f in filer || hent(f)); return; }
        // Andre alfabeter og tegn som ikke finnes i skriften, står i en vanlig, tung skrift på samme plass
        const enkel = !T ? !!helt : mangler.length > 0;
        rot.classList.toggle('vanlig', enkel);
        if (enkel) {
            const ord = helt.split(' ').slice(0, 4);
            vanlig.replaceChildren(...ord.map(t => { const s = document.createElement('span'); s.textContent = t; s.dir = 'auto'; s.style.alignSelf = 'flex-start'; s.style.textAlign = 'start'; return s; }));
            vanlig.style.fontSize = '100px';
            const b = Math.max(...[...vanlig.children].map(s => s.getBoundingClientRect().width));
            for (const s of vanlig.children) s.style.alignSelf = 'stretch';
            vanlig.style.fontSize = Math.min(100 * (W - 2 * marg) / b, (hoy - 16) / ord.length / 1.08) + 'px';
        }
        if (!T) return;
        const ny = enkel ? [] : alle.slice(0, MAKS).join('').trim().split(' ');
        const gamle = linjer.flatMap(l => l.b), nytegn = ny.join('');
        linjer = [];
        if (ny.length) {
            const d = del(ny), y0 = (hoy - d.em * d.str) / 2;
            // Bokstavene som står fra før, blir med videre; det er bare de nye som vokser fram
            const g = gamle.map(b => b.c), n = [...nytegn];
            let a = 0, z = 0;
            while (a < g.length && a < n.length && g[a] === n[a]) a++;
            while (z < g.length - a && z < n.length - a && g[g.length - 1 - z] === n[n.length - 1 - z]) z++;
            doende.push(...gamle.slice(a, g.length - z));
            const rekke = n.map((c, i) => i < a ? gamle[i] : i >= n.length - z ? gamle[g.length - n.length + i] : { c, v: rolig.matches ? 1 : -.12 * Math.min(i - a, 9), g: 0, f: 5, ny: true });
            let i = 0;
            d.o.forEach((ord, j) => {
                const b = ord.tegn.map(c => c === ' ' ? null : rekke[i++]);
                b.forEach((x, k) => { if (x) { ord.g[k] = x.g; ord.f[k] = x.f; } });
                linjer.push({ ord, alle: b, b: b.filter(Boolean), y: y0 + d.y[j] * d.str, str: d.str, L: d.L[j] });
            });
            const siste = rekke[n.length - 1 - z];
            if (sist && nytegn !== sist && siste) lysPaa = siste;
        } else doende.push(...gamle);
        sist = nytegn;
        if (rolig.matches) doende = [];
        vekk();
    };
    let lysPaa = null;

    if (!T) { // bare skjemaet
        const paaNytt = () => maal();
        navn.addEventListener('input', sett); melding.addEventListener('input', plasser);
        addEventListener('resize', paaNytt); window.visualViewport?.addEventListener('resize', plasser); document.fonts.ready.then(paaNytt); paaNytt();
        return;
    }

    /* ---------- Peker ---------- */
    const pek = { x: -1e4, y: -1e4, paa: 0, maal: 0, tx: 0, ty: 0, sist: -1e9 };
    const flytt = e => { if (pek.paa < .02 && !pek.maal) { pek.x = e.clientX; pek.y = e.clientY; } pek.tx = e.clientX; pek.ty = e.clientY; pek.maal = 1; pek.sist = performance.now(); vekk(); };
    const slipp = () => { pek.maal = 0; };
    addEventListener('pointermove', flytt, { passive: true }); addEventListener('pointerdown', flytt, { passive: true });
    addEventListener('pointerup', e => e.pointerType !== 'mouse' && slipp()); addEventListener('pointercancel', slipp);
    rot.addEventListener('pointerleave', slipp);

    /* ---------- Streken slås an der man skriver ---------- */
    const slagene = []; // { x, t, a }
    const speil = document.createElement('div');
    speil.setAttribute('aria-hidden', 'true');
    speil.style.cssText = 'position:absolute;top:0;visibility:hidden;white-space:pre-wrap;overflow-wrap:break-word;pointer-events:none';
    document.body.append(speil);
    const markor = felt => {
        const s = getComputedStyle(felt), boks = felt.getBoundingClientRect(), punkt = document.createElement('span');
        speil.style.font = s.font; speil.style.width = boks.width + 'px'; if (felt === navn) speil.style.whiteSpace = 'pre'; else speil.style.whiteSpace = 'pre-wrap';
        speil.textContent = felt.value.slice(Math.max(0, felt.selectionEnd - 2000), felt.selectionEnd); punkt.textContent = '\u200b'; speil.append(punkt);
        const x = punkt.offsetLeft; speil.textContent = '';
        return boks.left + Math.min(x, boks.width);
    };
    const anslag = (felt, a) => { if (rolig.matches) return; slagene.push({ x: markor(felt), t: 0, a }); if (slagene.length > 7) slagene.shift(); };

    /* ---------- Tegning ---------- */
    const A = new Float32Array(N * M * FELT), X = new Float32Array(N * M), Y = new Float32Array(N * M), av = new Float32Array(N * M * 4);
    const skjul = new Float32Array(N * M), rekke = Float32Array.from({ length: M }, (_, k) => k / (M - 1));
    let aapen = 0, vent = 0, vil = 1, sende = -1, yStrek = null, yMidt = null, skala = null, hvile = 0, kvalitet = 1;

    let ordet = null; const O = new Float32Array(N * M * FELT); // ordet «kontakt» fra forsiden, som blir til skyen
    const traader = (tid, dt, rull) => {
        if (ordet) { ordet.gjor(O, tid); if (aapen >= 1) ordet = null; }
        sky.gjor(A, tid);
        const R2 = 1 / (smal ? 95 * 95 : 165 * 165), DYTT = (smal ? 34 : 62) * pek.paa, tt = tett * kvalitet;
        const pakke = sende >= 0 ? bland(-.12, 1.2, klem((sende - .22) / .62)) * W : -1e5; // knippet som bærer meldingen av gårde
        const foran = klem((linjer.length ? linjer[0].str : 200) / 130 - .2, .15, 1); // små bokstaver får færre snitt av tråder, så navnet kan leses
        const yS = yStrek - rull, yM = yMidt - rull, sigma = W * (smal ? .16 : .09);
        for (let i = 0, n = 0, o = 0; i < N; i++) {
            const sky_ = i < SKY, b = i - N + 10, s = i / N - .5; // de ti siste er streken i ro, de ti før dem ligger skjult i den
            const yl = yS + (b >= 0 ? (b - 4.5) * .32 : 0), w = 25 + (i - SKY) * .75;
            for (let k = 0; k < M; k++, n++, o += FELT) {
                const u = rekke[k], xl = bland(-W * .1, W * 1.1, u);
                let x = xl, y = yl, d = 0;
                if (sky_) {
                    const a = jamn(klem(aapen * 1.45 - u * .45));
                    x = bland(xl, A[o], a); y = bland(yl, yM + A[o + 1] * skala, a); A[o + 2] *= (ordet ? 1 : a) * foran; if (!ordet) A[o + 4] *= Math.min(1, a * 1.6);
                } else {
                    A[o + 2] = 0; A[o + 3] = .9; A[o + 4] = b >= 0 ? .8 : 0;
                    for (const p of slagene) { // to bølger ut til hver side, der hver tråd svinger litt i utakt
                        const v = p.t * (smal ? 420 : 760), g = 30 + v * .16, h1 = (xl - p.x - v) / g, h2 = (xl - p.x + v) / g;
                        d += p.a * (Math.exp(-h1 * h1) + Math.exp(-h2 * h2)) * Math.exp(-p.t * 3.2) * Math.sin(p.t * w + .5 + (i - SKY) * .09);
                    }
                    y += d;
                    A[o + 4] = Math.min(.8, A[o + 4] + Math.abs(d) * .3);
                }
                if (ordet) {
                    const a = jamn(klem(aapen * 1.5 - (1 - u) * .3 - i / N * .2));
                    x = bland(O[o], sky_ ? A[o] : xl, a); y = bland(O[o + 1] - rull, sky_ ? yM + A[o + 1] * skala : yl, a);
                    for (let q = 2; q < FELT; q++) A[o + q] = bland(O[o + q], A[o + q], a);
                }
                if (pakke > -1e4) {
                    const q = (xl - pakke) / sigma, g = Math.exp(-q * q);
                    if (g > .004) { y += g * (s * (smal ? 34 : 54) * Math.cos(q * 1.7 + i * .05) - 7 * g); A[o + 4] = Math.max(A[o + 4], g * .75); }
                }
                const q = n * 4, dx = x - pek.x, dy = y - pek.y, d2 = (dx * dx + dy * dy) * R2;
                let mx = 0, my = 0;
                if (sky_ && d2 < 5 && DYTT > .1) { const g = Math.exp(-d2) * DYTT * Math.min(1, aapen) / Math.sqrt(d2 / R2 + 900); mx = dx * g; my = dy * g; }
                if (dt) {
                    av[q + 2] += ((mx - av[q]) * 70 - av[q + 2] * 10.5) * dt; av[q + 3] += ((my - av[q + 1]) * 70 - av[q + 3] * 10.5) * dt;
                    av[q] += av[q + 2] * dt; av[q + 1] += av[q + 3] * dt;
                }
                X[n] = (x + av[q]) * tt; Y[n] = (y + av[q + 1]) * tt;
            }
        }
        T.streker(X, Y, A, tt, null, skjul, null, null);
    };

    const tynnest = str => Skrift.tynnest(1.35 / (str * tett));
    let nf = 0;
    const tegnBokstav = (b, rull) => {
        const v = klem(b.v), h = 1 - Math.pow(1 - v, 3), str = b.s * tett, y = (b.y - rull) * tett, fra = nf, tynt = tynnest(b.s);
        if (h < .004 || nf > 185000) return;
        nf = Skrift.tegnTil(T.flater, nf, b.c, tynt + (b.w - tynt) * jamn(klem(v * 1.5 - .5)), b.b, b.x * tett, y, str);
        if (h < 1) for (let i = fra + 1; i < nf; i += 2) T.flater[i] = y + (T.flater[i] - y) * h; // opp av grunnlinja, og ned i den igjen
    };
    const bokstaver = (tid, dt, rull) => {
        nf = 0;
        const foelg = dt ? 1 - Math.exp(-dt * 12) : 1;
        linjer.forEach((l, j) => {
            const { ord, str } = l, R = Math.max(str * .62, 60), yl = topp + l.y;
            for (let i = 0; i < ord.n; i++) {
                const dx = (marg + ord.midt[i] * str - pek.x) / R, dy = (yl - rull - cap * str / 2 - pek.y) / (R * .8), bolge = .5 + .5 * Math.sin(tid * .8 - i * .75 - j * 1.1);
                const m = Math.max(Math.exp(-(dx * dx + dy * dy)) * pek.paa, bolge * bolge * .2 * (1 - .6 * pek.paa) * (1 - hvile));
                if (dt) { ord.f[i] += ((m - ord.g[i]) * 42 - ord.f[i] * 9.5) * dt; ord.g[i] += ord.f[i] * dt; }
                ord.w[i] = klem(VEKT + ord.g[i] * 280, Skrift.minst, Skrift.mest); ord.b[i] = 100 + ord.g[i] * 46;
            }
            ord.fyll(l.L);
            l.alle.forEach((b, i) => {
                if (!b) return;
                const x = marg + ord.x[i] * str;
                b.g = ord.g[i]; b.f = ord.f[i];
                if (b.ny) { b.ny = false; b.x = x; b.y = yl; b.s = str; b.w = ord.w[i]; b.b = ord.b[i]; }
                b.x += (x - b.x) * foelg; b.y += (yl - b.y) * foelg; b.s += (str - b.s) * foelg; b.w += (ord.w[i] - b.w) * foelg; b.b += (ord.b[i] - b.b) * foelg;
                b.v = Math.min(1, b.v + dt / .5);
                tegnBokstav(b, rull);
            });
        });
        doende = doende.filter(b => { b.v -= dt / .3; if (b.v <= 0 || b.x === undefined) return false; tegnBokstav(b, rull); return true; });
    };

    const ramme = (tid, dt) => {
        const rull = scrollY, f = dt ? 1 - Math.exp(-dt * 9) : 1;
        // Skyen ligger midt i bokstavene og er så høy som plassen tillater
        const midt = topp + mellom * (smal ? .53 : .49), str = Math.min(smal ? 1.25 : 1.15, mellom / (skyH * (smal ? .54 : .67)));
        if (yStrek === null) { yStrek = foersteStrek.rot.y; yMidt = midt; skala = str; }
        yStrek += (strekY - yStrek) * f; yMidt += (midt - yMidt) * f; skala += (str - skala) * f;
        if (vent > 0) vent -= dt; else aapen = klem(aapen + (vil ? dt / 1.15 : -dt / .4));
        if (!dt) aapen = 1;
        for (const s of slagene) s.t += dt;
        while (slagene.length && slagene[0].t > 1.6) slagene.shift();
        if (sende >= 0 && (sende += dt) > 1.9) { sende = -1; vil = 1; }
        if (lysPaa && lysPaa.x !== undefined) { // en ny bokstav er som en peker: skyen gir etter og skifter farge der den kommer
            if (!pek.maal) { pek.tx = lysPaa.x + lysPaa.s * .3; pek.ty = lysPaa.y - rull - lysPaa.s * .3; pek.kort = performance.now() + 420; if (pek.paa < .05) { pek.x = pek.tx; pek.y = pek.ty; } }
            lysPaa = null;
        }
        bokstaver(tid, dt, rull);
        traader(tid, dt, rull);
        rot.classList.remove('holdt');
        T.bilde({ W, H, tid, kvalitet, nf, front: 1e4, lys: pek, slor: sky.slor, lag: [[0, SKY, ordet ? jamn(klem(aapen * 1.4 - .1)) : 1, .92], [SKY, N, 0, .85]], hinne: jamn(klem(aapen * 2.1 - 1.1)) });
    };

    /* ---------- Gangen ---------- */
    let gaar = false, forrige = 0, tid = 40, sistLiv = 0, sover = false, nivaa = 1, tregt = 0, rammer = 0, hvilt = 0;
    const skarp = location.search.includes('skarp');
    const slag = naa => {
        gaar = false;
        if (T.tapt || document.hidden) return;
        if (rolig.matches) { pek.paa = 0; hvile = 1; kvalitet = 1; ramme(40, 0); return; }
        const ms = naa - forrige, dt = forrige ? Math.min(.034, ms / 1000) : .016;
        // Når det går tregt, tegnes trådene grovere til det blir ro
        if (forrige && !skarp && ms < 250 && ++rammer > 12) { tregt = tregt ? bland(tregt, ms, .08) : ms; if (rammer > 40) { if (tregt > 24 && nivaa > .5) nivaa *= .7; rammer = 0; tregt = 0; } }
        forrige = naa;
        const stille = naa - Math.max(sistLiv, pek.sist) > 20000;
        hvile = klem(hvile + (stille ? dt / 1.6 : -dt / .5)); tid += dt * (1 - hvile);
        const styrke = pek.maal ? 1 : naa < pek.kort ? .55 : 0, f = 1 - Math.exp(-dt * 9);
        pek.x += (pek.tx - pek.x) * f; pek.y += (pek.ty - pek.y) * f;
        pek.paa += (styrke * (stille ? 0 : 1) - pek.paa) * (1 - Math.exp(-dt * (styrke > pek.paa ? 6 : 2.5)));
        if (hvile >= 1 && (hvilt += dt) > .8) { kvalitet = 1; ramme(tid, dt); sover = true; forrige = 0; hvilt = 0; return; } // ett skarpt bilde, og så hviler siden
        if (hvile < 1) hvilt = 0;
        kvalitet = nivaa;
        ramme(tid, dt);
        vekk();
    };
    function vekk() {
        if (gaar) return;
        if (sover) { sover = false; sistLiv = performance.now(); }
        gaar = true; requestAnimationFrame(slag);
    }
    const liv = () => { sistLiv = performance.now(); vekk(); };
    T.vekk = vekk;

    // Når meldingen skal av gårde, samler trådene seg i streken og bærer den ut til høyre
    lytt.sendes = () => { if (rolig.matches) return 0; vil = 0; sende = 0; liv(); return 700; };

    navn.addEventListener('input', () => { sett(); liv(); anslag(navn, 5); });
    melding.addEventListener('input', e => { plasser(); liv(); anslag(melding, e.data === ' ' || e.data === null ? 6 : 10); });
    for (const h of ['focusin', 'focusout']) skjema.addEventListener(h, () => { setTimeout(plasser, 60); liv(); });
    window.visualViewport?.addEventListener('resize', () => { plasser(); liv(); });
    addEventListener('resize', () => { maal(); liv(); });
    addEventListener('scroll', vekk, { passive: true });
    addEventListener('pageshow', e => { if (e.persisted) { vil = 1; sende = -1; forrige = 0; maal(); liv(); } });
    document.addEventListener('visibilitychange', () => { forrige = 0; liv(); });
    rolig.addEventListener('change', () => { maal(); liv(); });

    /* ---------- Åpningen ---------- */
    maal();
    let fra = '';
    try { fra = new URL(document.referrer); } catch { /* kom rett hit */ }
    let fraOrdet = false;
    try { fraOrdet = sessionStorage.fraOrdet; delete sessionStorage.fraOrdet; } catch { /* privat modus */ }
    if (!rolig.matches && fraOrdet && fra.origin === location.origin) { // fra ordet nederst på forsiden: trådene løser det opp og blir til skyen
        ordet = FORMER.kontakt(N, M, W, SH, smal); vent = .15;
        linjer.forEach(l => l.b.forEach(b => { b.v -= .9; }));
    } else if (!rolig.matches && fra.origin === location.origin && fra.pathname === '/forside/forslag/forrige/' && performance.getEntriesByType('navigation')[0]?.type === 'navigate') {
        // Fra den forrige forsiden: «Kontakt» står på streken der det sto, og synker ned i den mens «Hei» vokser fram
        const ord = new Skrift.Ord('Kontakt'), t = foersteStrek.tittel(ord, marg);
        ord.w.fill(VEKT); ord.b.fill(90); ord.g.fill(0); ord.fyll(t.bredde / t.str);
        doende = ord.tegn.map((c, i) => ({ c, v: 1 + .14 + i * .05, x: t.x + ord.x[i] * t.str, y: t.y, s: t.str, w: ord.w[i], b: ord.b[i] }));
        linjer.forEach(l => l.b.forEach(b => { b.v -= .9; })); vent = .4;
    }
    document.fonts.ready.then(maal);
    liv();
})();
