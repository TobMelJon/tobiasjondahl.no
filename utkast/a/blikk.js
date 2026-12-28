// Siden virker uten dette. CSS-en snur blikket når en lenke er valgt;
// her får også de uten mus se det: et lite blikk mot lenkene når siden er lastet,
// og når noen trykker på bildet.
(() => {
    const motiv = document.getElementById('motiv');
    let klokke;

    const seBort = ms => {
        clearTimeout(klokke);
        motiv.classList.add('ser-bort');
        klokke = setTimeout(() => motiv.classList.remove('ser-bort'), ms);
    };

    motiv.addEventListener('click', () => seBort(1100));

    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
        addEventListener('load', () => setTimeout(() => seBort(1100), 1200));
    }
})();
