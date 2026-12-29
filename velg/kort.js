// Kort utgave av velgesiden: fem valg først, resten foldet sammen. velg.js lager sidene og husker valgene, denne flytter bare på dem.
import { VALG } from './valg.js';
import { INGEN } from './velg.js';

const FORST = ['forside', 'topp', 'slektstil', 'husapp', 'kart'];
const $ = (id) => document.getElementById(id), rot = $('valg');
const svar = (g) => { // det som står til høyre på en foldet linje
  const valgt = [...$('g-' + g.id).querySelectorAll('input:checked')].map((i) => (i.value === 'ingen' ? INGEN(g) : g.valg.find((v) => v[0] === i.value)[1]));
  return valgt.length ? valgt.join(', ') : `${g.valg.length} forslag`;
};
const merk = () => { for (const s of rot.querySelectorAll('summary')) { const g = VALG.find((x) => x.id === s.dataset.id); s.lastChild.textContent = svar(g); s.classList.toggle('valgt', !!$('g-' + g.id).querySelector(':checked')); } };
function fold() {
  const rest = document.createElement('section'), h = document.createElement('h2'); let del = '';
  rest.id = 'resten'; h.textContent = 'Resten'; rest.append(h);
  for (const g of VALG.filter((x) => !FORST.includes(x.id))) {
    if (g.del !== del) { const d = document.createElement('h3'); d.className = 'del'; d.textContent = del = g.del; rest.append(d); }
    const boks = document.createElement('details'), s = document.createElement('summary'), navn = document.createElement('span');
    s.dataset.id = g.id; navn.textContent = g.navn; s.append(navn, ' ', document.createElement('span')); boks.append(s, $('g-' + g.id)); rest.append(boks);
  }
  rot.append(rest); merk();
}
const hopp = () => { const m = location.hash && $(decodeURIComponent(location.hash.slice(1))); if (m) { const d = m.closest('details'); if (d) d.open = true; m.scrollIntoView(); } };
// «3 av 15 valgt» får det til å se ut som alt må svares på, så her står bare antallet
const antall = $('antall'), kort = () => { const t = antall.textContent.replace(/ av \d+/, ''); if (t !== antall.textContent) antall.textContent = t; };
new MutationObserver(kort).observe(antall, { childList: true }); kort();
rot.addEventListener('change', merk);
$('tom').addEventListener('click', () => { if (!$('resten')) fold(); });
fold(); hopp();
for (const i of rot.querySelectorAll('article input:checked')) { const rad = i.closest('.rad'); rad.scrollLeft = i.closest('article').offsetLeft - parseFloat(getComputedStyle(rad).paddingLeft); } // på telefon står det valgte framme
addEventListener('hashchange', hopp);
