// Teksten på personsidene, lagret som enkel markdown i feltet «historie»:
//
//   Tekst før første overskrift er innledningen øverst på siden.
//   ## Overskrift              ny seksjon (med i innholdslista)
//   ### Underoverskrift
//   Avsnitt skilles med en tom linje. Et linjeskift inne i et avsnitt blir stående.
//   - punkt                    punktliste
//   1. punkt                   nummerert liste
//   > sitat
//   **fet**  _kursiv_  [tekst](#/person/<id>)  [tekst](https://…)
//   \* \_ \[ …                 tegnet slik det står
//   ^[kilden]                  en note: et lite tall i teksten, og kilden under «Noter». Lenker virker inne i den.
//   {{bilde: <vedlegg-id> | bred | bildetekst}}
//                              et av bildene personen har, på egen linje. «bred» fyller hele bredden,
//                              ellers står det til høyre. Uten bildetekst brukes teksten på vedlegget.
//
//   {{egen innledning}}        (første linje) innledningen er skrevet for hånd og erstatter den
//                              som lages automatisk av faktaboksen og familien
//
// Vanlig tekst uten noe av dette (slik historiene ble skrevet før) vises som avsnitt.
// Alt bygges som DOM-noder, aldri som HTML-tekst, så ingenting i teksten kan kjøre som kode.
import { h } from './hjelp.js';

// ---------------- Lese teksten ----------------

export const EGEN_INNLEDNING = '{{egen innledning}}';
const erMerke = (linje) => linje.trim().toLowerCase() === EGEN_INNLEDNING;

/** Er innledningen skrevet for hånd? Gir også teksten uten merket. */
export function skillInnledning(md) {
  const linjer = String(md || '').replace(/\r\n?/g, '\n').split('\n');
  const egen = linjer.some(erMerke);
  return { egen, tekst: linjer.filter((l) => !erMerke(l)).join('\n').replace(/^\n+/, '') };
}

/** Gjør klar for lagring: med merket når innledningen er skrevet for hånd */
export function medInnledning(md, egen) {
  const tekst = skillInnledning(md).tekst.trim();
  return egen ? `${EGEN_INNLEDNING}${tekst ? `\n\n${tekst}` : ''}` : tekst;
}

const BILDE = /^\s*\{\{\s*bilde\s*:\s*([\w-]+)\s*((?:\|[^{}]*)?)\}\}\s*$/i;

/** Linja som lagres for et bilde i teksten */
export const bildeMd = ({ id, bred, tekst }) => `{{${[`bilde: ${id}`, bred ? 'bred' : '', String(tekst || '').replace(/[{}]/g, '').replace(/\s+/g, ' ').trim()].filter(Boolean).join(' | ')}}}`;

