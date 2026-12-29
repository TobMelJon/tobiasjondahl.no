// Tre ord på én rad. Det du peker på, strekker seg ut og blir tungt, og de andre klemmes smale og tynne. Raden er alltid like lang.
// På telefon ligger de under hverandre, og da er det høyden som skifter.
(() => {
    const lenker = [...document.querySelectorAll('#ord a')], ordene = lenker.map(a => new Skrift.Ord(a.querySelector('b').textContent)), navnet = ['Tobias', 'Mellum', 'Jondahl'].map(t => new Skrift.Ord(t));
    const VEKT = Skrift.navn, cap = Skrift.storHoyde, rot = document.documentElement;
    let stand = [], naa = null, paa = -1, navnStr, yn = [], Ln, visNavn = 1, navnTid = 1.2;
    const motor = Motor({
        lerret: document.getElementById('felt'), N: 128,
        maal(W, H, smal, M) {
            const { marg } = motor, hele = W - 2 * marg, bunn = H - (smal ? 128 : 92), RO = 430;
            const mal = (o, w, b) => o.naturlig(w, b) / cap; // lengden når store bokstaver er 1 høy
            let G = 1e9; const bakke = []; // streken ligger rett over ordene, og på telefon er det ikke like høyt i alle standene
            stand = [-1, 0, 1, 2].map(v => {
                if (smal) {
                    const luft = 16, hoy = ordene.map((o, j) => v < 0 ? hele / mal(ordene[0], RO, 60) : j === v ? Math.min(H * .17, hele / mal(o, VEKT, 27)) : hele / mal(ordene[0], 100, 138));
                    let y = bunn; const ut = [];
                    for (let j = 2; j >= 0; j--) { const s = hoy[j] / cap; ut[j] = { x: marg, y, s, w: v < 0 ? RO : j === v ? VEKT : 0, L: Math.min(hele / s, ordene[j].naturlig(v < 0 ? RO : j === v ? VEKT : 100, 150)) }; y -= hoy[j] + luft; }
                    bakke.push(y - 8); G = Math.min(G, y - 8);
                    return ut;
                }
                const luft = Math.max(20, W * .026), h = Math.min(H * .25, hele / 7.4), s = h / cap, tynn = motor.tynnest(s), plass = hele - 2 * luft;
                G = bunn - h - Math.max(24, H * .035); bakke.push(G);
                let b;
                if (v < 0) { const n = ordene.map(o => o.naturlig(RO, 40) * s), sum = n[0] + n[1] + n[2]; b = n.map(x => x * plass / sum); }
                else { b = ordene.map(o => o.naturlig(tynn, 34) * s); b[v] = 0; b[v] = plass - b[0] - b[1] - b[2]; }
                let x = marg;
                return b.map((l, j) => { const r = { x, y: bunn, s, L: l / s, w: v < 0 ? RO : j === v ? VEKT : 0 }; x += l + luft; return r; });
            });
            naa = null;
            const luft = (smal ? .075 : .055) + Skrift.over, topp = 58;
            navnStr = Math.min((H - topp - marg * (smal ? 1.4 : 1)) / (3 * cap + 2 * luft + Skrift.over + .02), hele / Math.max(...navnet.map(o => o.naturlig(VEKT, smal ? 30 : 62))));
            Ln = Math.min(hele / navnStr, ...navnet.map(o => o.naturlig(VEKT, 138))); yn = [0, 1, 2].map(i => topp + navnStr * (Skrift.over + cap + i * (cap + luft)));
            treff();
            const sky = FORMER.baand(128, M, W, H, smal, smal ? G * .6 : G * .58), h = smal ? G / .59 : hoydeFor(G);
            const f = [FORMER.tre(128, M, W, h, smal), FORMER.hus(128, M, smal ? W : W * .96, h, smal), FORMER.enkel(128, M, W, h, smal, 'Kontakt')];
            return { former: [{ form: sky, sky: true, slor: sky.slor }, ...f.map((form, i) => {
                const o = stand[i + 1][i], x = Math.max(W * .3, Math.min(W * .7, o.x + o.L * o.s / 2));
                return { form: smal ? form : flyttet(form, x, W, 128, M), dy: bakke[i + 1] - form.rot.y - under(form), fast: i === 1 ? () => 1 : null };
            })] };
        },
        ord(m, dt) {
            const { klem, jamn } = m, f = dt ? 1 - Math.exp(-dt * 6.5) : 1, mal = stand[paa + 1];
            naa ||= mal.map(x => ({ ...x }));
            naa.forEach((n, j) => { for (const k in n) n[k] += (mal[j][k] - n[k]) * f; });
            if (visNavn > .5) { const t = m.tynnest(navnStr); navnet.forEach((o, l) => { const v = m.inn < 1 ? klem(m.inn * 2.1 - .75) : klem((visNavn - .5) * 2); if (v > 0) m.tegnOrd(o, m.marg, yn[l], navnStr, Ln, i => t + (VEKT - t) * jamn(klem(v * 1.7 - .7 * i / o.n)), 100, v, l, dt); }); }
            else ordene.forEach((o, j) => {
                const n = naa[j], t = m.tynnest(n.s), v = klem(1 - visNavn * 2);
                m.tegnOrd(o, n.x, n.y, n.s, n.L, i => t + (Math.max(n.w, t) - t) * jamn(klem(v * 1.7 - .7 * i / o.n)), 100, v * klem(n.w / VEKT), j, dt);
            });
        },
    });
    if (!motor) return;
    /** Flatene man kan trykke på følger ordene, og deler hele raden mellom seg */
    function treff() {
        const S = stand[paa + 1], { W, H, smal, marg } = motor;
        S.forEach((o, j) => {
            const h = o.s * cap, n = S[j + 1], a = lenker[j];
            const l = smal ? 0 : j ? o.x - 10 : 0, r = smal || !n ? W : n.x - 10, t = smal ? o.y - h - 8 : o.y - h - 14, b = smal ? o.y + 8 : H;
            Object.assign(a.style, { left: l + 'px', width: r - l + 'px', top: t + 'px', height: b - t + 'px' });
            const x = smal ? marg : Math.min(o.x, W - marg - Math.min(430, W * .4));
            a.style.setProperty('--x', x + 'px');
        });
        rot.style.setProperty('--y', S[2].y + 22 + 'px');
    }
    folgLenker(lenker, motor, i => { paa = i; if (i >= 0) navnTid = 0; treff(); motor.velg(i + 1); }, .9);
    const hver = motor.hver;
    motor.hver = dt => { if (motor.inn >= 1) navnTid -= dt; visNavn = motor.klem(visNavn + (navnTid > 0 ? dt : -dt) / .8); hver(dt); };
    document.querySelector('.hjem').addEventListener('click', () => { navnTid = 2.4; });
    if (motor.rolig.matches) visNavn = 0;
    motor.start();
})();
