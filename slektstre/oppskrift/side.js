// Oppskriften på importblokker. Teksten i oppskrift.txt er den eneste utgaven: den vises, kopieres og inneholder eksempelet.
import { lesImport } from '../js/import.js';
import { fulltNavn } from '../js/person.js';

const $ = (id) => document.getElementById(id);
const lag = (navn, tekst, klasse) => Object.assign(document.createElement(navn), { textContent: tekst ?? '', className: klasse || '' });
const antall = (n, en, flere) => `${n} ${n === 1 ? en : flere}`;

let tekst = '';
const hentet = fetch('oppskrift.txt').then((r) => (r.ok ? r.text() : Promise.reject(new Error(r.status)))).then((t) => {
  tekst = t;
  $('oppskrift').textContent = t;
  $('eksempel').textContent = t.slice(t.indexOf('\n{\n') + 1, t.indexOf('\n}\n') + 2);
}).catch(() => {
  $('oppskrift').textContent = 'Fikk ikke hentet oppskriften. Last siden på nytt.';
  $('eksempel').textContent = '';
});

$('kopier').addEventListener('click', async () => {
  await hentet;
  try {
    await navigator.clipboard.writeText(tekst);
    $('kopiert').textContent = 'Kopiert';
    setTimeout(() => { $('kopiert').textContent = ''; }, 4000);
  } catch {
    // Får ikke siden kopiere, merkes teksten så den kan kopieres for hånd
    document.querySelector('.steg details').open = true;
    getSelection().selectAllChildren($('oppskrift'));
    $('kopiert').textContent = 'Teksten er merket. Kopier den.';
  }
});

/** Blokken følger med til importsiden i samme fane */
const husk = () => {
  const b = $('blokk').value.trim();
  try { if (b) sessionStorage.setItem('slekt.blokk', b); else sessionStorage.removeItem('slekt.blokk'); } catch { /* da limes den inn der */ }
};
for (const id of ['tilImport', 'tilDemo']) $(id).addEventListener('click', husk);

function sjekk() {
  const svar = $('svar');
  const b = $('blokk').value.trim();
  if (!b) return svar.replaceChildren();
  const r = lesImport(b);
  if (r.feil) return svar.replaceChildren(lag('p', r.feil, 'feil'));
  const uten = r.personer.filter((p) => !p.finn && !p.id && !p.kilder.length);
  const mangler = [...r.advarsler, ...uten.map((p) => `${fulltNavn(p.felt) || p.ref} har ingen kilde.`)];
  const deler = [antall(r.personer.length, 'person', 'personer'), antall(r.koblinger.length, 'kobling', 'koblinger'), antall(r.vedlegg.length, 'vedlegg', 'vedlegg')];
  const liste = lag('ul');
  for (const p of r.personer) {
    const aar = [p.felt.fodt, p.felt.dod].map((d) => (String(d || '').match(/\d{4}/) || [''])[0]);
    liste.append(lag('li', `${fulltNavn(p.felt) || p.finn || p.ref}${aar[0] || aar[1] ? ` (${aar.join('–')})` : ''}`));
  }
  svar.replaceChildren(lag('p', mangler.length ? `Blokken kan leses, men se på dette: ${antall(mangler.length, 'ting', 'ting')}.` : 'Blokken er i orden.', mangler.length ? 'obs' : 'ok'));
  if (mangler.length) { const m = lag('ul', '', 'mangler'); for (const x of mangler) m.append(lag('li', x)); svar.append(m); }
  svar.append(lag('p', `${deler[0]}, ${deler[1]} og ${deler[2]}:`), liste);
}
$('blokk').addEventListener('input', sjekk);
$('brukEksempel').addEventListener('click', async () => {
  await hentet;
  $('blokk').value = $('eksempel').textContent;
  sjekk();
  $('blokk').scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  $('blokk').focus({ preventScroll: true });
});
sjekk(); // nettleseren kan ha husket det som sto i feltet
