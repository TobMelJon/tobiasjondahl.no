// Viser forslagene fra valg.js. Valgene ligger bare i denne nettleseren.
import { VALG } from './valg.js';

const NOKKEL = 'velg2', $ = (id) => document.getElementById(id);
let st = { valgt: {}, notat: '' };
try { st = { ...st, ...JSON.parse(localStorage.getItem(NOKKEL) || '{}') }; } catch { /* begynner tomt */ }
const el = (navn, felt = {}, ...barn) => { const e = document.createElement(navn); for (const [k, v] of Object.entries(felt)) if (k in e) e[k] = v; else e.setAttribute(k, v); e.append(...barn); return e; };
export const INGEN = (g) => (g.flere ? 'Ingen av dem' : 'Noe annet');
const valgte = (g) => (st.valgt[g.id] || []).filter((v) => v === 'ingen' || g.valg.some((x) => x[0] === v));

function kort(g, [id, navn, tekst, lenke, bilde]) {
  const boks = el('input', { type: g.flere ? 'checkbox' : 'radio', name: g.id, value: id, checked: valgte(g).includes(id) });
  return el('article', {},
    el('a', { href: lenke, target: '_blank', rel: 'noopener' }, el('img', { src: bilde, width: 960, height: 600, loading: 'lazy', alt: '' }), el('h3', { textContent: navn }), el('span', { className: 'skjult', textContent: ' (åpnes i ny fane)' })),
    el('p', { textContent: tekst }), el('label', { className: 'velg' }, boks, el('span', { textContent: 'Velg' }), el('span', { className: 'skjult', textContent: ' ' + navn })));
}
function gruppe(g) {
  const ingen = el('label', { className: 'velg ingen' }, el('input', { type: g.flere ? 'checkbox' : 'radio', name: g.id, value: 'ingen', checked: valgte(g).includes('ingen') }), el('span', { textContent: g.flere ? INGEN(g) : 'Noe annet, jeg skriver det nederst' }));
  return el('fieldset', { id: 'g-' + g.id }, el('legend', {}, el('span', { className: 'del', textContent: g.del }), el('span', { className: 'hva', textContent: g.navn })), g.hint || g.flere ? el('p', { className: 'hint', textContent: g.hint || 'Du kan velge flere.' }) : '', el('p', { className: 'sveip', textContent: `${g.valg.length} forslag, sveip` }), el('div', { className: 'rad' }, ...g.valg.map((v) => kort(g, v))), ingen);
}
function somTekst() {
  const linjer = VALG.filter((g) => valgte(g).length).map((g) => `${g.navn}: ${valgte(g).map((v) => (v === 'ingen' ? INGEN(g) : g.valg.find((x) => x[0] === v)[1])).join(', ')}`);
  return [linjer.length ? 'Valgene mine:' : '', ...linjer, st.notat.trim() ? '\n' + st.notat.trim() : ''].filter(Boolean).join('\n');
}
function oppdater() {
  const n = VALG.filter((g) => valgte(g).length).length, t = somTekst();
  $('antall').textContent = `${n} av ${VALG.length} valgt`; $('tekst').value = t; $('kopier').disabled = !t; $('tom').hidden = !t;
  try { localStorage.setItem(NOKKEL, JSON.stringify(st)); } catch { /* huskes ikke */ }
}
function tegn() { $('valg').replaceChildren(...VALG.map(gruppe)); $('notat').value = st.notat; oppdater(); }

$('valg').addEventListener('change', (e) => {
  const i = e.target, felt = i.closest('fieldset'), alle = [...felt.querySelectorAll('input')];
  if (i.type === 'checkbox' && i.checked) for (const x of alle) if ((i.value === 'ingen') !== (x.value === 'ingen')) x.checked = false;
  st.valgt[i.name] = alle.filter((x) => x.checked).map((x) => x.value); oppdater();
});
$('notat').addEventListener('input', (e) => { st.notat = e.target.value; oppdater(); });
$('tom').addEventListener('click', () => { if (confirm('Vil du fjerne alle valgene?')) { st = { valgt: {}, notat: '' }; tegn(); scrollTo(0, 0); } });
$('kopier').addEventListener('click', async () => {
  const k = $('kopier'); let ok = true;
  try { await navigator.clipboard.writeText($('tekst').value); } catch { $('tekst').focus(); $('tekst').select(); ok = document.execCommand('copy'); }
  $('antall').textContent = ok ? 'Kopiert. Lim det inn i chatten.' : 'Fikk ikke kopiert. Marker teksten nederst.'; $('tom').hidden = true; k.blur(); setTimeout(oppdater, 5000);
});
for (const d of new Set(VALG.map((g) => g.del))) $('deler').append(el('a', { href: '#g-' + VALG.find((g) => g.del === d).id, textContent: d, 'data-navn': d }));
tegn();
if (location.hash) document.querySelector(CSS.escape ? '#' + CSS.escape(location.hash.slice(1)) : location.hash)?.scrollIntoView();
