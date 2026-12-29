// Siden følger klokka: papiret er varmt om dagen, gyllent før solnedgang og mørkt om natten. Natten kommer fra øst og glir over siden,
// og dagen kommer samme vei. Når det er mørkt, tennes vinduene i huset, ett etter ett. Klokka er den i nettleseren; ingenting sendes noe sted.
(() => {
    const klem = (x, a = 0, b = 1) => x < a ? a : x > b ? b : x, blend = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t), myk = x => x * x * (3 - 2 * x);
    const rot = document.documentElement, skjema = document.getElementById('velger'), skyver = skjema?.querySelector('input'), naaKnapp = skjema?.querySelector('button'), klokke = document.getElementById('klokke');
    const tema = document.querySelector('meta[name=theme-color]');

    // Når sola står opp og går ned, omtrent, for et sted midt i Sør-Norge
    const sol = d => {
        const dag = (d - new Date(d.getFullYear(), 0, 0)) / 864e5, helling = -.4093 * Math.cos(2 * Math.PI * (dag + 10) / 365.25);
        const halv = Math.acos(klem(-Math.tan(1.04) * Math.tan(helling), -1, 1)) * 12 / Math.PI + .1, sommertid = d.getTimezoneOffset() < new Date(d.getFullYear(), 0, 1).getTimezoneOffset() ? 1 : 0;
        const midt = 12.5 + sommertid; return [midt - halv, midt + halv];
    };
    const [OPP, NED] = sol(new Date()), SKUMRING = .75, MYKT = document.getElementById('lys') ? .16 : .03; // på Kontakt og 404 er grensen skarp, så teksten alltid kan leses
    const DAG = [247, 239, 216], MORGEN = [250, 231, 217], GYLLEN = [249, 224, 184], KVELD = [34, 30, 46], NATT = [17, 17, 24];

    const D = window.DOGN = { mykt: MYKT }; let time = 12;
    /** Regner ut alt for et klokkeslett, i timer */
    const still = t => {
        time = t;
        const morgen = klem((t - OPP + SKUMRING * .8) / (SKUMRING * 1.6)), kveld = klem((t - NED + SKUMRING * .4) / (SKUMRING * 1.6)), ute = MYKT + .1, vei = x => 1 + ute - x * (1 + 2 * ute);
        // skille: hvor grensen går (1 er høyre kant), retning: hvilken side av den det er natt på
        if (t < 12) { D.skille = vei(morgen); D.retning = -1; } else { D.skille = vei(kveld); D.retning = 1; }
        D.moerkt = t < 12 ? 1 - morgen : kveld;
        const gyllen = klem(1 - Math.abs(t - NED) / 1.7), rosa = klem(1 - Math.abs(t - OPP) / 1.5);
        D.papir = blend(blend(DAG, GYLLEN, myk(gyllen)), MORGEN, myk(rosa));
        const dypt = t < 12 ? klem((OPP - t) / 1.6) : klem((t - NED) / 1.6); D.papirNatt = blend(KVELD, NATT, dypt);
        const natt = D.moerkt > .5; rot.classList.toggle('natt', natt);
        const midt = natt ? D.papirNatt : D.papir; tema.content = `rgb(${midt.map(Math.round)})`; rot.style.setProperty('--papir', tema.content);
        const m = Math.round(t * 60) % 1440, tekst = `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; if (skjema) { klokke.textContent = tekst; skyver.setAttribute('aria-valuetext', tekst); }
        dispatchEvent(new Event('scroll')); // vekker tegningen
    };

    /* ---------- Vinduene ---------- */
    // [vegg, fra, til, bunn, topp, tennes, slukkes, om morgenen]: samme mål som i former.js
    const VINDUER = [
        ['f', -6.1, -4.6, 3.35, 4.45, 21, 23.6, 1], ['f', -3.7, -2.2, 3.35, 4.45, 15.8, 22.7, 0], ['f', -1.2, 1.2, 2.45, 4.45, 15.2, 23.2, 1], ['f', 2.2, 3.7, 3.35, 4.45, 16.4, 21.5, 1], ['f', 4.6, 6.1, 3.35, 4.45, 17.6, 24.8, 0],
        ['h', -2.6, -.7, 3.35, 4.45, 17.6, 24.8, 0], ['h', .8, 2.6, 2.45, 4.45, 16, 22.2, 1], ['v', -2.6, -.7, 3.35, 4.45, 20.2, 22.9, 0], ['v', .8, 2.6, 3.35, 4.45, 21, 23.6, 1],
        ['b', -5.4, -3.6, 3.35, 4.45, 18, 21, 0], ['b', -.9, .9, 3.35, 4.45, 16.8, 23, 1], ['b', 3.6, 5.4, 3.35, 4.45, 19, 22, 0],
        ['f', -5.8, -4, .9, 1.8, 17.2, 20.6, 0], ['f', -2.4, -.6, .9, 1.8, 19.4, 21.8, 0], ['f', 1, 2.1, .02, 1.95, 15.4, 30, 1], ['h', -1, 1, .9, 1.8, 18.6, 22.4, 0], ['v', -1, 1, .9, 1.8, 17.2, 20.6, 0],
    ];
    const LZ = 3.75, LX = 7, paa = (v, a, y) => v === 'f' ? [a, y, LZ + .03] : v === 'b' ? [-a, y, -LZ - .03] : v === 'h' ? [LX + .03, y, -a] : [-LX - .03, y, a];
    const tent = ([, , , , , fra, til, morgen]) => {
        const t = time < 12 ? time + 24 : time, kveld = klem((t - fra) * 9) * (1 - klem((t - til) * 9)), tidlig = morgen ? klem((time - 6.2 - fra % 1) * 9) * (1 - klem((time - 8.9) * 3)) * (time < 12 ? 1 : 0) : 0;
        return Math.max(kveld, tidlig);
    };
    const lerret = document.getElementById('lys'), c = lerret?.getContext('2d'); let malt = false;
    window.VED_BILDE = ({ p, former, W, H }) => {
        const styrke = klem((p - 1.9) / .1) * klem((2.16 - p) / .1), hus = former[2];
        if (!hus || !hus.punkt || styrke <= 0 || D.moerkt <= 0) { if (malt) { c.clearRect(0, 0, lerret.width, lerret.height); malt = false; } return; }
        const tett = Math.min(devicePixelRatio || 1, 2), b = Math.round(W * tett), h = Math.round(lerret.offsetHeight * tett);
        if (lerret.width !== b || lerret.height !== h) { lerret.width = b; lerret.height = h; }
        c.setTransform(tett, 0, 0, tett, 0, 0); c.clearRect(0, 0, W, h); malt = true;
        for (const v of VINDUER) {
            const [vegg, a, e, y0, y1] = v, k = [paa(vegg, a, y0), paa(vegg, e, y0), paa(vegg, e, y1), paa(vegg, a, y1)].map(q => hus.punkt(...q));
            if (k[1][0] <= k[0][0]) continue; // veggen vender bort
            const x = (k[0][0] + k[1][0]) / 2, her = klem(((x / W - D.skille) * D.retning + D.mykt) / (2 * D.mykt)), l = tent(v) * styrke * her;
            if (l < .01) continue;
            const g = c.createLinearGradient(0, k[2][1], 0, k[0][1]); g.addColorStop(0, `rgba(255,214,140,${.95 * l})`); g.addColorStop(1, `rgba(255,164,72,${.8 * l})`);
            c.shadowColor = `rgba(255,150,60,${.8 * l})`; c.shadowBlur = H * .045 * tett; c.fillStyle = g;
            c.beginPath(); k.forEach((q, i) => i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1])); c.closePath(); c.fill();
        }
    };

    /* ---------- Klokka, og skyveren på forslagene ---------- */
    const klokka = () => { const d = new Date(); return d.getHours() + d.getMinutes() / 60; };
    let naa = true;
    const folg = () => { if (naa) { if (skjema) skyver.value = klokka() * 60; still(klokka()); } };
    setInterval(folg, 20000); document.addEventListener('visibilitychange', folg);
    const kl = parseFloat(new URLSearchParams(location.search).get('kl')); // ?kl=22 viser siden slik den er da
    if (!skjema) { if (kl >= 0 && kl < 24) { naa = false; still(kl); } else folg(); return; }
    const velg = paa => { naa = paa; naaKnapp.setAttribute('aria-pressed', paa); };
    skyver.addEventListener('input', () => { velg(false); still(skyver.value / 60); });
    naaKnapp.addEventListener('click', () => { // glir tilbake til klokka er riktig igjen
        const fra = time, til = klokka(), start = performance.now(), rolig = matchMedia('(prefers-reduced-motion: reduce)').matches; velg(false);
        const steg = n => { const t = rolig ? 1 : klem((n - start) / 900); still(fra + (til - fra) * myk(t)); skyver.value = time * 60; if (t < 1) requestAnimationFrame(steg); else { velg(true); folg(); } }; requestAnimationFrame(steg);
    });
    skjema.addEventListener('submit', e => e.preventDefault());
    if (kl >= 0 && kl < 24) { velg(false); skyver.value = kl * 60; still(kl); } else folg();
    // Skyveren viser selv når det er mørkt
    const pst = t => (t / 24 * 100).toFixed(1) + '%';
    skyver.style.setProperty('--spor', `linear-gradient(90deg, #4a4560 ${pst(OPP - .6)}, #ffc98f ${pst(OPP)}, #ffd977 ${pst(OPP + 1)}, #ffd977 ${pst(NED - 1)}, #ffb072 ${pst(NED)}, #4a4560 ${pst(NED + .6)})`);
})();
