// Notene på personsidene og i fortellingene: tallet i teksten, og lista nederst med vei tilbake.
import { h } from './hjelp.js';
import { inlineNoder } from './wiki.js';
import { ordMedForklaring } from './ordliste.js';

export const noteTall = (nr, noder) => ordMedForklaring(String(nr), noder, 'note-tall', { 'aria-label': `Note ${nr}` });

export function noteListe(noter, kropp, finnes) {
  // Fra noten i lista og tilbake til stedet i teksten
  const tilTeksten = (nr) => h('button', { type: 'button', class: 'note-opp', 'aria-label': `Til note ${nr} i teksten`, title: 'Til stedet i teksten', onclick: () => {
    const tall = [...kropp.querySelectorAll('.note-tall')].find((x) => x.textContent === String(nr));
    if (!tall) return;
    tall.scrollIntoView({ block: 'center' });
    tall.focus({ preventScroll: true });
    const note = tall.closest('.note');
    note.classList.add('funnet');
    setTimeout(() => note.classList.remove('funnet'), 2000);
  } }, '↑');
  return h('ol', { class: 'note-liste' }, noter.map((n, i) => h('li', {}, inlineNoder(n.md, finnes), tilTeksten(i + 1))));
}
