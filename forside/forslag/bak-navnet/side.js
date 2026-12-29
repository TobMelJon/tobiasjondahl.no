// Navnet står som på forsiden. Peker du på et av ordene under, blir navnet hårtynt, og treet eller huset vokser fram gjennom bokstavene.
(() => {
    const lenker = [...document.querySelectorAll('#ord a')], rad = document.getElementById('ord'), navnet = ['Tobias', 'Mellum', 'Jondahl'].map(t => new Skrift.Ord(t));
    const VEKT = Skrift.navn, cap = Skrift.storHoyde, over = Skrift.over;
    let str, y = [], L, tynt = 0, mal = 0, midt = 0;
    const motor = Motor({
        lerret: document.getElementById('felt'), N: 128,
        maal(W, H, smal, M) {
            const { marg } = motor, topp = 58, hele = W - 2 * marg, G = rad.getBoundingClientRect().top - (smal ? 18 : 22), luft = (smal ? .075 : .055) + over;
            const hoy = (smal ? H * .46 : G - 14) - topp;
            str = Math.min(hoy / (3 * cap + 2 * luft + over + .02), hele / Math.max(...navnet.map(o => o.naturlig(VEKT, smal ? 30 : 62))));
            L = Math.min(hele / str, ...navnet.map(o => o.naturlig(VEKT, 138))); y = [0, 1, 2].map(i => topp + str * (over + cap + i * (cap + luft)));
            const sky = FORMER.baand(128, M, W, H, smal, smal ? (y[2] + G) / 2 : G * .62);
            const h = smal ? G / .59 : hoydeFor(G), x = W * .5;
            const f = [FORMER.tre(128, M, W, h, smal), FORMER.hus(128, M, smal ? W : W * .96, h, smal), FORMER.enkel(128, M, W, h, smal, 'Kontakt')];
            return { former: [{ form: sky, sky: true, slor: sky.slor }, ...f.map((form, i) => ({ form: smal ? form : flyttet(form, x, W, 128, M), dy: G - form.rot.y - under(form), fast: i === 1 ? () => 1 : null }))] };
        },
        ord(m, dt) {
            const { klem, jamn } = m, tynn = m.tynnest(str);
            tynt = dt ? klem(tynt + (mal ? dt / .7 : -dt / .9)) : mal;
            // Bokstavene slipper taket fra der ordet du peker på står, og utover
            navnet.forEach((o, l) => m.tegnOrd(o, m.marg, y[l], str, L, i => {
                const fjern = Math.min(1, Math.abs(m.marg + o.midt[i] * str - midt) / m.W + (2 - l) * .16);
                return tynn + (VEKT - tynn) * jamn(klem(m.inn * 2.1 - .75 - i * .055 - l * .09)) * (1 - jamn(klem(tynt * 1.7 - fjern * .7)));
            }, 100, (1 - tynt) * m.inn, l, dt));
        },
    });
    if (!motor) return;
    folgLenker(lenker, motor, i => { mal = i >= 0 ? 1 : 0; if (i >= 0) { const r = lenker[i].getBoundingClientRect(); midt = r.left + r.width / 2; } motor.velg(i + 1); });
    motor.start();
})();
