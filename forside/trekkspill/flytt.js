// Felles for forslagene der tegningen skal stå et annet sted enn på forsiden: flytter en form sidelengs, og strekker bakken så den fortsatt går fra kant til kant.
// H for en form som skal ha streken på høyden G (formene legger den på 80 % av høyden, og minst 180 px over bunnen)
const hoydeFor = G => Math.max(G / .8, G + 180);
// Trappen og stolpene på huset, og rota på treet, går under streken. Så mye må de løftes for ikke å tråkke på ordene
const under = form => form.flater ? (form.rot.x - form.rot.venstre) / 11.8 * 3.1 : 14;
const flyttet = (form, x, W, N, M) => {
    const fra = form.rot.x, dx = x - fra, K = W * .28, ut = [(fra + W * .1 - K), (W * 1.1 - fra - K)], inn = [Math.max(1, x + W * .1 - K), Math.max(1, W * 1.1 - x - K)];
    return {
        ...form, rot: { ...form.rot, x },
        gjor(a, ...mer) {
            form.gjor(a, ...mer);
            for (let o = 0, n = N * M * FELT; o < n; o += FELT) { const d = a[o] - fra, s = d < 0 ? 0 : 1, l = Math.abs(d) - K; a[o] = l > 0 ? x + (s ? 1 : -1) * (K + l * inn[s] / ut[s]) : a[o] + dx; }
        },
        ...(form.flater && { get dybde() { return form.dybde; }, flater() { const p = form.flater(); for (let i = 0; i < p.length; i += 3) p[i] += dx; return p; }, punkt(...q) { const [a, b] = form.punkt(...q); return [a + dx, b]; } }),
    };
};

/** Peker, tastatur og telefon: velg(i) kalles når noen er på lenke i, og med -1 når de har gått. Uten mus viser siden lenkene etter tur. */
const folgLenker = (lenker, motor, velg, pause = .5) => {
    const berøring = matchMedia('(hover: none)').matches;
    let paa = -1, venter = 0, runde = 2.6;
    const sett = i => { venter = 0; if (i === paa) return; paa = i; lenker.forEach((a, j) => a.classList.toggle('paa', i === j)); document.body.classList.toggle('valgt', i >= 0); velg(i); motor.vekk(); };
    lenker.forEach((a, i) => {
        a.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') sett(i); });
        a.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') venter = pause; });
        a.addEventListener('focus', () => { runde = -20; sett(i); });
        a.addEventListener('blur', () => { venter = pause; });
    });
    document.querySelector('.hjem').addEventListener('click', e => { e.preventDefault(); sett(-1); runde = 0; });
    motor.hver = dt => {
        if (venter > 0 && (venter -= dt) <= 0) sett(-1);
        if (berøring && motor.inn >= 1 && (runde += dt) > 4.4) { runde = 0; sett(paa + 1 < lenker.length ? paa + 1 : -1); }
    };
};
