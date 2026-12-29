// Kartet: stedene er menyen. Peker du på et sted, går det ringer i vannet rundt det, og ledene dit trer fram.
(() => {
    const lenker = [...document.querySelectorAll('#ord a')], ordene = lenker.map(a => new Skrift.Ord(a.querySelector('b').textContent)), navnet = ['Tobias', 'Mellum', 'Jondahl'].map(t => new Skrift.Ord(t));
    const VEKT = Skrift.navn, cap = Skrift.storHoyde, over = Skrift.over, styrke = [0, 0, 0], N = 288;
    let str, y = [], L, S = [], sted = [], paa = -1;
    const motor = Motor({
        lerret: document.getElementById('felt'), N,
        maal(W, H, smal, M) {
            const { marg } = motor, luft = (smal ? .075 : .055) + over, topp = 58;
            // Navnet står ute på havet, som tittelen på et gammelt kart
            const bredde = smal ? W - 2 * marg : Math.min(W - H * .86 - 2 * marg, W * .5), hoy = smal ? H * .27 : H * .62;
            str = Math.min(hoy / (3 * cap + 2 * luft + over), bredde / Math.max(...navnet.map(o => o.naturlig(VEKT, smal ? 60 : 40))));
            L = Math.min(bredde / str, ...navnet.map(o => o.naturlig(VEKT, 138))); y = [0, 1, 2].map(i => topp + str * (over + cap + i * (cap + luft)));
            const ram = smal ? { L: Math.min(W * 1.12, (H - y[2]) * .9), y0: y[2] + H * .005, topp: y[2] + 22, bunn: H - 84 } : { L: H * 1.02, y0: -H * .01 }; 
            ram.x0 = W - ram.L * (smal ? .985 : 1.04);
            const h = smal ? Math.min(28, Math.max(17, W * .05)) : Math.max(20, H * .042);
            if (!smal) ram.y0 = Math.max(ram.y0, 52 + h * 1.8 - STEDER[0][1] * ram.L); // øverste navn går klar av toppmenyen
            const kart = FORMER.kart(N, M, W, H, ram, styrke, motor.pek);
            S = kart.steder;
            // Navnene på stedene: [side, opp eller ned]
            sted = ordene.map((o, i) => {
                const s = h / cap, b = o.naturlig(VEKT, 100) * s, [x, yy] = S[i], v = [['v', -1], ['h', .5], ['h', .5]][i];
                const lx = v[0] === 'h' ? x + h * .75 : Math.min(W - marg - b, x - b * .5), ly = v[1] < 0 ? yy - h * .75 : yy + h * .5;
                Object.assign(lenker[i].style, { left: Math.min(lx, x) - 14 + 'px', top: Math.min(ly - h, yy) - 14 + 'px', width: Math.max(lx + b, x) - Math.min(lx, x) + 28 + 'px', height: Math.max(ly, yy) - Math.min(ly - h, yy) + 28 + 'px' });
                return { x: lx, y: ly, s, L: b / s, h };
            });
            return { former: [{ form: kart, fast: () => 1, slor: kart.slor }] };
        },
        ord(m, dt) {
            const { klem, jamn } = m, f = dt ? 1 - Math.exp(-dt * 5) : 1, tynn = m.tynnest(str);
            navnet.forEach((o, l) => m.tegnOrd(o, m.marg, y[l], str, L, i => tynn + (VEKT - tynn) * jamn(klem(m.inn * 2.1 - .75 - i * .055 - l * .09)), 100, m.inn, l, dt));
            ordene.forEach((o, i) => {
                styrke[i] += ((paa === i ? 1 : 0) - styrke[i]) * f;
                const t = sted[i], tt = m.tynnest(t.s), vis = jamn(klem(m.inn * 2.4 - 1.2 - i * .12)); if (vis <= 0) return;
                const hvile = paa < 0 || paa === i ? 1 : 0; t.v = (t.v ?? 1) + (hvile - (t.v ?? 1)) * f;
                m.tegnOrd(o, t.x, t.y, t.s, t.L, () => tt + (VEKT - tt) * vis * (.18 + .82 * t.v), 100, 0, i, dt);
                // Prikken på stedet
                const r = t.h * (.2 + .13 * styrke[i]) * vis, [x, yy] = S[i], T = m.T.flater;
                for (let k = 0; k < 28; k++) for (const a of [null, k, k + 1]) { T[m.nf++] = (x + (a === null ? 0 : r * Math.cos(a / 14 * Math.PI))) * m.tett; T[m.nf++] = (yy + (a === null ? 0 : r * Math.sin(a / 14 * Math.PI))) * m.tett; }
            });
        },
    });
    if (!motor) return;
    folgLenker(lenker, motor, i => { paa = i; });
    motor.start();
})();
