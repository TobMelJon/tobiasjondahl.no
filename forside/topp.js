// Forslag: samme topp i Slektstre og Huset som på forsiden (se topp.css). Skjer bare med ?topp=felles i adressen, og rører ingenting annet på siden.
(() => {
    const valg = new URLSearchParams(location.search); if (valg.get('topp') !== 'felles') return;
    const STEDER = [['Slektstre', '/slektstre/'], ['Huset', '/hus/'], ['Kontakt', '/kontakt/']], her = STEDER.find(([, sti]) => location.pathname.startsWith(sti)), boks = document.querySelector('#topp .tittel, .top .brand');
    if (!her || !boks) return;
    const lag = (navn, klasse, ...barn) => { const e = document.createElement(navn); if (klasse) e.className = klasse; e.append(...barn); return e; }, lenke = (til, klasse, ...barn) => { const a = lag('a', klasse, ...barn); a.href = til; return a; };
    // Forslaget og demoen følger med til neste sted, så man kan gå fram og tilbake
    const videre = sti => sti === '/kontakt/' ? sti : sti + '?' + (valg.has('demo') ? 'demo&' : '') + 'topp=felles';
    const ark = lag('link'); ark.rel = 'stylesheet'; ark.href = '/forside/topp.css'; document.head.append(ark);
    const hjem = lenke('/', 'ft-hjem', 'Tobias', lag('span', '', ' Mellum Jondahl')); hjem.setAttribute('aria-label', 'Tobias Mellum Jondahl, til forsiden');
    const sted = lag('details', 'ft-sted', lag('summary', '', her[0]), lag('div', 'ft-steder', ...STEDER.filter(s => s !== her).map(([n, s]) => lenke(videre(s), '', n))));
    boks.prepend(lag('div', 'ft', hjem, sted));
    const topp = boks.closest('header'); topp.classList.add('har-ft'); topp.classList.toggle('moerk', her[1] === '/hus/');
    addEventListener('pointerdown', e => { if (!sted.contains(e.target)) sted.open = false; });
    addEventListener('keydown', e => { if (e.key === 'Escape' && sted.open) { sted.open = false; sted.firstChild.focus(); } });
})();
