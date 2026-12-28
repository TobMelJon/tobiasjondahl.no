// Fargeklangene. Tråder, papir og blekk er tall fra 0 til 255, og leses av tegner.js før noe tegnes. Valget står i adressen (?klang=glod).
const KLANGER = {
    perlemor: { navn: 'Perlemor', om: 'Slik den er nå' },
    nordlys: { navn: 'Nordlys', papir: [236, 239, 227], blekk: [13, 22, 26], skygge: [84, 110, 118], perle: [[120, 226, 214], [120, 236, 170], [206, 244, 140], [140, 232, 178], [96, 206, 222], [128, 164, 250], [184, 146, 246]] },
    glod: { navn: 'Glød', papir: [246, 230, 208], blekk: [34, 12, 8], skygge: [140, 84, 66], perle: [[255, 226, 150], [255, 206, 96], [255, 172, 64], [255, 134, 58], [250, 98, 66], [240, 92, 98], [255, 158, 110]] },
    natt: { navn: 'Natt', mork: true, papir: [21, 18, 14], blekk: [247, 239, 216], skygge: [58, 44, 58], perle: [[150, 205, 250], [150, 232, 220], [255, 226, 176], [255, 186, 120], [255, 146, 140], [240, 136, 190], [190, 152, 246]] },
};
const VALGT = KLANGER[new URLSearchParams(location.search).get('klang')] || KLANGER.perlemor;
if (VALGT.papir) {
    window.KLANG = Object.fromEntries(Object.entries(VALGT).filter(([k]) => k !== 'navn'));
    const rgb = f => `rgb(${f})`, stil = document.createElement('style');
    // Menyen snus mot det som ligger under: fargen er forskjellen mellom papiret og blekket
    const snu = VALGT.papir.map((x, i) => Math.min(255, Math.abs(x - VALGT.blekk[i]) + (VALGT.mork ? 14 : 0)));
    stil.textContent = `:root{color-scheme:${VALGT.mork ? 'dark' : 'light'};--papir:${rgb(VALGT.papir)};--blekk:${rgb(VALGT.blekk)}}.levende #meny{color:${rgb(snu)}}.levende #merke{background:${rgb(snu)}}`;
    document.head.append(stil);
    document.querySelector('meta[name=theme-color]').content = rgb(VALGT.papir);
}
addEventListener('DOMContentLoaded', () => {
    const boks = document.getElementById('velger');
    boks.append(...Object.entries(KLANGER).map(([id, k]) => {
        const a = document.createElement('a'), p = k.papir || [247, 239, 216], perle = k.perle || [[255, 212, 87], [255, 168, 102], [255, 138, 163], [209, 163, 242], [143, 209, 247]];
        a.href = '?klang=' + id; a.textContent = k.navn; if (k === VALGT) a.setAttribute('aria-current', 'true');
        const i = document.createElement('i'); i.style.background = `linear-gradient(90deg, ${perle.map(f => `rgb(${f})`)})`; i.style.borderColor = `rgb(${p})`; a.prepend(i);
        a.addEventListener('click', e => { e.preventDefault(); try { sessionStorage.rull = scrollY; } catch { /* privat modus */ } location.replace(a.href); }); // samme sted på siden i neste farge
        return a;
    }));
    try { const y = sessionStorage.rull; delete sessionStorage.rull; if (y) addEventListener('load', () => scrollTo({ top: +y, behavior: 'instant' })); } catch { /* privat modus */ }
});
