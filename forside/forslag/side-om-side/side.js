// Navnet, og så treet og huset ved siden av hverandre på samme strek. Den siden du peker på, får stå fram.
(() => {
    const par = document.getElementById('par'), lenker = [...par.querySelectorAll('a')], ordene = lenker.map(a => new Skrift.Ord(a.querySelector('h2').textContent)), navnet = ['Tobias', 'Mellum', 'Jondahl'].map(t => new Skrift.Ord(t));
    const VEKT = Skrift.navn, TUNG = Skrift.tittel, cap = Skrift.storHoyde, HALV = 128;
    let navnStr, yn = [], Ln, titler = [], frem = 0, paa = -1;
    const styrke = [1, 1];
    const meny = document.querySelector('#meny nav');

    const motor = Motor({
        lerret: document.getElementById('felt'), N: 256,
        maal(W, H, smal, M) {
            const { marg } = motor, linje = document.getElementById('meny'), hjem = linje.querySelector('.hjem');
            linje.classList.remove('trang'); linje.classList.toggle('trang', hjem.offsetWidth + 24 > meny.getBoundingClientRect().left - hjem.offsetLeft);
            const luft = (smal ? .075 : .055) + Skrift.over, hele = W - 2 * marg;
            navnStr = Math.min((H - 58 - marg * (smal ? 1.4 : 1)) / (3 * cap + 2 * luft + Skrift.over + .02), hele / Math.max(...navnet.map(o => o.naturlig(VEKT, smal ? 30 : 62))));
            Ln = Math.min(hele / navnStr, ...navnet.map(o => o.naturlig(VEKT, 138))); yn = [0, 1, 2].map(i => 58 + navnStr * (Skrift.over + cap + i * (cap + luft)));

            // Hver halvdel er en liten skjerm for seg, med sin egen form
            const w = smal ? W : W / 2, bakke = smal ? [H * .385, H * .745] : [H * .6, H * .6];
            const tre = FORMER.tre(HALV, M, w, (bakke[0]) / .59, true), hus = FORMER.hus(HALV, M, w * (smal ? 1 : .96), H, true);
            const flytt = [{ x: 0, y: bakke[0] - tre.rot.y }, { x: smal ? 0 : w * 1.01, y: bakke[1] - hus.rot.y }];
            const T1 = new Float32Array(HALV * M * FELT), T2 = new Float32Array(HALV * M * FELT), dybde = new Float32Array(2 * HALV * M).fill(1), stamme = smal ? -W * .1 : tre.rot.x;
            const begge = {
                dybde,
                flater() { const p = hus.flater(); for (let i = 0; i < p.length; i += 3) { p[i] += flytt[1].x; p[i + 1] += flytt[1].y; } return p; },
                gjor(ut, tid, pek, vokser) {
                    tre.gjor(T1, tid, pek); hus.gjor(T2, tid, pek, vokser); dybde.set(hus.dybde, HALV * M);
                    const halv = HALV * M * FELT;
                    for (let o = 0; o < halv; o += FELT) {
                        ut[o] = T1[o] + flytt[0].x; ut[o + 1] = T1[o + 1] + flytt[0].y; ut[o + 2] = T1[o + 2]; ut[o + 3] = T1[o + 3]; ut[o + 4] = T1[o + 4] * styrke[0];
                        ut[halv + o] = T2[o] + flytt[1].x; ut[halv + o + 1] = T2[o + 1] + flytt[1].y; ut[halv + o + 2] = T2[o + 2]; ut[halv + o + 3] = T2[o + 3]; ut[halv + o + 4] = T2[o + 4] * styrke[1];
                    }
                    // Bakken går videre fra treet til huset og ut til høyre
                    for (let i = 0; i < HALV; i++) if (hus.tur[i] < 0) for (let k = 0; k < M; k++) { const o = halv + (i * M + k) * FELT; ut[o] = bland(stamme, W * 1.1, k / (M - 1)); ut[o + 4] = .8; }
                },
            };
            const h = smal ? Math.min(H * .055, 60) : Math.min(H * .125, W * .075);
            // Samme bokstavbredde i begge ordene, så ingen av dem veier mest i ro
            const plass = smal ? W - 2 * marg : W / 2 - 2 * marg; let brei = 112; while (brei > 50 && ordene.some(o => o.naturlig(TUNG, brei) * h / cap > plass)) brei -= 2;
            titler = ordene.map((o, i) => {
                const x = marg + (smal || !i ? 0 : W / 2), s = h / cap, bredde = o.naturlig(TUNG, brei) * s, y = bakke[i] + (smal && !i ? 20 : w / 6.15 + 14) + h;
                const venstre = smal || !i ? 0 : W / 2, topp = smal ? (i ? H * .5 : 50) : 0, under = y + (smal ? 8 : 20);
                Object.assign(lenker[i].style, { left: venstre + 'px', width: w + 'px', top: topp + 'px', height: (smal ? (i ? H : H * .5) - topp : H) + 'px', '--x': '0' });
                lenker[i].style.setProperty('--under', under - topp + 'px'); lenker[i].querySelector('span').style.left = marg + 'px';
                return { x, y, s, L: bredde / s };
            });
            // Skyen er tegnet for 128 tråder. De andre følger med, usynlige.
            const sky = FORMER.baand(HALV, M, W, H, smal, smal ? yn[2] + (H - yn[2]) * .4 : H * .56), skyen = { gjor(ut, tid) { sky.gjor(ut, tid); const halv = HALV * M * FELT; ut.copyWithin(halv, 0, halv); for (let o = halv + 4; o < 2 * halv; o += FELT) ut[o] = 0; } };
            return { former: [{ form: skyen, sky: true, slor: sky.slor }, { form: begge, fast: i => i >= HALV ? 1 : 0 }] };
        },
        ord(m, dt) {
            const { klem, jamn, H } = m, f = dt ? 1 - Math.exp(-dt * 7) : 1, rull = scrollY, ut = klem(rull / (H * .7));
            const tynn = m.tynnest(navnStr);
            if (rull < H) navnet.forEach((o, l) => m.tegnOrd(o, m.marg, yn[l] - rull, navnStr, Ln, i => tynn + (VEKT - tynn) * jamn(klem(m.inn * 2.1 - .75 - i * .055 - l * .09)) * (1 - jamn(klem(ut * 1.5 - (o.n - i) * .045 - (2 - l) * .06))), 100, (1 - ut) * m.inn, l, dt));
            const til = m.valgt ? 1 : 0; frem = dt ? klem(frem + (til ? dt / 1.5 : -dt / .5)) : til;
            titler.forEach((t, j) => {
                const mot = paa < 0 || paa === j ? 1 : 0; styrke[j] += ((mot ? 1 : .38) - styrke[j]) * f;
                const vis = klem(frem * 1.9 - .7 - j * .15); if (vis <= 0) return;
                const o = ordene[j], tt = m.tynnest(t.s), kom = i => 1 - Math.pow(1 - klem(vis * 1.6 - (o.n - 1 - i) / o.n * .6), 3), tyngde = klem((styrke[j] - .38) / .62);
                m.tegnOrd(o, t.x, t.y + H - rull, t.s, t.L, i => tt + (TUNG - tt) * jamn(klem(kom(i) * 1.5 - .5)) * (.02 + .98 * tyngde), 90, vis * tyngde, j, dt);
            });
        },
    });
    if (!motor) return;
    const sjekk = () => { const nede = scrollY > innerHeight * .4; motor.velg(nede ? 1 : 0); par.classList.toggle('fremme', nede); };
    addEventListener('scroll', sjekk, { passive: true });
    const velg = i => { paa = i; lenker.forEach((a, j) => a.classList.toggle('svak', i >= 0 && j !== i)); motor.vekk(); };
    lenker.forEach((a, i) => {
        a.addEventListener('pointerenter', e => e.pointerType === 'mouse' && velg(i)); a.addEventListener('pointerleave', () => velg(-1));
        a.addEventListener('focus', () => { if (a.matches(':focus-visible')) { par.scrollIntoView({ behavior: 'instant' }); velg(i); } }); a.addEventListener('blur', () => velg(-1));
    });
    document.querySelector('.hjem').addEventListener('click', e => { e.preventDefault(); scrollTo({ top: 0, behavior: motor.rolig.matches ? 'auto' : 'smooth' }); });
    motor.start(); sjekk();
})();
