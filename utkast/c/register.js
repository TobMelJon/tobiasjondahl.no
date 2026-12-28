// Bygger registeret fra prosjekter.js. Få prosjekter får stor plass,
// mange får tette linjer og et søkefelt.
(() => {
    const liste = document.getElementById('register');
    const lag = (tag, klasse, tekst) => {
        const e = document.createElement(tag);
        e.className = klasse;
        if (tekst !== undefined) e.textContent = tekst;
        return e;
    };

    const rader = [...PROSJEKTER].sort((a, b) => b.ar - a.ar).map(p => {
        const li = document.createElement('li');
        const a = lag('a', '');
        a.href = p.lenke;
        const info = lag('span', 'info');
        info.append(lag('span', p.status === 'under arbeid' ? 'arbeid' : '', stor(p.status)), p.privat ? ', privat' : ', åpent for alle');
        a.append(lag('span', 'navn', p.navn), lag('span', 'ar', p.ar), lag('span', 'setning', p.om), info);
        if (p.bilde) {
            const img = lag('img', '');
            img.src = p.bilde;
            img.alt = '';
            img.loading = 'lazy';
            a.append(img);
        }
        li.append(a);
        liste.append(li);
        return { li, tekst: `${p.navn} ${p.om} ${p.ar} ${p.status}`.toLowerCase() };
    });

    const n = rader.length;
    liste.dataset.storrelse = n <= 4 ? 'stor' : n <= 10 ? 'middels' : 'tett';

    if (n > 10) {
        const sok = document.getElementById('sok');
        const treff = document.getElementById('treff');
        document.getElementById('filter').hidden = false;
        sok.addEventListener('input', () => {
            const q = sok.value.trim().toLowerCase();
            let antall = 0;
            for (const r of rader) {
                r.li.hidden = !r.tekst.includes(q);
                if (!r.li.hidden) antall++;
            }
            treff.textContent = q ? `${antall} av ${n}` : '';
        });
    }

    function stor(s) { return s[0].toUpperCase() + s.slice(1); }
})();
