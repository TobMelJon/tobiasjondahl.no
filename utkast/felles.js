// Småting begge utkastene bruker for å bygge prosjektene fra prosjekter.js.
const lag = (tag, klasse, ...innhold) => {
    const e = document.createElement(tag);
    if (klasse) e.className = klasse;
    e.append(...innhold.filter(x => x !== null && x !== undefined));
    return e;
};

const lenke = (href, klasse, tekst, om) => {
    const a = lag('a', klasse, tekst);
    a.href = href;
    if (om) a.setAttribute('aria-label', om);
    return a;
};

/* Skjermbilde med tekst under. Bytter til mørk utgave når den finnes. */
const skjermbilde = (b, sizes, straks) => {
    const sett = navn => `../skjermbilder/${navn}-800.webp 800w, ../skjermbilder/${navn}-1600.webp 1600w`;
    const p = lag('picture');
    if (b.mork) {
        const s = lag('source');
        Object.assign(s, { media: '(prefers-color-scheme: dark)', srcset: sett(b.fil + '-mork'), sizes });
        p.append(s);
    }
    const i = lag('img');
    if (!straks) i.loading = 'lazy';
    Object.assign(i, { alt: b.alt || '', width: 1600, height: 1000, sizes, srcset: sett(b.fil), src: `../skjermbilder/${b.fil}-800.webp` });
    p.append(i);
    return lag('figure', '', p, b.tekst ? lag('figcaption', '', b.tekst) : null);
};

/* Lenkene til et prosjekt: private sier fra om innlogging, og en åpen prøveutgave får egen lenke */
const veier = p => lag('p', 'veier',
    lenke(p.lenke, 'vei', p.privat ? 'Logg inn' : 'Åpne', `${p.privat ? 'Logg inn på' : 'Åpne'} ${p.navn}`),
    p.demo ? lenke(p.demo, 'vei', 'Prøv med eksempeldata', `Prøv ${p.navn} med eksempeldata`) : null);
