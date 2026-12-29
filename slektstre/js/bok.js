// Finpuss som hører til ?stil=bok: samme note står bare én gang i margen for avsnitt som følger hverandre,
// og svært lange slektskap vises ikke. Endrer bare det som alt er tegnet.
import { kortSlektskap } from './magasin.js';

function puss(side) {
  let forrige = null;
  for (const el of side.querySelectorAll('.modus-les :is(.wiki-tekst, .wiki-seksjon) :is(h2, h3, h4, .note)')) {
    const nr = el.matches('.note') ? el.querySelector('.note-tall')?.textContent : null;
    if (nr) el.classList.toggle('igjen', nr === forrige);
    forrige = nr;
  }
  for (const el of side.querySelectorAll('.brikke-rel')) if (!kortSlektskap(el.textContent)) el.remove();
  const linje = side.querySelector('.wiki-kilde');
  const [fra, hvem] = linje ? linje.textContent.split(' · ') : [];
  if (hvem && !kortSlektskap(hvem)) linje.textContent = fra;
  for (const th of side.querySelectorAll('.infoboks th')) if (th.textContent === 'Slektskap' && !kortSlektskap(th.nextElementSibling?.textContent)) th.parentElement.remove();
}

const side = document.getElementById('side');
if (side) {
  puss(side);
  new MutationObserver(() => puss(side)).observe(side, { childList: true, subtree: true });
}
