// Siden virker uten dette. Her er bare to småting: knappen som bytter mellom
// dag og natt, og øynene på loftet i arkivet som følger med på deg.
(() => {
    const rot = document.documentElement;
    const morkt = matchMedia('(prefers-color-scheme: dark)');
    const knapp = document.getElementById('himmellys');
    knapp.hidden = false;
    knapp.addEventListener('click', () => {
        const natt = rot.dataset.tid ? rot.dataset.tid === 'natt' : morkt.matches;
        rot.dataset.tid = natt ? 'dag' : 'natt';
    });

    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const oyne = document.querySelector('.oyne');
    const pupiller = document.querySelector('.pupiller');
    addEventListener('pointermove', e => {
        const r = oyne.getBoundingClientRect();
        const dx = e.clientX - (r.left + r.width / 2);
        const dy = e.clientY - (r.top + r.height / 2);
        const d = Math.hypot(dx, dy);
        const n = d ? Math.min(4, d / 20) / d : 0;
        pupiller.setAttribute('transform', `translate(${dx * n} ${dy * n})`);
    }, { passive: true });
})();
