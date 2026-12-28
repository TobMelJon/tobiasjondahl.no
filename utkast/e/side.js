// De to første prosjektene i prosjekter.js får full bredde. Resten står i registeret under.
(() => {
    const UTVALGTE = 2;
    const utvalgte = document.getElementById('utvalgte');

    PROSJEKTER.slice(0, UTVALGTE).forEach((p, nr) => {
        const [forste, ...resten] = p.bilder || [];
        const linje = (navn, verdi) => verdi ? lag('div', '', lag('dt', '', navn), lag('dd', '', verdi)) : null;
        const h = lag('h2', '', p.navn);
        h.id = `p-${nr}`;

        const bilder = forste
            ? lag('div', 'bilder', skjermbilde(forste, '(min-width: 1440px) 1328px, 94vw', nr === 0),
                ...resten.slice(0, 2).map(b => skjermbilde(b, '(min-width: 700px) 46vw, 94vw')))
            : null;

        const del = lag('section', 'prosjekt' + (forste ? '' : ' uten-bilde'),
            lag('div', 'hode', h, lag('p', 'kort', p.kort)),
            bilder,
            lag('div', 'fakta',
                lag('div', 'tekst', p.loser ? lag('p', '', p.loser) : null, veier(p)),
                p.detaljer ? lag('ul', 'detaljer', ...p.detaljer.map(d => lag('li', '', d))) : null,
                lag('dl', '',
                    linje('Status', p.status),
                    linje('Startet', String(p.ar)),
                    linje('Tilgang', p.privat ? 'Privat' : 'Åpen'),
                    linje('Laget med', p.teknologi && p.teknologi.join(', ')))));
        del.setAttribute('aria-labelledby', h.id);
        utvalgte.append(del);
    });

    const flere = PROSJEKTER.slice(UTVALGTE);
    if (!flere.length) return;
    document.getElementById('register').hidden = false;
    document.getElementById('rader').append(...flere.map(p => {
        const a = lenke(p.demo || p.lenke, '',
            lag('span', 'navn', p.navn));
        a.append(lag('span', 'kort', p.kort),
            lag('span', 'tek', (p.teknologi || []).join(', ')),
            lag('span', 'status', p.status + (p.privat ? ', privat' : '')),
            lag('span', 'ar', String(p.ar)));
        return lag('li', '', a);
    }));
})();
