// Tre ord på én rad. Det du peker på, strekker seg ut og blir tungt, og de andre klemmes smale og tynne. Raden er alltid like lang.
// På telefon ligger de under hverandre, og da er det høyden som skifter.
//
// Når ingen peker, står navnet øverst, og ordene puster etter tur, så det synes at de kan røre seg. Velges et ord, krymper navnet opp i menyen,
// og trådene blir til tegningen av det som ligger bak ordet.
(() => {
    const lenker = [...document.querySelectorAll('#ord a')], ordene = lenker.map(a => new Skrift.Ord(a.querySelector('b').textContent)), navnet = ['Tobias', 'Mellum', 'Jondahl'].map(t => new Skrift.Ord(t));
    const VEKT = Skrift.navn, RO = 430, cap = Skrift.storHoyde, rot = document.documentElement, hjem = document.querySelector('.hjem'), I_RO = [0, 1, 2];
    const lengde = (o, w, b) => o.naturlig(w, b) / cap; // når store bokstaver er 1 høy
    let stand = [], naa = null, paa = -1, navnStort = [], navnLite = [], navn = 1, hvil = null, puls = 0;
    const motor = Motor({
        lerret: document.getElementById('felt'), N: 128,
        maal(W, H, smal, M) {
            const { marg, klem } = motor, hele = W - 2 * marg, lav = H < 480, bunn = H - (smal ? 132 : lav ? 74 : 92) - (document.getElementById('velger') && W < 900 ? 54 : 0), luft = smal ? 16 : Math.max(20, W * .026);
            const bakke = []; let ordTopp;
            if (smal) {
                // Høyden på hver linje: det valgte ordet er høyt og smalt, de andre lave og brede
                const flat = hele / lengde(ordene[0], RO, 60), lite = hele / lengde(ordene[0], 100, 138), rad = hoy => { let y = bunn; const ut = []; for (let j = 2; j >= 0; j--) { ut[j] = { y, h: hoy[j] }; y -= hoy[j] + luft; } return ut; };
                const sett = (r, vekt) => r.map(({ y, h }, j) => { const s = h / cap; return { x: marg, y, s, w: vekt[j], L: Math.min(hele / s, ordene[j].naturlig(Math.max(vekt[j], 100), 150)) }; });
                stand = I_RO.map(v => { const r = rad(ordene.map((o, j) => j === v ? Math.min(H * .17, hele / lengde(o, VEKT, 27)) : lite)); bakke.push(r[0].y - r[0].h - 8); return sett(r, I_RO.map(j => j === v ? VEKT : 0)); });
                const sum = Math.min(flat * 3, H * .3);
                hvil = g => { const k = g.map(x => .62 + .8 * x), s = k[0] + k[1] + k[2]; return sett(rad(k.map((x, j) => Math.min(sum * x / s, hele / lengde(ordene[j], VEKT, 30)))), g.map(x => 200 + (VEKT - 200) * x)); };
                ordTopp = bunn - sum - 2 * luft;
            } else {
                const h = Math.min(H * .25, hele / 7.4), s = h / cap, tynn = motor.tynnest(s), plass = hele - 2 * luft;
                const sett = (b, vekt) => { let x = marg; return b.map((l, j) => { const r = { x, y: bunn, s, L: l / s, w: vekt[j] }; x += l + luft; return r; }); };
                const minst = ordene.map(o => o.naturlig(tynn, 34) * s), vanlig = ordene.map(o => o.naturlig(RO, 40) * s);
                stand = I_RO.map(v => { const b = [...minst]; b[v] = 0; b[v] = plass - b[0] - b[1] - b[2]; return sett(b, I_RO.map(j => j === v ? VEKT : 0)); });
                hvil = g => { // hvert ord får det det minst må ha, og resten av raden deles etter hvor sterkt det puster
                    const vekt = g.map(x => 200 + (VEKT - 200) * x), min = ordene.map((o, j) => o.naturlig(vekt[j], 32) * s), k = vanlig.map((l, j) => l * (.35 + 1.3 * g[j])), rest = (plass - min[0] - min[1] - min[2]) / (k[0] + k[1] + k[2]);
                    return sett(min.map((l, j) => l + k[j] * rest), vekt);
                };
                for (const _ of I_RO) bakke.push(bunn - h - Math.max(24, H * .035));
                ordTopp = bunn - h;
            }
            naa = null;
            const G = Math.min(...bakke);

            // Navnet: på én rad når skjermen er bred, ellers på tre linjer. navnLite er der det står i menyen.
            const topp = lav ? 50 : 58;
            if (smal) {
                const str = Math.min((ordTopp - topp - Math.max(56, H * .13)) / (3 * cap + 3 * Skrift.over + .06), hele / Math.max(...navnet.map(o => o.naturlig(VEKT, 40)))), L = Math.min(hele / str, ...navnet.map(o => o.naturlig(VEKT, 138)));
                navnStort = navnet.map((o, i) => ({ x: marg, y: topp + str * (Skrift.over + cap + i * (cap + Skrift.over + .03)), s: str, L }));
            } else {
                const n = navnet.map(o => o.naturlig(VEKT, 100)), sum = n[0] + n[1] + n[2], smalest = navnet.reduce((x, o) => x + o.naturlig(VEKT, 44), 0), h = Math.min((ordTopp - topp) * .5, H * .25, (hele - 2 * luft) / smalest * cap), s = h / cap; let x = marg;
                navnStort = navnet.map((o, i) => { const l = (hele - 2 * luft) * n[i] / sum, r = { x, y: topp + h + s * Skrift.over, s, L: l / s }; x += l + luft; return r; });
            }
            const omraade = document.createRange(), tekst = [[hjem.firstChild, 0, 6], [hjem.lastChild.firstChild, 1, 7], [hjem.lastChild.firstChild, 8, 15]], str = parseFloat(getComputedStyle(hjem).fontSize);
            navnLite = tekst.map(([n, a, b], i) => { omraade.setStart(n, a); omraade.setEnd(n, b); const r = omraade.getBoundingClientRect(); return { x: r.width ? r.left : marg, y: r.width ? r.bottom - r.height * .24 : navnLite.y || 32, s: r.width ? str : 2, L: r.width ? r.width / str : 1 }; });

            treff();
            const under0 = navnStort[2].y, midt = under0 + (ordTopp - under0) * .5;
            const sky = FORMER.baand(128, M, W, H, smal, midt), h = smal ? G / .59 : hoydeFor(G);
            const f = [FORMER.tre(128, M, W, h, smal), FORMER.hus(128, M, smal ? W : W * .96, h, smal), FORMER.enkel(128, M, W, h, smal, 'Kontakt')];
            return { former: [{ form: sky, sky: true, slor: sky.slor }, ...f.map((form, i) => {
                const o = stand[i][i], x = Math.max(W * .3, Math.min(W * .7, o.x + o.L * o.s / 2));
                const hei = i === 2 && FORMER.hei?.(128, M, W, H, smal, 'Kontakt', { tak: topp + 8, bakke: bakke[i], x: smal ? W / 2 : x }); // forslag, bare når hei.js er hentet
                if (hei) return { form: hei };
                return { form: smal ? form : flyttet(form, x, W, 128, M), dy: bakke[i] - form.rot.y - under(form) - (smal ? 8 : 0), fast: i === 1 ? () => 1 : null };
            })] };
        },
        ord(m, dt) {
            const { klem, jamn, pek, rolig } = m, f = dt ? 1 - Math.exp(-dt * 6.5) : 1;
            // I ro går pusten fra ord til ord. Er musen i nærheten, lener raden seg mot den i stedet.
            const puster = I_RO.map(j => { const c = .5 + .5 * Math.cos(puls - j * Math.PI * 2 / 3); return rolig.matches ? (j ? .12 : .7) : c * c * c; });
            if (pek.paa > .01 && !m.smal) puster.forEach((p, j) => { const o = stand[0][j], midt = m.marg + (j + .5) * (m.W - 2 * m.marg) / 3, d = (pek.x - midt) / (m.W * .2); puster[j] = p + (Math.exp(-d * d) - p) * pek.paa; });
            const mal = paa < 0 ? hvil(puster) : stand[paa];
            naa ||= (paa < 0 && dt ? stand[0] : mal).map(x => ({ ...x }));
            naa.forEach((n, j) => { for (const k in n) n[k] += (mal[j][k] - n[k]) * f; });
            navn = rolig.matches ? +(paa < 0) : klem(navn + (paa < 0 ? dt / (m.smal ? 1.2 : .9) : -dt / (m.smal ? .9 : .7)));
            const inn = o => i => klem(m.inn * 2.4 - .5 - .5 * i / o.n);
            hjem.style.opacity = klem(1 - jamn(navn) * 14);
            if (navn > .06) navnet.forEach((o, l) => {
                const a = m.smal ? jamn(klem(navn * 1.8 - .4 * (2 - l))) : jamn(navn); // på telefon går den nederste linjen ut av veien først
                const S = navnStort[l], L = navnLite[l], e = Math.pow(a, .8), str = L.s * Math.pow(S.s / L.s, a), t = m.tynnest(str), k = (str - L.s) / (S.s - L.s || 1), v = inn(o);
                if (m.inn * 2.4 > .5) m.tegnOrd(o, L.x + (S.x - L.x) * k, L.y + (S.y - L.y) * k, str, L.L + (S.L - L.L) * e, i => t + (VEKT - t) * jamn(v(i)), 100, klem(m.inn * 2 - 1) * a, l, dt);
            });
            const hele = m.W - 2 * m.marg;
            ordene.forEach((o, j) => {
                const n = { ...naa[j] }; if (m.smal) { n.s = Math.min(n.s, hele / o.naturlig(Math.max(n.w, 100), 28)); n.L = Math.min(n.L, hele / n.s); } // går aldri ut over kanten, heller ikke mens det vokser
                const t = m.tynnest(n.s), v = klem(m.inn * 2 - .55 - j * .12); if (v > 0) m.tegnOrd(o, n.x, n.y, n.s, n.L, i => t + (Math.max(n.w, t) - t) * jamn(klem(v * 1.7 - .7 * i / o.n)), 100, v * klem(n.w / VEKT), j, dt);
            });
        },
    });
    if (!motor) return;

    /** Flatene man kan trykke på følger ordene, og deler hele raden mellom seg */
    function treff() {
        const S = paa < 0 ? hvil([.4, .4, .4]) : stand[paa], { W, H, smal, marg } = motor;
        S.forEach((o, j) => {
            const h = o.s * cap, n = S[j + 1], a = lenker[j];
            const l = smal ? 0 : j ? o.x - 10 : 0, r = smal || !n ? W : n.x - 10, t = smal ? o.y - h - 8 : o.y - h - 14, b = smal ? o.y + (j < 2 ? 8 : 14) : H;
            Object.assign(a.style, { left: l + 'px', width: r - l + 'px', top: t + 'px', height: b - t + 'px' });
            a.style.setProperty('--x', (smal ? marg : Math.min(o.x, W - marg - Math.min(560, W * .5))) + 'px');
        });
        rot.style.setProperty('--y', S[2].y + (H < 480 ? 12 : 22) + 'px');
    }

    /* ---------- Mus, tastatur og finger ---------- */
    let venter = 0, finger = false; const si = document.getElementById('si');
    const velg = i => { venter = 0; if (i === paa) return; paa = i; lenker.forEach((a, j) => a.classList.toggle('paa', i === j)); document.body.classList.toggle('valgt', i >= 0); treff(); motor.velg(i + 1); motor.vekk(); };
    addEventListener('pointerdown', e => { finger = e.pointerType !== 'mouse'; if (finger && paa >= 0 && !e.target.closest('a')) velg(-1); }, true);
    addEventListener('keydown', e => { finger = false; if (e.key === 'Escape') velg(-1); }, true);
    lenker.forEach((a, i) => {
        a.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') velg(i); });
        a.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') venter = .9; });
        a.addEventListener('focus', () => { if (!finger) velg(i); });
        a.addEventListener('blur', () => { if (!finger) venter = .9; });
        // Med finger åpner det første trykket ordet, og det neste går inn. Tastaturet går rett inn. Skjermleser på telefon får vite at det trengs et trykk til.
        a.addEventListener('click', e => { if (finger && paa !== i && e.detail) { e.preventDefault(); velg(i); si.textContent = `${ordene[i].tegn.join('')} er åpnet. Trykk én gang til for å gå inn.`; } });
    });
    hjem.addEventListener('click', e => { e.preventDefault(); velg(-1); });
    motor.hver = dt => { puls += dt * .95; if (venter > 0 && (venter -= dt) <= 0) velg(-1); };

    // Med ?dogn=1 lyser det i vinduene når det er mørkt
    if (window.DOGN) motor.etter = f => VED_BILDE({ p: motor.valgt === 2 ? 1.9 + .1 * motor.klem((motor.framme - .85) / .15) : 0, W: motor.W, H: motor.H, former: [0, 0, { punkt: (...q) => { const [x, y] = f.form.punkt(...q); return [x + (f.dx || 0), y + (f.dy || 0)]; } }] });

    /* ---------- Over til neste side ---------- */
    // Ordet legges oppå tegningen som et eget bilde, så nettleseren kan la det stå mens siden under byttes (reglene er i /forside/overgang.css)
    const staar = document.getElementById('staar');
    addEventListener('pageswap', e => {
        const bytte = e.viewTransition; if (!bytte) return;
        for (const l of ['ready', 'finished', 'updateCallbackDone']) bytte[l]?.catch(() => { }); // den nye siden kan si nei
        if (paa < 0 || !naa) return;
        const o = ordene[paa], n = naa[paa], t = motor.tett, c = staar.getContext('2d'), P = []; staar.width = motor.W * t; staar.height = motor.H * t;
        c.fillStyle = getComputedStyle(rot).getPropertyValue('--blekk');
        for (let i = 0; i < o.n; i++) {
            const antall = Skrift.tegnTil(P, 0, o.tegn[i], o.w[i], o.b[i], (n.x + o.x[i] * n.s) * t, n.y * t, n.s * t); // trekanter i vifte: et nytt første punkt betyr en ny kant
            c.beginPath(); for (let k = 0; k < antall; k += 6) { if (!k || P[k] !== P[k - 6] || P[k + 1] !== P[k - 5]) c.moveTo(P[k], P[k + 1]); c.lineTo(P[k + 4], P[k + 5]); } c.fill();
        }
        staar.hidden = false;
    });
    addEventListener('pageshow', e => { if (e.persisted) { staar.hidden = true; document.activeElement?.blur(); velg(-1); } });
    motor.start();
})();