/** Deler teksten i blokker: { type: 'h2'|'h3'|'p'|'ul'|'ol'|'sitat', tekst | punkter } eller { type: 'bilde', id, bred, tekst } */
export function tolkBlokker(md) {
  const linjer = String(md || '').replace(/\r\n?/g, '\n').split('\n').filter((l) => !erMerke(l));
  const blokker = [];
  let avsnitt = null;
  let liste = null;
  let sitat = null;
  const avslutt = () => {
    if (avsnitt) blokker.push({ type: 'p', tekst: avsnitt.join('\n') });
    // «17. mai …» eller «1. januar …» først i et avsnitt er tekst, ikke en nummerert liste med ett punkt
    if (liste && liste.type === 'ol' && liste.punkter.length === 1) blokker.push({ type: 'p', tekst: liste.rader[0] });
    else if (liste) blokker.push(liste);
    if (sitat) blokker.push({ type: 'sitat', tekst: sitat.join('\n') });
    avsnitt = liste = sitat = null;
  };
  for (const linje of linjer) {
    let m;
    if (!linje.trim()) {
      avslutt();
      continue;
    }
    if ((m = linje.match(/^(#{1,6})\s+(.*?)\s*#*\s*$/)) || (m = linje.match(/^(={2,4})\s*(.+?)\s*=*\s*$/))) {
      avslutt();
      const niva = m[1][0] === '=' ? m[1].length : Math.max(2, m[1].length);
      if (m[2]) blokker.push({ type: niva <= 2 ? 'h2' : 'h3', tekst: m[2] });
      continue;
    }
    if ((m = linje.match(BILDE))) {
      avslutt();
      const valg = m[2].split('|').slice(1).map((x) => x.trim());
      const bred = /^bred$/i.test(valg[0] || '');
      if (bred || /^smal$/i.test(valg[0] || '')) valg.shift();
      blokker.push({ type: 'bilde', id: m[1], bred, tekst: valg.join(' | ') });
      continue;
    }
    const punkt = linje.match(/^\s*[-•]\s+(.*)$/);
    const nummer = !punkt && linje.match(/^\s*\d+[.)]\s+(.*)$/);
    if (punkt || nummer) {
      const type = punkt ? 'ul' : 'ol';
      if (!liste || liste.type !== type) {
        avslutt();
        liste = { type, punkter: [], rader: [] };
      }
      liste.punkter.push((punkt || nummer)[1]);
      liste.rader.push(linje.trim());
      continue;
    }
    if ((m = linje.match(/^>\s?(.*)$/))) {
      if (!sitat) {
        avslutt();
        sitat = [];
      }
      sitat.push(m[1]);
      continue;
    }
    if (liste || sitat) avslutt();
    (avsnitt = avsnitt || []).push(linje);
  }
  avslutt();
  return blokker;
}

const erTom = (c) => c === undefined || /\s/.test(c);

/** Finner der et fet/kursiv-merke lukkes (ikke rett etter et mellomrom, ikke escapet) */
function finnSlutt(s, fra, merke) {
  for (let i = fra; i < s.length; i++) {
    if (s[i] === '\\') {
      i++;
      continue;
    }
    if (merke === '*' && s.startsWith('**', i)) {
      // Fet inne i kursiv: hopp over hele den fete delen
      const slutt = finnSlutt(s, i + 2, '**');
      if (slutt < 0) return -1;
      i = slutt + 1;
      continue;
    }
    if (s.startsWith(merke, i) && !erTom(s[i - 1]) && i > fra) {
      if (merke === '*' && s[i + 1] === '*') continue;
      return i;
    }
  }
  return -1;
}

const LENKE_URL = /^(#\/person\/[\w-]+|https?:\/\/[^\s<>"]+)$/i;

/** Er dette en adresse vi viser som lenke? Bare personsider og vanlige nettsider. */
export const tillattLenke = (href) => LENKE_URL.test(String(href || '').trim());

function finnLenke(s, i) {
  // [tekst](adresse), der teksten kan ha escapede tegn og adressen ikke har mellomrom
  let j = i + 1;
  let dybde = 0;
  for (; j < s.length; j++) {
    if (s[j] === '\\') { j++; continue; }
    if (s[j] === '[') dybde++;
    else if (s[j] === ']') {
      if (!dybde) break;
      dybde--;
    }
  }
  if (j >= s.length || s[j + 1] !== '(') return null;
  const slutt = s.indexOf(')', j + 2);
  if (slutt < 0) return null;
  const href = s.slice(j + 2, slutt).trim();
  if (!tillattLenke(href)) return null;
  return { tekst: s.slice(i + 1, j), href, slutt: slutt + 1 };
}

/** ^[…] fra posisjon i: teksten i noten, som selv kan ha lenker med klammer */
function finnNote(s, i) {
  let dybde = 0;
  for (let j = i + 2; j < s.length; j++) {
    if (s[j] === '\\') j++;
    else if (s[j] === '[') dybde++;
    else if (s[j] === ']' && !dybde--) return s.slice(i + 2, j).trim() ? { md: s.slice(i + 2, j).trim(), slutt: j + 1 } : null;
  }
  return null;
}

/** Gjør teksten i ett avsnitt om til biter: tekst, fet, kursiv, lenke, note og linjeskift */
export function tolkInline(s) {
  const ut = [];
  let buf = '';
  const tom = () => {
    if (buf) ut.push({ t: 'tekst', v: buf });
    buf = '';
  };
  for (let i = 0; i < s.length;) {
    const c = s[i];
    if (c === '\\' && i + 1 < s.length && /[^\w\s]/.test(s[i + 1])) {
      buf += s[i + 1];
      i += 2;
      continue;
    }
    if (c === '\n') {
      tom();
      ut.push({ t: 'br' });
      i++;
      continue;
    }
    if (s.startsWith('**', i) && !erTom(s[i + 2])) {
      const slutt = finnSlutt(s, i + 2, '**');
      if (slutt > 0) {
        tom();
        ut.push({ t: 'fet', barn: tolkInline(s.slice(i + 2, slutt)) });
        i = slutt + 2;
        continue;
      }
    }
    if ((c === '_' || c === '*') && !erTom(s[i + 1]) && s[i + 1] !== c) {
      const slutt = finnSlutt(s, i + 1, c);
      if (slutt > 0) {
        tom();
        ut.push({ t: 'kursiv', barn: tolkInline(s.slice(i + 1, slutt)) });
        i = slutt + 1;
        continue;
      }
    }
    if (c === '^' && s[i + 1] === '[') {
      const n = finnNote(s, i);
      if (n) {
        tom();
        ut.push({ t: 'note', md: n.md, barn: tolkInline(n.md) });
        i = n.slutt;
        continue;
      }
    }
    if (c === '[') {
      const l = finnLenke(s, i);
      if (l) {
        tom();
        ut.push({ t: 'lenke', href: l.href, barn: tolkInline(l.tekst) });
        i = l.slutt;
        continue;
      }
    }
    // Nettadresser som står alene, blir lenker
    if ((c === 'h' || c === 'H') && /^https?:\/\//i.test(s.slice(i, i + 8)) && (i === 0 || /[\s(]/.test(s[i - 1]))) {
      const m = s.slice(i).match(/^https?:\/\/[^\s<>"]+/i);
      const adresse = m[0].replace(/[.,;:!?)]+$/, '');
      tom();
      ut.push({ t: 'lenke', href: adresse, barn: [{ t: 'tekst', v: adresse.replace(/^https?:\/\/(www\.)?/i, '') }] });
      i += adresse.length;
      continue;
    }
    buf += c;
    i++;
  }
  tom();
  return ut;
}

/** Ren tekst uten merker, noter og bilder, f.eks. til utdrag i kort info */
export function renTekst(md) {
  const flat = (biter) => biter.map((b) => (b.t === 'tekst' ? b.v : b.t === 'br' ? ' ' : b.t === 'note' ? '' : flat(b.barn))).join('');
  return tolkBlokker(md).filter((b) => b.type !== 'bilde').map((b) => {
    if (b.type === 'ul' || b.type === 'ol') return b.punkter.map((p) => flat(tolkInline(p))).join(', ');
    return flat(tolkInline(b.tekst));
  });
}

// ---------------- Vise teksten ----------------

/**
 * Det som samles opp mens en side vises: notene i rekkefølge ([{ md, barn }]) og plassene til bildene ([{ el, b }]).
 * `noteNode(nr, noder)` lager tallet i teksten. Med `rediger` blir noter og bilder faste brikker som kan lagres igjen.
 */
export const nySamling = (valg = {}) => ({ noter: [], bilder: [], rediger: false, noteNode: null, ...valg });

function noteTall(b, samling, bygg) {
  if (samling.rediger) return noteBrikke(b.md);
  // Samme kilde igjen får samme tall
  let nr = samling.noter.findIndex((n) => n.md === b.md) + 1;
  if (!nr) nr = samling.noter.push(b);
  return h('sup', { class: 'note' }, samling.noteNode ? samling.noteNode(nr, bygg(b.barn)) : String(nr));
}

/** En note mens teksten redigeres. Tallet settes av stilarket. */
export const noteBrikke = (md) => h('sup', { class: 'note', contenteditable: 'false', dataset: { note: md }, title: renTekst(md).join(' '), role: 'button', 'aria-label': `Note: ${renTekst(md).join(' ')}` });

/** Et bilde mens teksten redigeres. Selve bildet settes inn når vedleggene er hentet. */
export const bildeBrikke = (b) => h('figure', { class: `tekst-bilde${b.bred ? ' bred' : ''}`, contenteditable: 'false', dataset: { bilde: bildeMd(b) } }, h('figcaption', {}, renTekst(b.tekst).join(' ') || 'Bilde'));

/** Noten eller bildet i en brikke, slik det skal leses */
export const lesBrikke = (el) => tolkBlokker(el.dataset.bilde)[0];

/**
 * Lager DOM-noder for tekst i ett avsnitt. Personlenker til noen som ikke finnes (lenger),
 * blir røde, slik som i et oppslagsverk.
 */
export function inlineNoder(tekst, finnes = () => true, samling = nySamling()) {
  const bygg = (biter) => biter.map((b) => {
    if (b.t === 'tekst') return document.createTextNode(b.v);
    if (b.t === 'br') return h('br');
    if (b.t === 'note') return noteTall(b, samling, bygg);
    if (b.t === 'fet') return h('strong', {}, bygg(b.barn));
    if (b.t === 'kursiv') return h('em', {}, bygg(b.barn));
    const intern = b.href.startsWith('#');
    if (intern) {
      const id = b.href.slice('#/person/'.length);
      if (!finnes(id)) return h('a', { class: 'wiki-lenke rod', href: b.href, title: 'Personen finnes ikke i treet' }, bygg(b.barn));
      return h('a', { class: 'wiki-lenke', href: b.href }, bygg(b.barn));
    }
    return h('a', { class: 'wiki-lenke ekstern', href: b.href, target: '_blank', rel: 'noopener noreferrer nofollow' }, bygg(b.barn));
  });
  return bygg(tolkInline(tekst));
}

/** Én blokk som et element */
export function blokkNode(b, finnes, samling = nySamling()) {
  const inn = (t) => inlineNoder(t, finnes, samling);
  if (b.type === 'bilde') {
    if (samling.rediger) return bildeBrikke(b);
    // Plassen er skjult til bildet er hentet, og blir borte hvis det ikke finnes eller ikke kan vises
    const el = h('figure', { class: `tekst-bilde${b.bred ? ' bred' : ''}`, hidden: true });
    samling.bilder.push({ el, b });
    return el;
  }
  if (b.type === 'h2') return h('h2', {}, inn(b.tekst));
  if (b.type === 'h3') return h('h3', {}, inn(b.tekst));
  if (b.type === 'ul' || b.type === 'ol') return h(b.type, {}, b.punkter.map((p) => h('li', {}, inn(p))));
  if (b.type === 'sitat') return h('blockquote', {}, h('p', {}, inn(b.tekst)));
  return h('p', {}, inn(b.tekst));
}

/** Gjør om til nøkkel for en overskrift: «Liv og arbeid» → «liv-og-arbeid» */
export function anker(tekst) {
  return String(tekst).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/å/g, 'a')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'seksjon';
}

/**
 * Deler artikkelen i innledning og seksjoner (én per ##-overskrift).
 * Gir { innledning: [blokker], seksjoner: [{ tittel, anker, blokker }] }.
 */
export function delArtikkel(md) {
  const innledning = [];
  const seksjoner = [];
  const brukt = new Set();
  for (const b of tolkBlokker(md)) {
    if (b.type === 'h2') {
      const ren = renTekst(b.tekst).join(' ');
      let a = anker(ren);
      for (let n = 2; brukt.has(a); n++) a = `${anker(ren)}-${n}`;
      brukt.add(a);
      seksjoner.push({ tittel: b.tekst, ren, anker: a, blokker: [] });
    } else if (seksjoner.length) seksjoner[seksjoner.length - 1].blokker.push(b);
    else innledning.push(b);
  }
  return { innledning, seksjoner, egenInnledning: skillInnledning(md).egen };
}

// ---------------- Lagre det som er skrevet i redigeringen ----------------

const BLOKK = new Set(['P', 'DIV', 'SECTION', 'ARTICLE', 'HEADER', 'FOOTER', 'MAIN', 'ASIDE', 'FIGURE', 'TABLE', 'TR', 'PRE']);
const esc = (t) => t.replace(/[\\*_[\]]/g, '\\$&');
/** Tekst som skal stå akkurat slik den er, inne i en setning */
export const escMd = (t) => esc(String(t));
const ren = (t) => t.replace(/[\s ]+/g, ' ');

// Linjer som ellers ville blitt overskrift, liste eller sitat
const escLinje = (l) => l.replace(/^(\s*)([#>]|-\s|•\s|=|\d+[.)]\s)/, (m, a, b) => `${a}\\${b}`);

function rundt(merke, t) {
  if (!t.trim()) return t;
  const [, a, midt, b] = t.match(/^(\s*)([\s\S]*?)(\s*)$/);
  return `${a}${merke}${midt}${merke}${b}`;
}

function inlineMd(el, stil = {}) {
  let s = '';
  for (const n of el.childNodes) {
    if (n.nodeType === 3) {
      s += esc(ren(n.data));
      continue;
    }
    if (n.nodeType !== 1) continue;
    const tag = n.tagName;
    if (n.dataset && n.dataset.note) s += `^[${n.dataset.note}]`;
    else if (n.dataset && n.dataset.bilde) s += `\n\n${n.dataset.bilde}\n\n`;
    else if (tag === 'BR') s += '\n';
    else if ((tag === 'B' || tag === 'STRONG') && !stil.fet) s += rundt('**', inlineMd(n, { ...stil, fet: true }));
    else if ((tag === 'I' || tag === 'EM') && !stil.kursiv) s += rundt('_', inlineMd(n, { ...stil, kursiv: true }));
    else if (tag === 'A' && !stil.lenke) {
      const href = (n.getAttribute('href') || '').trim().replace(/\)/g, '%29').replace(/ /g, '%20');
      const tekst = inlineMd(n, { ...stil, lenke: true });
      s += tekst.trim() && tillattLenke(href) ? `[${tekst}](${href})` : tekst;
    } else if (BLOKK.has(tag) || /^H[1-6]$/.test(tag) || tag === 'LI') s += inlineMd(n, stil) + '\n';
    else s += inlineMd(n, stil);
  }
  return s;
}

/**
 * Gjør innholdet i redigeringsfeltet om til teksten som lagres.
 * Tåler det nettleseren lager (div i stedet for p, b i stedet for strong, lister inni avsnitt).
 */
export function domTilMd(rot) {
  const ut = [];
  let inline = '';
  const flush = () => {
    for (const del of inline.split(/\n\s*\n/)) {
      const t = del.split('\n').map((l) => l.trim()).join('\n').trim();
      if (t) ut.push(t.split('\n').map(escLinje).join('\n'));
    }
    inline = '';
  };
  const linjeTekst = (el) => inlineMd(el).split('\n').map((l) => l.trim()).filter(Boolean).join(' ');
  const blokk = (el) => {
    for (const n of el.childNodes) {
      if (n.nodeType === 3) {
        inline += esc(ren(n.data));
        continue;
      }
      if (n.nodeType !== 1) continue;
      const tag = n.tagName;
      if (n.dataset && n.dataset.bilde) {
        flush();
        ut.push(n.dataset.bilde);
      } else if (/^H[1-6]$/.test(tag)) {
        flush();
        const t = linjeTekst(n);
        if (t) ut.push(`${tag === 'H1' || tag === 'H2' ? '##' : '###'} ${t}`);
      } else if (tag === 'UL' || tag === 'OL') {
        flush();
        const punkter = [...n.children].filter((li) => li.tagName === 'LI').map(linjeTekst).filter(Boolean);
        if (punkter.length) ut.push(punkter.map((p, i) => (tag === 'OL' ? `${i + 1}. ` : '- ') + p).join('\n'));
      } else if (tag === 'BLOCKQUOTE') {
        flush();
        const linjer = inlineMd(n).split('\n').map((l) => l.trim()).filter(Boolean);
        if (linjer.length) ut.push(linjer.map((l) => `> ${l}`).join('\n'));
      } else if (BLOKK.has(tag)) {
        flush();
        blokk(n);
        flush();
      } else if (tag === 'BR') inline += '\n';
      else inline += inlineMd({ childNodes: [n] });
    }
  };
  blokk(rot);
  flush();
  return ut.join('\n\n');
}

/** Fyller redigeringsfeltet med teksten (personlenker beholdes som lenker) */
export function mdTilDom(md, finnes) {
  const blokker = tolkBlokker(md);
  const samling = nySamling({ rediger: true });
  return blokker.length ? blokker.map((b) => blokkNode(b, finnes, samling)) : [h('p', {}, h('br'))];
}
