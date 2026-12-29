// To forslag til samme topp i Slektstre, Huset og Kontakt som på forsiden (se topp.css). Skjer bare med ?topp= i adressen, og rører ingenting annet på siden.
//   ?topp=ny      forsidens egen topplinje øverst: navnet til venstre, de tre stedene til høyre. Verktøyene kommer på raden under.
//   ?topp=felles  alt på én rad: navnet, og stedet man er på som en liten meny
(() => {
    const valg = new URLSearchParams(location.search), type = valg.get('topp'); if (type !== 'felles' && type !== 'ny') return;
    const STEDER = [['Slektstre', '/slektstre/'], ['Huset', '/hus/'], ['Kontakt', '/kontakt/']], her = STEDER.find(([, sti]) => location.pathname.startsWith(sti)), topp = document.querySelector('header#topp, header.top, header#meny');
    if (!her || !topp) return;
    const lag = (navn, klasse, ...barn) => { const e = document.createElement(navn); if (klasse) e.className = klasse; e.append(...barn); return e; }, lenke = (til, klasse, ...barn) => { const a = lag('a', klasse, ...barn); a.href = til; return a; };
    // Forslaget og demoen følger med til neste sted, så man kan gå fram og tilbake
    const videre = sti => sti + '?' + (valg.has('demo') ? 'demo&' : '') + 'topp=' + type;
    const ark = lag('link'); ark.rel = 'stylesheet'; ark.href = '/forside/topp.css'; document.head.append(ark);
    const hjem = lenke('/', type === 'ny' ? '' : 'ft-hjem', 'Tobias', lag('span', '', ' Mellum Jondahl')); hjem.setAttribute('aria-label', 'Tobias Mellum Jondahl, til forsiden');
    topp.classList.toggle('moerk', her[1] === '/hus/');
    if (type === 'ny') {
        if (topp.id === 'meny') return; // kontaktsiden har denne linjen fra før
        const meny = lag('nav', '', ...STEDER.map(s => { const a = lenke(videre(s[1]), '', s[0]); a.dataset.navn = s[0]; if (s === her) a.setAttribute('aria-current', 'page'); return a; })); meny.setAttribute('aria-label', 'Nettstedet');
        topp.prepend(lag('div', 'tn', hjem, meny)); topp.classList.add('har-tn'); return;
    }
    const sted = lag('details', 'ft-sted', lag('summary', '', her[0]), lag('div', 'ft-steder', ...STEDER.filter(s => s !== her).map(([n, s]) => lenke(videre(s), '', n))));
    (topp.querySelector('.tittel, .brand') || topp).prepend(lag('div', 'ft', hjem, sted));
    topp.classList.add('har-ft');
    addEventListener('pointerdown', e => { if (!sted.contains(e.target)) sted.open = false; });
    addEventListener('keydown', e => { if (e.key === 'Escape' && sted.open) { sted.open = false; sted.firstChild.focus(); } });
})();
