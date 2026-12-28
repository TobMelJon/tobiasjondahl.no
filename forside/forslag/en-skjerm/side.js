// Alt på én skjerm: tre ord så høye som plassen tåler. Det du peker på, blir tungt mens de andre blir tynne, og trådene blir til det ordet handler om.
(() => {
    const lenker = [...document.querySelectorAll('#ord a')], ordene = lenker.map(a => new Skrift.Ord(a.querySelector('b').textContent)), navnet = ['Tobias', 'Mellum', 'Jondahl'].map(t => new Skrift.Ord(t));
    const berøring = matchMedia('(hover: none)').matches, VEKT = Skrift.navn, cap = Skrift.storHoyde;
    let str, y = [], L, Ln, navnStr, yn = [];
    const tung = [1, 1, 1]; // hvor tungt hvert ord er nå, 0 til 1
    let visNavn = 1, paa = -1, venter = 0, runde = 0;

    const motor = Motor({
        lerret: document.getElementById('felt'), N: 128,
        maal(W, H, smal, M) {
            const { marg } = motor, topp = 58, bredde = smal ? W - 2 * marg : W * .41 - marg, hoy = smal ? H * .5 - topp : H - topp - marg;
            const over = Skrift.over, luft = (smal ? .075 : .055) + over, em = 3 * cap + 2 * luft + over + .02;
            const linjer = (o, b, vidde) => { const s = Math.min(hoy / em, b / Math.max(...o.map(x => x.naturlig(VEKT, vidde)))); return [s, [0, 1, 2].map(i => topp + s * (over + cap + i * (cap + luft)))]; };
            [str, y] = linjer(ordene, bredde, 27); L = ordene.map(o => Math.min(bredde / str, o.naturlig(VEKT, 138)));
            const hele = W - 2 * marg; [navnStr, yn] = linjer(navnet, hele, smal ? 30 : 62); Ln = navnet.map(o => Math.min(hele / navnStr, ...navnet.map(x => x.naturlig(VEKT, 138))));
            if (!smal) { const ned = Math.max(0, Math.min(H * .79, H - 180) - 34 - y[2]); y = y.map(v => v + ned); } // ordene står på streken
            document.documentElement.style.setProperty('--tx', (smal ? marg : W * .43) + 'px');
            lenker.forEach((a, i) => Object.assign(a.style, { left: marg + 'px', width: (smal ? bredde : L[i] * str) + 'px', top: y[i] - str * (cap + luft / 2 + (i ? 0 : over)) + 'px', height: str * (cap + luft + (i ? 0 : over)) + 'px' }));
            const sky = FORMER.baand(128, M, W, H, smal, smal ? H * .74 : H * .56);
            if (smal) { const h = H * .82, f = [FORMER.tre(128, M, W, h, true), FORMER.hus(128, M, W, h, true), FORMER.enkel(128, M, W, H * .62, true, 'Kontakt')]; return { former: [{ form: sky, sky: true, slor: sky.slor }, ...f.map((form, i) => ({ form, dy: H * [.85, .77, .85][i] - form.rot.y, fast: i === 1 ? () => 1 : null }))] }; }
            const hus = FORMER.hus(128, M, W * .96, H, false);
            return { former: [{ form: sky, sky: true, slor: sky.slor }, { form: FORMER.tre(128, M, W, H, false), dx: W * .015 }, { form: hus, dx: W * .055, fast: () => 1 }, { form: FORMER.enkel(128, M, W, H, false, 'Kontakt') }] };
        },
        ord(m, dt) {
            const { klem, jamn } = m, f = dt ? 1 - Math.exp(-dt * 7) : 1;
            const rute = (o, s, x, yy, l, vis, tyngde, j) => { // vis 0 til 1: vokser fra tynn til tung, bokstav for bokstav
                if (vis <= .001) return;
                const tynn = m.tynnest(s);
                m.tegnOrd(o, x, yy, s, l, i => { const k = jamn(klem(vis * 1.7 - .7 * i / o.n)); return bland(tynn, VEKT, k * tyngde); }, 100, vis * tyngde, j, dt);
            };
            if (visNavn > .5) navnet.forEach((o, j) => rute(o, navnStr, m.marg, yn[j], Ln[j], m.inn < 1 ? klem(m.inn * 2.1 - .75) + .002 : klem((visNavn - .5) * 2) + .002, 1, j));
            else ordene.forEach((o, j) => { const mot = paa < 0 || paa === j ? 1 : 0; tung[j] += (mot - tung[j]) * f; rute(o, str, m.marg, y[j], L[j], klem(1 - visNavn * 2) + .002, .02 + .98 * tung[j], j); });
        },
    });
    if (!motor) return;

    const velg = i => { if (i === paa) return; paa = i; lenker.forEach((a, j) => a.classList.toggle('paa', i === j)); motor.velg(i + 1); };
    let navnTid = 1.3; // så lenge står navnet før ordene kommer
    motor.hver = dt => {
        if (motor.inn >= 1) navnTid -= dt;
        visNavn = motor.klem(visNavn + (navnTid > 0 ? dt : -dt) / .9);
        if (venter > 0 && (venter -= dt) <= 0) velg(-1);
        // Uten mus viser siden selv hva som ligger bak hvert ord
        if (berøring && visNavn <= 0 && (runde += dt) > 4.6) { runde = 0; velg((paa + 1) % 3); }
    };
    if (motor.rolig.matches) visNavn = 0;
    if (berøring) runde = 3.4;
    lenker.forEach((a, i) => {
        a.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { navnTid = 0; venter = 0; velg(i); } });
        a.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') venter = 1.6; });
        a.addEventListener('focus', () => { navnTid = 0; venter = 0; runde = -20; velg(i); });
        a.addEventListener('blur', () => { venter = 1.6; });
    });
    document.querySelector('.hjem').addEventListener('click', e => { e.preventDefault(); velg(-1); runde = 0; navnTid = 2.6; motor.vekk(); });
    motor.start();
})();
