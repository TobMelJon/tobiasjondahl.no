// «Å gjøre» på Hjem: en fri liste man krysser av. Én rad i meta, meta/gjore: { liste: [{ id, tekst, notat, mot, gjort }], oppdatert }.
import { ark } from './sak.js';
const SV = window.SV, { S, ui, $, h, btn, rw, clone, write, nyId, today, fmtDato, toast, slettKnapp } = SV;
const MAKS = 5, lista = () => ((S.meta.gjore || {}).liste || []).filter((x) => x && x.id && x.tekst);
/* Lenken kommer fra dataene, så bare sider i appen slipper gjennom */
const sted = (x) => (/^#[\wæøå/-]+$/i.test(x.mot || '') ? x.mot : '');

function endre(fn) { const x = clone(S.meta.gjore || {}); x.liste = x.liste || []; fn(x.liste, x); x.oppdatert = today(); return write('meta', 'gjore', x); }
function kryss(id, paa) {
  const g = endre((l) => { const x = l.find((y) => y.id === id); if (!x) return; if (paa) x.gjort = today(); else delete x.gjort; });
  SV.render(); toast(paa ? 'Krysset av.' : 'Satt tilbake på lista.', g);
}
function rediger(id) {
  const x = lista().find((y) => y.id === id) || {}, t = h('input', { type: 'text', id: 'gj_tekst', value: x.tekst || '', autocomplete: 'off', placeholder: 'For eksempel kjøpe nytt lys til gangen' }), n = h('textarea', { id: 'gj_notat', rows: 3, value: x.notat || '' });
  const lagre = () => {
    const tekst = t.value.trim(), notat = n.value.trim(); if (!tekst) { t.focus(); return 'Skriv hva som skal gjøres.'; }
    if (id && !lista().some((y) => y.id === id)) return 'Den er slettet et annet sted.';
    /* det nyeste står øverst, så det man nettopp skrev, synes */
    const g = endre((l) => { const y = l.find((z) => z.id === id); if (y) { y.tekst = tekst; y.notat = notat; } else l.unshift({ id: nyId(), tekst, notat }); });
    SV.render(); if (g) toast(id ? 'Lagret.' : 'Lagt på lista.', g); return '';
  };
  ark(id ? 'Rediger' : 'Ny på lista', [h('label', { class: 'pk-kurs' }, h('span', { text: 'Hva skal gjøres?' }), t), h('label', { class: 'pk-kurs' }, h('span', { text: 'Notat' }), n),
    id ? slettKnapp(() => { const g = endre((l, r) => { r.liste = l.filter((y) => y.id !== id); }); $('dlg').close(); SV.render(); toast('Slettet.', g); }, 'Slett', 'mini') : null], lagre,
  id ? null : ['Lagre, og skriv en til', () => { const f = lagre(); if (!f) t.value = n.value = ''; t.focus(); return f; }]);
  if (!id) t.focus();
}
function rad(x) {
  const mot = sted(x), innhold = [h('b', { text: x.tekst }), x.gjort || x.notat ? h('span', { class: 'meta', text: x.gjort ? 'Gjort ' + fmtDato(x.gjort) : x.notat }) : null];
  return h('div', { class: 'gj-rad' + (x.gjort ? ' gjort' : '') }, h('label', { class: 'gj-hake' }, h('input', { type: 'checkbox', checked: !!x.gjort, disabled: ui.readOnly, 'aria-label': x.tekst, onchange: (e) => kryss(x.id, e.target.checked) })),
    ui.readOnly ? h('div', { class: 'gj-navn' }, innhold) : h('button', { type: 'button', class: 'gj-navn', onclick: () => rediger(x.id) }, innhold),
    mot && !x.gjort ? h('a', { class: 'btn mini', href: mot, 'aria-label': 'Åpne: ' + x.tekst }, 'Åpne') : null);
}
SV.gjore = {
  /* er det noe igjen på lista, står den øverst på Hjem */
  igjen: () => lista().filter((x) => !x.gjort).length,
  kort() {
    const alle = lista(), igjen = alle.filter((x) => !x.gjort), gjort = alle.filter((x) => x.gjort).sort((a, b) => String(b.gjort).localeCompare(String(a.gjort))); if (!alle.length && ui.readOnly) return null;
    const bytt = (felt, tekst) => btn(tekst, () => { ui[felt] = !ui[felt]; SV.render(); }, 'ghost'), vis = ui.gjoreAlt ? igjen : igjen.slice(0, MAKS);
    const fot = [igjen.length > MAKS ? bytt('gjoreAlt', ui.gjoreAlt ? 'Vis færre' : `Vis alle ${igjen.length}`) : null, gjort.length ? bytt('gjoreGjort', ui.gjoreGjort ? 'Skjul det som er gjort' : `Vis ${gjort.length} ${gjort.length === 1 ? 'gjort' : 'gjorte'}`) : null].filter(Boolean);
    return h('section', { id: 'gjore' }, h('div', { class: 'vhead' }, h('h2', { text: 'Å gjøre' }), rw(btn('Legg til', () => rediger(), 'mini'))),
      alle.length ? h('div', { class: 'sheet' }, igjen.length ? vis.map(rad) : h('p', { class: 'sheet-empty', text: 'Alt på lista er gjort.' }), ui.gjoreGjort ? gjort.map(rad) : null, fot.length ? h('div', { class: 'fot gj-fot' }, fot) : null)
        : h('p', { class: 'small dim', text: 'En liste over det du skal gjøre i huset. Alle som har tilgang, ser den samme.' }));
  }
};
SV.eksport.push((D) => { const l = (((D.meta || {}).gjore || {}).liste || []).filter((x) => x && x.tekst), ett = (t) => String(t || '').replace(/\n+/g, ' '); return l.length ? ['## Å gjøre', ...l.map((x) => `- ${ett(x.tekst)}${x.notat ? '. ' + ett(x.notat) : ''}${x.gjort ? ' (gjort ' + fmtDato(x.gjort) + ')' : ''}`)] : []; });
