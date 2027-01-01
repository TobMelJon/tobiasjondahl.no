// Vedlegg på personsiden: bilder, avisutklipp og dokumenter (bilde eller PDF) med dato, kilde,
// lenke og hvem de også gjelder. Et vedlegg kan også være bare en lenke, uten fil.
// Visning, lysbilde og redigering ligger her; lagring i api-*.js.
import { h, skalerBilde, feilmelding, melding } from './hjelp.js';
import { visDato, sorteringsverdi } from './dato.js';
import { kobleSok } from './sok.js';
import { datofelt, valg } from './rediger.js';
import { inlineNoder } from './wiki.js';
import { plassFor, visNaarNaer } from './bildeplass.js';

export const TYPER = { bilde: 'Bilde', avis: 'Avisutklipp', dokument: 'Dokument' };
const IKON = { bilde: '🖼', avis: '📰', dokument: '📄' };
const MAKS_PDF_MB = 20;

export const erPdf = (v) => /\.pdf$/i.test(v.sti || '') || /^data:application\/pdf/i.test(v.sti || '');
/** Har en fil som kan vises som bilde */
export const erBildefil = (v) => !!(v.sti && v.url) && !erPdf(v);
const navnPaVedlegg = (v) => v.tekst || TYPER[v.type] || 'Vedlegg';

/** Noe som må rettes i skjemaet: vises som melding, uten å havne i konsollen som en feil */
class Rett extends Error {}
const visFeil = (e) => (e instanceof Rett ? melding(e.message, 'feil') : feilmelding(e));

/**
 * Gjør en valgt fil klar for lagring. PDF beholdes som den er. Bilder blir JPEG; avisutklipp og
 * dokumenter får høyere oppløsning enn vanlige bilder, så teksten kan leses.
 */
export async function forberedFil(fil, type) {
  if (fil.type === 'application/pdf' || /\.pdf$/i.test(fil.name || '')) {
    if (fil.size > MAKS_PDF_MB * 1024 * 1024) throw new Rett(`${fil.name || 'PDF-en'} er for stor (over ${MAKS_PDF_MB} MB).`);
    return { fil, filtype: 'pdf' };
  }
  if (fil.type && !fil.type.startsWith('image/')) throw new Rett(`${fil.name || 'Fila'} er verken et bilde eller en PDF.`);
  const blob = type === 'bilde' ? await skalerBilde(fil) : await skalerBilde(fil, 2600, 0.88);
  return { fil: blob, filtype: 'jpg' };
}

/** Med dato først (eldst først), så resten i den rekkefølgen de ble lagt til */
export function sorter(liste) {
  const verdi = (v) => (v.dato ? sorteringsverdi(v.dato) : null);
  return [...liste].sort((a, b) => {
    const [x, y] = [verdi(a), verdi(b)];
    if (x != null && y != null && x !== y) return x - y;
    if ((x == null) !== (y == null)) return x == null ? 1 : -1;
    return String(a.opprettet || '').localeCompare(String(b.opprettet || ''));
  });
}

/** De andre personene vedlegget gjelder (eieren og «også»), sett fra personen `p` */
function andrePersoner(app, p, v) {
  return [v.personId, ...(v.ogsa || [])]
    .filter((id) => id !== p.id)
    .map((id) => app.slekt && app.slekt.byId.get(id))
    .filter((x) => x && !x.ukjent);
}

const personLenker = (personer) => personer.flatMap((x, i) => [i ? ', ' : null, h('a', { href: `#/person/${x.id}` }, x.navn)]).filter(Boolean);

const VIS_OGSA = 5;

