// Navnene står i en liste, og det valgte prosjektet vises ved siden av (på mobil: rett under navnet).
// Adressen husker valget, så et prosjekt kan lenkes til: #slektstre
(() => {
    const benk = document.getElementById('benk');
    const bred = matchMedia('(min-width: 960px)');
    const n = PROSJEKTER.length;
    const id = p => p.navn.toLowerCase().replace(/[^a-z0-9æøå]+/g, '-');
    benk.dataset.antall = n <= 4 ? 'faa' : n <= 10 ? 'noen' : 'mange';
    benk.style.setProperty('--rader', n);

    const deler = PROSJEKTER.map((p, i) => {
        const knapp = lag('button', '', lag('span', 'navn', p.navn), lag('span', 'ar', String(p.ar)),
            n <= 4 ? lag('span', 'under', p.kort) : null);
        knapp.type = 'button';
        knapp.id = 'k-' + id(p);
        const [forste, ...resten] = p.bilder || [];
        const rute = lag('div', 'rute',
            forste ? skjermbilde(forste, '(min-width: 1500px) 1000px, (min-width: 960px) 68vw, 94vw', i === 0) : null,
            lag('div', 'fakta',
                lag('div', '', n <= 4 ? null : lag('p', 'kort', p.kort), p.loser ? lag('p', 'loser', p.loser) : null, veier(p)),
                lag('div', 'side',
                    p.detaljer ? lag('ul', '', ...p.detaljer.map(d => lag('li', '', d))) : null,
                    lag('p', 'smaatt', `${p.status}, ${p.privat ? 'privat' : 'åpen for alle'}. `,
                        p.teknologi ? `Laget med ${p.teknologi.join(', ')}.` : null))),
            resten.length ? lag('div', 'flere', ...resten.slice(0, 2).map(b => skjermbilde(b, '(min-width: 960px) 34vw, 94vw'))) : null);
        rute.id = 'r-' + id(p);
        rute.setAttribute('role', 'region');
        rute.setAttribute('aria-label', p.navn);
        knapp.setAttribute('aria-controls', rute.id);
        const tittel = lag('h2', '', knapp);
        tittel.style.setProperty('--rad', i + 1);
        benk.append(tittel, rute);
        return { p, knapp, rute, tittel };
    });

    let valgt = -1;
    const vis = (nr, husk) => {
        valgt = nr;
        deler.forEach((d, i) => {
            d.knapp.setAttribute('aria-expanded', String(i === nr));
            d.rute.hidden = i !== nr;
        });
        if (husk && nr >= 0) history.replaceState(null, '', '#' + id(deler[nr].p));
    };

    deler.forEach((d, i) => {
        d.knapp.addEventListener('click', () => {
            // På mobil lukkes et åpent prosjekt når man trykker igjen. På bred skjerm er alltid ett åpent.
            const for_ = d.knapp.getBoundingClientRect().top;
            vis(i === valgt && !bred.matches ? -1 : i, true);
            // Navnet blir stående under fingeren selv om noe over det ble lukket
            if (!bred.matches) scrollBy({ top: d.knapp.getBoundingClientRect().top - for_, behavior: 'instant' });
        });
        d.knapp.addEventListener('keydown', e => {
            const til = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[e.key];
            if (til === undefined || !deler[til]) return;
            e.preventDefault();
            deler[til].knapp.focus({ preventScroll: bred.matches });
            if (bred.matches) vis(til, true);
        });
    });

    const fraAdressen = () => deler.findIndex(d => '#' + id(d.p) === decodeURIComponent(location.hash));
    vis(Math.max(0, fraAdressen()));
    addEventListener('hashchange', () => { const i = fraAdressen(); if (i >= 0) vis(i); });
    bred.addEventListener('change', () => { if (valgt < 0) vis(0); });
})();
