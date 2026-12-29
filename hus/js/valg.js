/* Utseende og arbeidsmåte som kan velges: tegnemåte i kartet, farger i appen og måten punkter legges inn på.
   Hvert valg har sin egen lenke (?kart=…&farge=…&punkt=…) og huskes på enheten. Se hus/VALG.md. */
(() => {
'use strict';
const VALG = {
  kart: { navn: 'Tegnemåte i kartet', l: [['arkitekt', 'Arkitekt', 'Mørke vegger, rolige gulv og dørslag.'], ['illustrert', 'Illustrert', 'Tregulv, fliser og skygge langs veggene.'], ['flat', 'Fargekart', 'Fargen viser hva rommet brukes til.'], ['blaakopi', 'Blåkopi', 'Hvite streker på blått, som gamle byggetegninger.'], ['akvarell', 'Akvarell', 'Myke farger og ujevn strek, som malt for hånd.'], ['natt', 'Natt', 'Mørkt kart. Rom med lys på gløder.']] },
  farge: { navn: 'Farger i appen', l: [['leire', 'Leire', 'Varm, med teglrødt.'], ['blaa', 'Blå', 'Kjølig og nøytral.'], ['skog', 'Skog', 'Grønn og dempet.']] },
  punkt: { navn: 'Å legge inn punkter', l: [['kart', 'Rett i kartet', 'Trykk på stedet uten å forlate kartet.'], ['rom', 'Rom for rom', 'Rommet fyller skjermen. Best når du går rundt i huset.'], ['liste', 'Rask liste', 'Tell opp det som finnes nå, og sett det på plass senere.']] },
  tegne: { navn: 'Tegne planen selv', l: [['av', 'Av', 'Planen er til å se på. Punkter og nettutstyr kan fortsatt flyttes.'], ['paa', 'På', 'Rom, dører, vinduer, mål og høyder kan tegnes og endres i planen.']] }
};
const rot = document.documentElement, q = new URLSearchParams(location.search), naa = {}; let fraLenke = false;
/* Det første i hver liste er det appen starter med. Nøkkelen heter hus.valg2 siden 29.12.2026, så alle enheter fikk de nye standardene én gang. */
const finnes = (k, v) => VALG[k].l.some(x => x[0] === v), husk = (k, v) => { try { localStorage.setItem('hus.valg2.' + k, v); } catch { /* da gjelder valget til siden lukkes */ } };
for (const k of Object.keys(VALG)) {
  let v = q.get(k); if (finnes(k, v)) { husk(k, v); q.delete(k); fraLenke = true; } else { try { v = localStorage.getItem('hus.valg2.' + k); } catch { v = ''; } if (!finnes(k, v)) v = VALG[k].l[0][0]; }
  naa[k] = v; rot.dataset[k] = v;
}
/* valget er husket, så det tas ut av adressen. Ellers ville lenken vunnet over et nytt valg neste gang siden lastes. */
if (fraLenke) { const s = [...q].map(([k, v]) => (v ? `${encodeURIComponent(k)}=${encodeURIComponent(v)}` : encodeURIComponent(k))).join('&'); history.replaceState(null, '', location.pathname + (s ? '?' + s : '') + location.hash); }

const SV = window.SV, { h, s } = SV;
function velg(k, v) { naa[k] = v; rot.dataset[k] = v; husk(k, v); SV.render(); }
/* Et lite rom tegnet med de samme klassene som kartet, så prøven viser det du får */
const prove = v => s('svg', { viewBox: '0 0 120 76', class: 'prove planark-prove', 'data-kart': v, 'aria-hidden': 'true' }, s('rect', { width: 120, height: 76, fill: 'var(--k-papir)' }),
  s('path', { d: 'M12 12H108V64H12Z', class: 'p-mur', 'stroke-width': 9 }), s('rect', { x: 12, y: 12, width: 58, height: 52, class: 'p-rom g-bord b-opphold' }), s('rect', { x: 70, y: 12, width: 38, height: 24, class: 'p-rom g-flis b-vat' }), s('rect', { x: 70, y: 36, width: 38, height: 28, class: 'p-rom g-rolig b-gang' }),
  s('path', { d: 'M70 12V64M70 36H108', class: 'p-innervegg', 'stroke-width': 4 }), s('rect', { x: 67, y: 42, width: 6, height: 15, class: 'p-hull' }), s('path', { d: 'M67 57A15 15 0 0 1 52 42', class: 'p-slag' }), s('path', { d: 'M67 42H52', class: 'p-blad' }), s('path', { d: 'M24 66H48', class: 'p-glass' }));
const farger = v => h('span', { class: 'prove prove-farge', 'data-farge': v, 'aria-hidden': 'true' }, h('i'), h('i'), h('i'));
function gruppe(k) {
  return h('fieldset', { class: 'valg valg-' + k }, h('legend', { text: VALG[k].navn }), h('div', { class: 'valg-l' }, VALG[k].l.map(([v, navn, tekst]) => h('button', { type: 'button', class: 'valg-kort', id: `valg_${k}_${v}`, 'aria-pressed': String(naa[k] === v), onclick: e => { velg(k, v); for (const b of e.currentTarget.parentNode.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); } },
    k === 'kart' ? prove(v) : k === 'farge' ? farger(v) : null, h('b', { text: navn }), h('span', { class: 'meta', text: tekst })))));
}
/* Arket som åpnes fra kartet. Kartet bak endrer seg med en gang. */
function vis(...k) {
  const d = SV.$('dlg'); d.replaceChildren(h('div', { class: 'form' }, h('header', { class: 'form-head' }, h('div', { class: 'grow' }, h('h2', { text: 'Utseende' })), SV.btn('Ferdig', () => d.close(), 'primary mini')), h('div', { class: 'form-body valg-ark' }, k.map(gruppe)))); d.showModal();
}
/* Tegneverktøyene er skjult til «Tegne planen selv» er på. Ingenting er slettet, og dataene er de samme. */
SV.tegner = () => naa.tegne === 'paa';
SV.tilTegnevalget = () => SV.go('innstillinger', () => setTimeout(() => { const el = document.getElementById('valg_tegne_paa'); if (el) { el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); } }, 60));
/* Tom side når huset ikke har rom. Med verktøyene av sier den hvor de slås på, ellers er knappen der. */
SV.tomtForRom = tekst => h('div', { class: 'empty' }, h('h2', { text: 'Ingen rom ennå' }), h('p', { text: tekst }), SV.ui.readOnly ? null : SV.tegner() ? SV.btn('Legg inn rom', () => SV.nyttRom(), 'primary') : [h('p', { class: 'small', text: 'Vil du legge inn rom selv, slår du på «Tegne planen selv» i Innstillinger.' }), SV.btn('Til Innstillinger', SV.tilTegnevalget)]);
SV.valg = { les: k => naa[k], velg, vis, VALG, del: () => h('section', null, h('h2', { text: 'Utseende og arbeidsmåte' }), h('p', { class: 'lede small', text: 'Gjelder bare på denne enheten.' }), h('div', { class: 'valg-ark' }, Object.keys(VALG).map(gruppe))) };
})();