/** «Også om: …», med «og 12 til» når lista er lang */
function ogsaOm(personer) {
  const skjult = personer.slice(VIS_OGSA);
  // Er det bare ett navn for mye, vises det i stedet for «og 1 til»
  if (skjult.length < 2) return ['Også om: ', ...personLenker(personer)];
  const flere = h('span', {}, ' og ', h('button', { type: 'button', class: 'lenkeknapp', onclick: (e) => {
    e.stopPropagation(); // ellers lukkes lysbildet
    const [forste, ...resten] = personLenker(skjult);
    flere.replaceWith(', ', forste, ...resten);
    forste.focus({ preventScroll: true });
  } }, `${skjult.length} til`));
  return ['Også om: ', ...personLenker(personer.slice(0, VIS_OGSA)), flere];
}
const utLenke = (href, tekst) => h('a', { href, target: '_blank', rel: 'noopener noreferrer' }, tekst);
// Lenken er skrevet inn av noen. Databasen slipper bare inn vanlige nettadresser, og her sjekkes det én gang til,
// så noe annet (for eksempel javascript:) aldri kan bli en lenke man trykker på.
const nettadresse = (lenke) => (typeof lenke === 'string' && /^https?:\/\//i.test(lenke.trim()) ? lenke.trim() : null);

function metaTekst(v) {
  return [v.dato ? visDato(v.dato) : null, v.kilde].filter(Boolean).join(' · ');
}

function forhandsvisning(app, p, v) {
  if (erBildefil(v)) {
    return h('button', { type: 'button', class: 'vedlegg-forhand', 'aria-label': `Vis ${navnPaVedlegg(v)}`, onclick: () => visLysbilde(app, p, v) },
      h('img', { src: v.url, alt: '', loading: 'lazy', decoding: 'async' }));
  }
  const ikon = h('span', { 'aria-hidden': 'true' }, IKON[v.type] || IKON.dokument);
  const url = v.url || nettadresse(v.lenke);
  return url
    ? h('a', { class: 'vedlegg-forhand ikon', href: url, target: '_blank', rel: 'noopener noreferrer', 'aria-label': `Åpne ${navnPaVedlegg(v)}` }, ikon)
    : h('span', { class: 'vedlegg-forhand ikon' }, ikon);
}

function vedleggTekst(app, p, v, ...ekstra) {
  const meta = metaTekst(v);
  const andre = andrePersoner(app, p, v);
  const lenker = [
    erPdf(v) && v.url ? utLenke(v.url, 'Åpne PDF') : null,
    nettadresse(v.lenke) ? utLenke(nettadresse(v.lenke), 'Åpne kilden ↗') : null
  ].filter(Boolean);
  return h('div', { class: 'vedlegg-tekst' },
    h('strong', { class: 'vedlegg-tittel' }, navnPaVedlegg(v), v.privat ? h('span', { class: 'merke privat-merke', title: 'Bare synlig for admin' }, 'Privat') : null),
    v.type !== 'bilde' || !erBildefil(v) ? h('span', { class: 'vedlegg-type' }, `${TYPER[v.type]}${erPdf(v) ? ' (PDF)' : !v.sti ? ' (lenke)' : ''}`) : null,
    meta ? h('span', { class: 'vedlegg-meta' }, meta) : null,
    andre.length ? h('span', { class: 'vedlegg-ogsa' }, ...ogsaOm(andre)) : null,
    lenker.length ? h('span', { class: 'vedlegg-lenker' }, ...lenker) : null,
    ...ekstra);
}

/** Overskriften på personsiden: «Bilder» når det bare er bilder, ellers «Bilder og dokumenter» */
export function vedleggTittel(liste) {
  return liste.every((v) => v.type === 'bilde' && erBildefil(v)) ? 'Bilder' : 'Bilder og dokumenter';
}

/** Fyller seksjonen på personsiden: bilder i rutenett, avisutklipp og dokumenter i lister */
export function visVedlegg(app, p, boks, liste) {
  const sortert = sorter(liste);
  const bilder = sortert.filter((v) => v.type === 'bilde' && erBildefil(v));
  const avis = sortert.filter((v) => !bilder.includes(v) && v.type === 'avis');
  const andre = sortert.filter((v) => !bilder.includes(v) && v.type !== 'avis');
  const gruppe = (tittel, vl) => (vl.length
    ? h('div', { class: 'vedlegg-gruppe' }, h('h3', {}, tittel),
      h('ul', { class: 'vedlegg-liste' }, vl.map((v) => h('li', { class: 'vedlegg-kort' }, forhandsvisning(app, p, v), vedleggTekst(app, p, v)))))
    : null);
  boks.replaceChildren(...[
    bilder.length ? h('div', { class: 'galleri-rutenett' }, bilder.map((v) => h('button', {
      type: 'button', class: 'galleri-bilde', onclick: () => visLysbilde(app, p, v)
    }, h('img', { src: v.url, alt: v.tekst || `Bilde av ${p.navn}`, loading: 'lazy', decoding: 'async' }),
    v.privat ? h('span', { class: 'merke privat-merke galleri-merke', title: 'Bare synlig for admin' }, 'Privat') : null))) : null,
    gruppe('Avisutklipp', avis),
    gruppe('Dokumenter', andre)
  ].filter(Boolean));
}

/** Setter av plass til bildene i teksten før vi vet mer om dem enn id-en. Kalles når siden er på skjermen. */
export function reserverTekstbilder(plasser) {
  for (const { el, b } of plasser) {
    // Bildeteksten er med for høyden, men vises ikke før vi vet at bildet kan vises
    el.replaceChildren(h('img', { src: plassFor(b.id), alt: '' }), h('figcaption', { 'aria-hidden': 'true', style: { visibility: 'hidden' } }, b.tekst ? inlineNoder(b.tekst) : 'Bilde'));
    ved(el, b);
    el.hidden = false;
  }
}

/** Ved siden av faktaboksen står bildet til venstre. Til høyre ville det havnet under boksen, langt fra teksten sin. */
function ved(el, b) {
  const boks = !b.bred && el.closest('.wiki, .profil, article')?.querySelector('.infoboks');
  const over = el.previousElementSibling || el.parentElement;
  el.classList.toggle('venstre', !!boks && over.getBoundingClientRect().bottom < boks.getBoundingClientRect().bottom);
}

/** Setter bildene inn på plassene sine i teksten: { el, b } fra wiki.js. Finnes ikke bildet, blir plassen borte. */
export function visTekstbilder(app, p, plasser, liste, finnes) {
  for (const { el, b } of plasser) {
    const v = liste.find((x) => x.id === b.id && erBildefil(x));
    if (!v) {
      el.remove();
      continue;
    }
    const navn = b.tekst ? inlineNoder(b.tekst, finnes) : v.tekst;
    el.classList.toggle('utklipp', v.type !== 'bilde');
    const img = h('img', { src: plassFor(v.id), alt: v.tekst || '' });
    el.replaceChildren(
      h('button', { type: 'button', class: 'tekst-bilde-knapp', 'aria-label': `Vis ${navnPaVedlegg(v)} større`, onclick: () => visLysbilde(app, p, v) },
        img),
      h('figcaption', {}, navn, v.kilde ? h('span', { class: 'tekst-bilde-kilde' }, nettadresse(v.lenke) ? utLenke(nettadresse(v.lenke), v.kilde) : v.kilde) : null));
    ved(el, b);
    visNaarNaer(img, v.id, v.url);
    el.hidden = false;
  }
}

export function visLysbilde(app, p, v) {
  const forFokus = document.activeElement;
  const lukk = () => {
    boks.remove();
    document.removeEventListener('keydown', tast);
    if (forFokus && forFokus.isConnected) forFokus.focus({ preventScroll: true });
  };
  const tast = (e) => { if (e.key === 'Escape') lukk(); };
  const meta = metaTekst(v);
  const andre = andrePersoner(app, p, v);
  // Trykk på bildet forstørrer det der man trykket, så teksten i et avisutklipp kan leses. Så drar man rundt.
  const img = h('img', { src: v.url, alt: v.tekst || '', onclick: (e) => {
    if (storre.hidden) return;
    e.stopPropagation();
    const r = img.getBoundingClientRect();
    forstorr((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height);
  } });
  const storre = h('button', { type: 'button', class: 'lenkeknapp', hidden: true, onclick: (e) => {
    e.stopPropagation();
    forstorr(0.5, 0);
  } }, 'Forstørr');
  function forstorr(x, y) {
    const paa = !boks.classList.contains('forstorret');
    img.style.width = paa ? `${bredde()}px` : '';
    boks.classList.toggle('forstorret', paa);
    storre.textContent = paa ? 'Vis hele bildet' : 'Forstørr';
    boks.scrollLeft = paa ? img.offsetLeft + x * img.offsetWidth - boks.clientWidth / 2 : 0;
    boks.scrollTop = paa ? img.offsetTop + y * img.offsetHeight - boks.clientHeight / 2 : 0;
  }
  const bredde = () => Math.min(img.naturalWidth, Math.max(window.innerWidth * 2.5, img.naturalWidth / 2));
  const tekst = [
    v.tekst ? h('strong', {}, v.tekst) : null,
    v.privat ? h('span', { class: 'lysbilde-meta' }, 'Privat: bare synlig for admin') : null,
    meta ? h('span', { class: 'lysbilde-meta' }, meta) : null,
    andre.length ? h('span', { class: 'lysbilde-meta' }, ...ogsaOm(andre)) : null,
    h('span', { class: 'lysbilde-lenker' },
      storre,
      v.type !== 'bilde' ? utLenke(v.url, 'Åpne i full størrelse ↗') : null,
      nettadresse(v.lenke) ? utLenke(nettadresse(v.lenke), 'Åpne kilden ↗') : null)
  ].filter(Boolean);
  const boks = h('div', { class: 'lysbilde', role: 'dialog', 'aria-label': navnPaVedlegg(v), onclick: lukk },
    h('figure', {}, img, h('figcaption', {}, ...tekst)),
    h('button', { type: 'button', class: 'lukk', 'aria-label': 'Lukk' }, '×'));
  const klar = () => { storre.hidden = bredde() < img.offsetWidth * 1.3; img.classList.toggle('kan-forstorres', !storre.hidden); };
  document.addEventListener('keydown', tast);
  document.body.appendChild(boks);
  boks.querySelector('.lukk').focus({ preventScroll: true });
  if (img.complete) klar();
  else img.addEventListener('load', klar, { once: true });
}

// ---------------- Redigering ----------------

/** Enter i et felt her skal ikke sende skjemaet rundt (personen lagres med «Lagre» nederst) */
const ingenEnter = (el) => {
  el.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
  return el;
};

/**
 * Skjema for et nytt vedlegg (`v` = null) eller for å endre et som finnes.
 * Nytt: velg fil(er), som lastes opp med en gang med feltene over, eller lagre bare lenken.
 */
function vedleggSkjema(app, p, v, { ferdig, avbryt }) {
  const ny = !v;
  const pre = `vl-${ny ? 'ny' : v.id.slice(0, 8)}`;
  const eierId = ny ? p.id : v.personId;
  const type = valg(`${pre}-type`, TYPER, ny ? 'bilde' : v.type);
  const tekst = ingenEnter(h('input', { type: 'text', id: `${pre}-tekst`, value: (v && v.tekst) || '', placeholder: 'Bildetekst eller overskrift' }));
  const dato = datofelt(`${pre}-dato`, 'Dato', (v && v.dato) || null, 'f.eks. 1960 eller 20.09.1960');
  ingenEnter(dato.input);
  const kilde = ingenEnter(h('input', { type: 'text', id: `${pre}-kilde`, value: (v && v.kilde) || '', placeholder: 'f.eks. Lokalavisa 20.09.1960, s. 4' }));
  const lenke = ingenEnter(h('input', { type: 'text', inputmode: 'url', id: `${pre}-lenke`, value: (v && v.lenke) || '', placeholder: 'https://… (der det ble funnet)', autocomplete: 'off' }));
  // «Bare for meg»: bare admin ser vedlegget. Andre ser ikke valget.
  const privat = app.erAdmin() ? h('input', { type: 'checkbox', id: `${pre}-privat`, checked: !!(v && v.privat) }) : null;

  // Gjelder også
  let ogsa = ny ? [] : [...(v.ogsa || [])];
  const valgte = h('ul', { class: 'merkelapper vedlegg-ogsa-valgt' });
  const sokFelt = ingenEnter(h('input', { type: 'text', id: `${pre}-ogsa`, placeholder: 'Søk etter navn …', autocomplete: 'off' }));
  const sokListe = h('ul', { class: 'sok-liste', id: `${pre}-ogsa-treff`, hidden: true });
  const tegnValgte = () => valgte.replaceChildren(...ogsa.map((id) => {
    const x = app.slekt.byId.get(id);
    const navn = x ? x.navn : 'Ukjent person';
    return h('li', {}, navn, h('button', {
      type: 'button', class: 'fjern-merkelapp', 'aria-label': `Fjern ${navn}`,
      onclick: () => { ogsa = ogsa.filter((y) => y !== id); tegnValgte(); }
    }, '×'));
  }));
  kobleSok(sokFelt, sokListe, {
    personer: () => app.personer.filter((x) => x.id !== eierId && !ogsa.includes(x.id) && !x.ukjent),
    relasjon: (id) => app.relasjonTilMeg(id),
    velg: (x) => { ogsa.push(x.id); tegnValgte(); }
  });
  tegnValgte();

  const status = h('p', { class: 'hint', 'aria-live': 'polite' });
  const felt = () => ({
    type: type.value, tekst: tekst.value, dato: dato.kode(), kilde: kilde.value, lenke: lenke.value.trim(), ogsa,
    ...(privat ? { privat: privat.checked } : {})
  });
  const sjekk = () => {
    const l = lenke.value.trim();
    if (dato.input.value.trim() && !dato.kode()) throw new Rett('Rett datoen først.');
    if (l && !/^https?:\/\/\S+$/i.test(l)) throw new Rett('Lenken må begynne med https:// eller http://.');
  };
  const nullstill = () => {
    for (const el of [tekst, dato.input, kilde, lenke, sokFelt]) el.value = '';
    dato.input.dispatchEvent(new Event('input'));
    ogsa = [];
    tegnValgte();
  };

  const filer = h('input', {
    type: 'file', accept: 'image/*,application/pdf,.pdf', multiple: ny, id: `${pre}-fil`, class: 'skjult'
  });
  let nyFil = null;
  const filNavn = h('span', { class: 'hint' });
  const knapper = [];
  if (ny) {
    filer.addEventListener('change', async () => {
      const valgt = [...filer.files];
      if (!valgt.length) return;
      try {
        sjekk();
        for (let i = 0; i < valgt.length; i++) {
          status.textContent = valgt.length > 1 ? `Laster opp ${i + 1} av ${valgt.length} …` : 'Laster opp …';
          await app.api.leggTilVedlegg(p.id, { ...(await forberedFil(valgt[i], type.value)), ...felt() });
        }
        nullstill();
        melding(valgt.length > 1 ? `${valgt.length} filer er lagt til.` : 'Lagt til.', 'ok');
        await ferdig();
      } catch (e) {
        visFeil(e);
      } finally {
        status.textContent = '';
        filer.value = '';
      }
    });
    knapper.push(
      h('label', { for: `${pre}-fil`, class: 'knapp' }, 'Velg filer og last opp'),
      h('button', {
        type: 'button', class: 'knapp',
        onclick: async () => {
          try {
            sjekk();
            if (!lenke.value.trim()) throw new Rett('Skriv inn en lenke, eller velg en fil.');
            status.textContent = 'Lagrer …';
            await app.api.leggTilVedlegg(p.id, felt());
            nullstill();
            melding('Lenken er lagt til.', 'ok');
            await ferdig();
          } catch (e) {
            visFeil(e);
          } finally {
            status.textContent = '';
          }
        }
      }, 'Lagre bare lenken'));
  } else {
    filer.addEventListener('change', () => {
      nyFil = filer.files[0] || null;
      filNavn.textContent = nyFil ? nyFil.name : '';
    });
    knapper.push(
      h('button', {
        type: 'button', class: 'knapp primar',
        onclick: async (e) => {
          const knapp = e.currentTarget;
          try {
            sjekk();
            knapp.disabled = true;
            status.textContent = 'Lagrer …';
            const fil = nyFil ? await forberedFil(nyFil, type.value) : {};
            await app.api.endreVedlegg(v, { ...felt(), ...fil });
            melding('Lagret.', 'ok');
            await ferdig();
          } catch (err) {
            visFeil(err);
            knapp.disabled = false;
          } finally {
            status.textContent = '';
          }
        }
      }, 'Lagre'),
      h('button', { type: 'button', class: 'knapp', onclick: () => avbryt() }, 'Avbryt'),
      h('label', { for: `${pre}-fil`, class: 'knapp liten' }, v.sti ? 'Bytt fil' : 'Legg til fil'),
      filNavn);
  }

  return h('div', { class: `vedlegg-skjema${ny ? ' nytt' : ''}` },
    h('div', { class: 'vedlegg-felt' },
      h('div', { class: 'felt' }, h('label', { for: `${pre}-type` }, 'Type'), type),
      h('div', { class: 'felt' }, h('label', { for: `${pre}-tekst` }, 'Tekst'), tekst),
      dato.felt,
      h('div', { class: 'felt' }, h('label', { for: `${pre}-kilde` }, 'Kilde'), kilde),
      h('div', { class: 'felt bred' }, h('label', { for: `${pre}-lenke` }, 'Lenke'), lenke),
      h('div', { class: 'felt bred' }, h('label', { for: `${pre}-ogsa` }, 'Gjelder også'), valgte,
        h('div', { class: 'vedlegg-sok' }, sokFelt, sokListe)),
      privat ? h('div', { class: 'felt bred avkryssing' }, privat, h('label', { for: `${pre}-privat` }, 'Bare for meg (privat)'),
        h('span', { class: 'hint' }, 'Bare admin ser det.')) : null),
    h('div', { class: 'handlinger vedlegg-handlinger' }, ...knapper, filer),
    ny ? h('p', { class: 'hint' }, 'Bilder og PDF. Fyll ut feltene først; de gjelder alle filene du velger. Uten fil kan du lagre bare lenken (for eksempel til en avisside på nb.no).') : null,
    status);
}

/** «Bilder og dokumenter» i redigeringen. Alt lagres med en gang, uavhengig av «Lagre» for personen. */
export function lagVedleggRedigering(app, p, { medTittel = true } = {}) {
  const liste = h('ul', { class: 'vedlegg-liste rediger' });

  async function last() {
    const alle = sorter(await app.api.hentVedlegg(p.id));
    liste.replaceChildren(...alle.map((v) => rad(v)));
    if (!alle.length) liste.replaceChildren(h('li', { class: 'dempet' }, 'Ingen bilder eller dokumenter ennå.'));
  }

  function rad(v) {
    const eier = app.slekt.byId.get(v.personId);
    // Endre og slette kan ikke angres: det kan bare admin, den som la vedlegget inn, og den som råder over siden
    const kan = !!eier && app.kanStyreVedlegg(v, eier);
    const merknad = [eier && eier.id !== p.id ? `Ligger hos ${eier.navn}.` : '', kan ? '' : 'Lagt inn av en annen, og kan bare endres av admin.'].filter(Boolean).join(' ');
    const li = h('li', { class: 'vedlegg-kort' },
      forhandsvisning(app, p, v),
      vedleggTekst(app, p, v, merknad ? h('span', { class: 'hint' }, merknad) : null),
      kan ? h('span', { class: 'vedlegg-knapper' },
        h('button', {
          type: 'button', class: 'knapp liten',
          onclick: () => li.replaceWith(h('li', { class: 'vedlegg-kort apen' }, vedleggSkjema(app, p, v, { ferdig: last, avbryt: () => last().catch(feilmelding) })))
        }, 'Endre'),
        h('button', {
          type: 'button', class: 'slett-vedlegg', 'aria-label': `Slett ${navnPaVedlegg(v)}`,
          onclick: async () => {
            if (!confirm(`Slette «${navnPaVedlegg(v)}»? Det forsvinner fra ${[eier, ...andrePersoner(app, eier, v)].length > 1 ? 'alle personene det gjelder' : 'personsiden'}.`)) return;
            try {
              await app.api.slettVedlegg(v);
              await last();
            } catch (e) {
              feilmelding(e);
            }
          }
        }, '×')) : null);
    return li;
  }

  last().catch(feilmelding);
  return h('section', { class: 'galleri rediger-galleri vedlegg-redigering' },
    medTittel ? h('h2', {}, 'Bilder og dokumenter') : null,
    liste,
    h('h3', { class: 'vedlegg-ny-tittel' }, 'Legg til bilde, avisutklipp eller dokument'),
    vedleggSkjema(app, p, null, { ferdig: last, avbryt: () => {} }));
}
