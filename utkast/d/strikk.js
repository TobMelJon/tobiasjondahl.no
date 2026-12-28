// Bygger prosjektlappene fra prosjekter.js, og strikker et mønster av hvert navn.
// Samme navn gir alltid samme mønster, så et nytt prosjekt trenger ikke bilde.
(() => {
    const NS = 'http://www.w3.org/2000/svg';
    const FARGER = [ // bunn, mønster
        ['#a93226', '#f5f3ec'], ['#12395c', '#f5f3ec'], ['#f0ebdd', '#1f4d3a'], ['#d99a1c', '#17263a'],
        ['#1f4d3a', '#f0ebdd'], ['#f0ebdd', '#a93226'], ['#7fa3b8', '#12263a'], ['#2b2f38', '#e3b04b'],
    ];

    // Fast tilfeldighet ut fra teksten
    const terning = tekst => {
        let h = 2166136261;
        for (const c of tekst) h = Math.imul(h ^ c.codePointAt(0), 16777619);
        return () => {
            h = Math.imul(h ^ (h >>> 15), 2246822507);
            h = Math.imul(h ^ (h >>> 13), 3266489909);
            return ((h ^= h >>> 16) >>> 0) / 4294967296;
        };
    };

    // Rosen: ringer på skrå og ringer på rett, lagt oppå hverandre. Blir alltid symmetrisk.
    const R = 8, N = 2 * R;
    const rose = tekst => {
        for (let forsok = 0; ; forsok++) {
            const t = terning(tekst + forsok);
            const skraa = Array.from({ length: N + 1 }, () => t() < .5);
            const rett = Array.from({ length: R + 1 }, () => t() < .5);
            const rute = Array.from({ length: N }, (_, y) => Array.from({ length: N }, (_, x) => {
                const a = Math.abs(x - R), b = Math.abs(y - R);
                return skraa[a + b] !== rett[Math.max(a, b)];
            }));
            const andel = rute.flat().filter(Boolean).length / (N * N);
            if ((andel > .36 && andel < .6) || forsok > 40) return rute;
        }
    };

    let nr = 0;
    const strikk = (tekst, maske, [bunn, farge]) => {
        const b = maske, h = maske * .86, id = `strikk-${nr++}`;
        // Én maske er en liten V
        const v = (x, y) => `M${x * b} ${y * h}l${b / 2} ${h * .55}v${h * .92}l${-b / 2} ${-h * .55}zM${(x + 1) * b} ${y * h}l${-b / 2} ${h * .55}v${h * .92}l${b / 2} ${-h * .55}z`;
        let pa = '', av = '';
        rose(tekst).forEach((rad, y) => rad.forEach((r, x) => {
            const d = v(x, y) + (y === N - 1 ? v(x, -1) : ''); // nederste rad stikker inn øverst i neste
            if (r) pa += d; else av += d;
        }));
        const svg = document.createElementNS(NS, 'svg');
        svg.setAttribute('aria-hidden', 'true');
        svg.innerHTML = `<defs><pattern id="${id}" width="${N * b}" height="${N * h}" patternUnits="userSpaceOnUse">` +
            `<rect width="100%" height="100%" fill="${bunn}"/><path d="${av}" fill="${bunn}" stroke="#000" stroke-opacity=".13" stroke-width=".8"/>` +
            `<path d="${pa}" fill="${farge}" stroke="${bunn}" stroke-opacity=".55" stroke-width=".8"/></pattern></defs>` +
            `<rect width="100%" height="100%" fill="url(#${id})"/>`;
        return svg;
    };

    document.querySelectorAll('[data-strikk]').forEach(e => e.append(strikk(e.dataset.strikk, 5.66, ['#f5f3ec', '#a93226'])));

    const liste = document.getElementById('lapper');
    const n = PROSJEKTER.length;
    const [lapp, hoyde, navn, maske] = n <= 4 ? ['420px', 'clamp(220px, 27vw, 400px)', 'clamp(1.8rem, 3vw, 2.6rem)', 13]
        : n <= 10 ? ['280px', '230px', '1.6rem', 9.5] : ['215px', '150px', '1.3rem', 7];
    liste.style.setProperty('--lapp', lapp);
    if (n > 4) {
        liste.classList.add('mange');
        liste.style.setProperty('--fyll', 'auto-fill');
    }
    liste.style.setProperty('--hoyde', hoyde);
    liste.style.setProperty('--navn', navn);

    // Fargen følger plassen i prosjekter.js, så gamle prosjekter beholder sin når nye legges til nederst
    PROSJEKTER.map((p, i) => ({ ...p, farger: FARGER[i % FARGER.length] })).sort((a, b) => b.ar - a.ar).forEach(p => {
        const li = document.createElement('li');
        const a = document.createElement('a');
        a.href = p.lenke;

        const flate = document.createElement('div');
        flate.className = 'monster';
        if (p.bilde) {
            const img = document.createElement('img');
            Object.assign(img, { src: p.bilde, alt: '', loading: 'lazy' });
            flate.append(img);
        } else {
            flate.append(strikk(p.navn, maske, p.farger));
        }

        const h = document.createElement('h3');
        h.textContent = p.navn;
        const om = document.createElement('p');
        om.textContent = p.om;
        const info = document.createElement('p');
        info.className = 'info';
        info.textContent = `${p.ar}, ${p.status}, ${p.privat ? 'privat' : 'åpent for alle'}`;
        a.append(flate, h, om, info);
        li.append(a);
        liste.append(li);
    });
})();
