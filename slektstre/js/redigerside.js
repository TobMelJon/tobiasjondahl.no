// Rediger personsiden rett på siden, slik som i et oppslagsverk: teksten skrives direkte i
// artikkelen med en verktøylinje, faktaboksen fylles ut der den står, og familie, bilder,
// interesser og kilder redigeres i sine egne deler. Alt lagres med én knapp.
import { h, initialer, skalerBilde, feilmelding, melding } from './hjelp.js';
import { sideSkall, ingressMd, ikkeFunnet, finnesFor } from './profil.js';
import { datofelt, valg, lagFamilieRedigering, lagGalleriRedigering } from './rediger.js';
import { domTilMd, mdTilDom, anker, tillattLenke, skillInnledning, medInnledning, renTekst, tolkInline, escMd, noteBrikke, bildeBrikke, bildeMd, lesBrikke } from './wiki.js';
import { erBildefil } from './vedlegg.js';
import { aarKort, alleNavn } from './person.js';
import { frakobletVed } from './regler.js';

const FORMATER = { p: 'Avsnitt', h2: 'Overskrift', h3: 'Underoverskrift', blockquote: 'Sitat' };

export function visRedigerSide(app, side, id, del = null) {
  const p = app.slekt.byId.get(id);
  if (!p) return ikkeFunnet(app, side, id);
  const { artikkel, kropp, r, erMeg } = sideSkall(app, p, 'rediger');
  if (!app.kanRedigere(p)) {
    kropp.append(h('div', { class: 'sjekk-boks' },
      h('h2', {}, 'Ingen tilgang'),
      h('p', {}, 'Du kan redigere din egen side og sidene til alle i din egen slekt. Siden til en som har egen bruker, kan bare personen selv og admin redigere.')));
    side.replaceChildren(artikkel);
    return;
  }
  const finnes = finnesFor(app);

  // ---------------- Teksten ----------------
  // Innledningen som lages av faktaboksen og familien står øverst i teksten, så den kan skrives om
  // som alt annet. Så lenge den står urørt, lagres den ikke, og oppdaterer seg selv. Endres den,
  // blir den egen tekst (merket {{egen innledning}} i det som lagres).
  const { egen: haddeEgen, tekst: brodtekst } = skillInnledning(p.historie);
  const autoMd = p.ukjent ? '' : ingressMd(app, p, r);
  const flat = (t) => String(t || '').replace(/\s+/g, ' ').trim();
  const autoRen = flat(renTekst(autoMd)[0]);
  const lagAuto = () => {
    const [el] = mdTilDom(autoMd, finnes);
    el.dataset.auto = '1';
    return el;
  };
  let autoEl = null;
  const tekst = h('div', {
    class: 'wiki-tekst redigerbar',
    contenteditable: 'true',
    role: 'textbox',
    'aria-multiline': 'true',
    'aria-label': `Teksten om ${p.navn}`,
    spellcheck: 'true',
    'data-tom': `Skriv om ${p.kortnavn} her. Det du skriver øverst, blir innledningen. Velg «Overskrift» for å lage en ny del, som Oppvekst, Arbeid eller Minner.`
  }, mdTilDom(brodtekst, finnes));
  if (autoMd && !haddeEgen) {
    autoEl = lagAuto();
    if (tekst.childElementCount === 1 && !tekst.textContent.trim()) tekst.replaceChildren(autoEl, h('p', {}, h('br')));
    else tekst.prepend(autoEl);
  }
  /** Står den automatiske innledningen fortsatt urørt øverst? */
  const autoUrort = () => !!autoEl && tekst.firstElementChild === autoEl && flat(autoEl.textContent) === autoRen;

  // Forklaringen over teksten følger med på om innledningen er automatisk eller egen
  const innledningHint = h('p', { class: 'innledning-hint' });
  function oppdaterInnledningHint() {
    if (!autoMd) {
      innledningHint.hidden = true;
      return;
    }
    // Merket hører bare til avsnittet som står urørt øverst (ikke kopier av det når man trykker Enter)
    const urort = autoUrort();
    for (const el of tekst.querySelectorAll('[data-auto]')) if (!urort || el !== autoEl) delete el.dataset.auto;
    if (urort) {
      innledningHint.className = 'innledning-hint auto';
      innledningHint.replaceChildren('Første avsnitt er laget av faktaboksen og familien, og oppdaterer seg selv. Skriver du om det, blir det din egen tekst.');
    } else {
      innledningHint.className = 'innledning-hint egen';
      innledningHint.replaceChildren(
        haddeEgen && !autoEl ? 'Innledningen er skrevet for hånd og oppdaterer seg ikke selv. ' : 'Du har skrevet om innledningen, så den oppdaterer seg ikke selv lenger. ',
        h('button', { type: 'button', class: 'lenkeknapp', onclick: () => brukAutomatisk() }, 'Bruk den automatiske igjen'));
    }
  }
  /** Bytter første avsnitt (før første overskrift) med den automatiske innledningen */
  function brukAutomatisk() {
    const forste = tekst.firstElementChild;
    autoEl = lagAuto();
    if (forste && !/^H[1-6]$/.test(forste.tagName)) forste.replaceWith(autoEl);
    else tekst.prepend(autoEl);
    etterEndring();
  }
  const sjekkTom = () => tekst.classList.toggle('tom', !tekst.textContent.trim() && !tekst.querySelector('li, h2, h3'));
  sjekkTom();

  // Markeringen huskes, så knappene i verktøylinja virker på teksten selv om de tar fokus
  let omrade = null;
  const iTeksten = (node) => node && tekst.contains(node.nodeType === 1 ? node : node.parentNode);
  const husk = () => {
    const sel = getSelection();
    if (sel.rangeCount && iTeksten(sel.anchorNode)) omrade = sel.getRangeAt(0).cloneRange();
  };
  const gjenopprett = () => {
    tekst.focus({ preventScroll: true });
    if (omrade) {
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(omrade);
    }
  };
  const kommando = (navn, verdi = null) => {
    lukkSprett();
    gjenopprett();
    document.execCommand(navn, false, verdi);
    husk();
    etterEndring();
  };

  // ---------------- Verktøylinja ----------------
  const format = h('select', { class: 'verktoy-format', 'aria-label': 'Type tekst' },
    Object.entries(FORMATER).map(([v, t]) => h('option', { value: v }, t)));
  format.addEventListener('mousedown', husk);
  format.addEventListener('change', () => kommando('formatBlock', format.value));
  const knapp = (innhold, tittel, gjor, ekstra = {}) => h('button', {
    type: 'button', class: 'verktoy-knapp', title: tittel, 'aria-label': tittel,
    onmousedown: (e) => e.preventDefault(), onclick: gjor, ...ekstra
  }, innhold);
  const fet = knapp(h('b', {}, 'F'), 'Fet (Ctrl+B)', () => kommando('bold'), { 'aria-pressed': 'false' });
  const kursiv = knapp(h('i', {}, 'K'), 'Kursiv (Ctrl+I)', () => kommando('italic'), { 'aria-pressed': 'false' });
  const punkter = knapp('•', 'Punktliste', () => kommando('insertUnorderedList'), { 'aria-pressed': 'false' });
  const nummer = knapp('1.', 'Nummerert liste', () => kommando('insertOrderedList'), { 'aria-pressed': 'false' });
  const personKnapp = knapp([h('span', { 'aria-hidden': 'true' }, '👤'), h('span', { class: 'verktoy-ord' }, ' Person')], 'Lenke til en person i treet', () => apnePersonVelger());
  const lenkeKnapp = knapp([h('span', { 'aria-hidden': 'true' }, '🔗'), h('span', { class: 'verktoy-ord' }, ' Lenke')], 'Lenke til en nettside', () => apneLenkeboks());
  const noteKnapp = knapp([h('span', { 'aria-hidden': 'true' }, '¹'), h('span', { class: 'verktoy-ord' }, ' Note')], 'Note med kilde, der markøren står', () => apneNote());
  const bildeKnapp = knapp([h('span', { 'aria-hidden': 'true' }, '🖼'), h('span', { class: 'verktoy-ord' }, ' Bilde')], 'Sett inn et av bildene i teksten', () => apneBilde());
  const fjernLenke = knapp('Fjern lenke', 'Fjern lenken der markøren står', () => kommando('unlink'), { hidden: true });
  const nySeksjon = knapp('+ Ny del', 'Legg til en ny del med overskrift nederst', () => leggTilSeksjon());
  const status = h('span', { class: 'verktoy-status', 'aria-live': 'polite' });
  const lagreKnapp = h('button', { type: 'submit', class: 'knapp primar liten' }, 'Lagre');
  const avbryt = h('a', { class: 'knapp liten', href: `#/person/${id}` }, 'Avbryt');
  const sprett = h('div', { class: 'verktoy-sprett', hidden: true });
  const verktoy = h('div', { class: 'wiki-verktoy', role: 'toolbar', 'aria-label': 'Formatering' },
    h('div', { class: 'verktoy-grupper' },
      format,
      h('span', { class: 'verktoy-gruppe' }, fet, kursiv),
      h('span', { class: 'verktoy-gruppe' }, punkter, nummer),
      h('span', { class: 'verktoy-gruppe' }, personKnapp, lenkeKnapp, fjernLenke),
      h('span', { class: 'verktoy-gruppe' }, noteKnapp, bildeKnapp),
      nySeksjon),
    h('div', { class: 'verktoy-lagre' }, status, avbryt, lagreKnapp),
    sprett);

  const oppdaterKnapper = () => {
    const sel = getSelection();
    if (!sel.rangeCount || !iTeksten(sel.anchorNode)) return;
    const sett = (k, navn) => k.setAttribute('aria-pressed', String(document.queryCommandState(navn)));
    sett(fet, 'bold');
    sett(kursiv, 'italic');
    sett(punkter, 'insertUnorderedList');
    sett(nummer, 'insertOrderedList');
    const blokk = String(document.queryCommandValue('formatBlock') || 'p').toLowerCase().replace(/[<>]/g, '');
    format.value = FORMATER[blokk] ? blokk : 'p';
    const node = sel.anchorNode.nodeType === 1 ? sel.anchorNode : sel.anchorNode.parentNode;
    fjernLenke.hidden = !(node && node.closest('a') && tekst.contains(node.closest('a')));
  };
  const vedMarkering = () => {
    if (!tekst.isConnected) {
      document.removeEventListener('selectionchange', vedMarkering);
      return;
    }
    husk();
    oppdaterKnapper();
  };
  document.addEventListener('selectionchange', vedMarkering);

  // Ny del: overskrift og et tomt avsnitt nederst, med overskriften markert så den kan skrives over
  function leggTilSeksjon() {
    lukkSprett();
    const overskrift = h('h2', {}, 'Ny del');
    tekst.append(overskrift, h('p', {}, h('br')));
    tekst.focus({ preventScroll: true });
    const omr = document.createRange();
    omr.selectNodeContents(overskrift);
    const sel = getSelection();
    sel.removeAllRanges();
    sel.addRange(omr);
    husk();
    overskrift.scrollIntoView({ block: 'center', behavior: 'smooth' });
    etterEndring();
  }

  // ----- Små vinduer under verktøylinja: velg person eller skriv adresse -----
  function lukkSprett() {
    sprett.hidden = true;
    sprett.replaceChildren();
  }
  function settInnLenke(href, navn) {
    gjenopprett();
    const sel = getSelection();
    if (sel.rangeCount && !sel.isCollapsed) document.execCommand('createLink', false, href);
    else {
      const a = h('a', { href, class: 'wiki-lenke' }, navn);
      const omr = sel.rangeCount ? sel.getRangeAt(0) : null;
      if (omr && iTeksten(omr.startContainer)) {
        omr.insertNode(a);
        // Hardt mellomrom: et vanlig mellomrom sist i et avsnitt blir borte når man skriver videre
        const etter = document.createTextNode('\u00a0');
        a.after(etter);
        omr.setStart(etter, 1);
        omr.collapse(true);
        sel.removeAllRanges();
        sel.addRange(omr);
      } else {
        (tekst.lastElementChild || tekst).append(a, ' ');
      }
    }
    husk();
    etterEndring();
  }
  function apnePersonVelger() {
    husk();
    const sok = h('input', { type: 'search', placeholder: 'Søk etter navn …', 'aria-label': 'Søk etter person', autocomplete: 'off' });
    const liste = h('ul', { class: 'sprett-liste', role: 'listbox' });
    let treff = [];
    let valgt = 0;
    const vis = () => {
      const q = sok.value.trim().toLowerCase();
      treff = app.personer.filter((x) => !x.ukjent && (!q || q.split(/\s+/).every((d) => alleNavn(x).includes(d))))
        .sort((a, b) => a.navn.localeCompare(b.navn, 'no')).slice(0, 8);
      valgt = Math.min(valgt, Math.max(0, treff.length - 1));
      liste.replaceChildren(...(treff.length ? treff.map((x, i) => h('li', {
        role: 'option', 'aria-selected': String(i === valgt), class: i === valgt ? 'valgt' : '',
        onmousedown: (e) => e.preventDefault(),
        onclick: () => velg(x)
      }, x.navn, aarKort(x) ? h('span', { class: 'dempet' }, ` (${aarKort(x)})`) : null)) : [h('li', { class: 'dempet' }, 'Ingen treff')]));
    };
    const velg = (x) => {
      lukkSprett();
      settInnLenke(`#/person/${x.id}`, x.navn);
    };
    sok.addEventListener('input', () => { valgt = 0; vis(); });
    sok.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { valgt = Math.min(treff.length - 1, valgt + 1); vis(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { valgt = Math.max(0, valgt - 1); vis(); e.preventDefault(); }
      else if (e.key === 'Enter') { e.preventDefault(); if (treff[valgt]) velg(treff[valgt]); }
      else if (e.key === 'Escape') { e.preventDefault(); lukkSprett(); gjenopprett(); }
    });
    sprett.replaceChildren(h('p', { class: 'sprett-tittel' }, 'Lenke til en person'), sok, liste,
      h('button', { type: 'button', class: 'knapp liten', onclick: () => { lukkSprett(); gjenopprett(); } }, 'Avbryt'));
    sprett.hidden = false;
    vis();
    sok.focus();
  }
  function apneLenkeboks() {
    husk();
    const adresse = h('input', { type: 'url', placeholder: 'https://…', 'aria-label': 'Adresse', autocomplete: 'off' });
    const feil = h('p', { class: 'hint feil', hidden: true }, 'Adressen må begynne med https:// eller http://');
    const legg = () => {
      let a = adresse.value.trim();
      if (a && !/^https?:\/\//i.test(a) && /^[\w-]+(\.[\w-]+)+/.test(a)) a = `https://${a}`;
      if (!tillattLenke(a)) {
        feil.hidden = false;
        return;
      }
      lukkSprett();
      settInnLenke(a, a.replace(/^https?:\/\/(www\.)?/i, ''));
    };
    adresse.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); legg(); }
      else if (e.key === 'Escape') { e.preventDefault(); lukkSprett(); gjenopprett(); }
    });
    sprett.replaceChildren(h('p', { class: 'sprett-tittel' }, 'Lenke til en nettside, f.eks. en kilde i Digitalarkivet'), adresse, feil,
      h('div', { class: 'sprett-knapper' },
        h('button', { type: 'button', class: 'knapp liten primar', onclick: legg }, 'Legg til lenke'),
        h('button', { type: 'button', class: 'knapp liten', onclick: () => { lukkSprett(); gjenopprett(); } }, 'Avbryt')));
    sprett.hidden = false;
    adresse.focus();
  }

  // ----- Noter og bilder: faste brikker i teksten, som åpnes med et trykk -----
  const sprettKnapper = (tekstPa, gjor, el, ta) => h('div', { class: 'sprett-knapper' },
    h('button', { type: 'button', class: 'knapp liten primar', onclick: gjor }, tekstPa),
    el ? h('button', { type: 'button', class: 'knapp liten', onclick: () => { lukkSprett(); el.remove(); etterEndring(); } }, ta) : null,
    h('button', { type: 'button', class: 'knapp liten', onclick: () => { lukkSprett(); gjenopprett(); } }, 'Avbryt'));
  const sprettTaster = (gjor, ...inn) => inn.forEach((i) => i.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); gjor(); }
    else if (e.key === 'Escape') { e.preventDefault(); lukkSprett(); gjenopprett(); }
  }));
  function apneNote(el = null) {
    husk();
    const forste = el ? tolkInline(el.dataset.note) : [];
    const bareLenke = forste.length === 1 && forste[0].t === 'lenke';
    const hva = h('input', { type: 'text', placeholder: 'f.eks. Dagen 10.07.1935, s. 3', 'aria-label': 'Kilden eller forklaringen', autocomplete: 'off', value: el ? (bareLenke ? renTekst(el.dataset.note).join(' ') : el.dataset.note) : '' });
    const adresse = h('input', { type: 'url', placeholder: 'https://… (valgfritt)', 'aria-label': 'Lenke til kilden', autocomplete: 'off', value: bareLenke ? forste[0].href : '' });
    const feil = h('p', { class: 'hint feil', hidden: true });
    const visFeil = (t) => { feil.textContent = t; feil.hidden = false; };
    const legg = () => {
      const t = hva.value.replace(/\s+/g, ' ').trim();
      const a = adresse.value.trim();
      if (!t) return visFeil('Skriv hvor opplysningen kommer fra.');
      if (a && !tillattLenke(a)) return visFeil('Adressen må begynne med https:// eller http://');
      let md = a ? `[${escMd(t)}](${a})` : t;
      const [note, ...mer] = tolkInline(`^[${md}]`);
      if (mer.length || note.t !== 'note' || note.md !== md) md = escMd(t);
      const ny = noteBrikke(md);
      lukkSprett();
      if (el) el.replaceWith(ny);
      else {
        gjenopprett();
        const omr = omrade && iTeksten(omrade.startContainer) ? omrade : null;
        if (omr) {
          omr.collapse(false);
          omr.insertNode(ny);
        } else (tekst.lastElementChild || tekst).append(ny);
        const sel = getSelection();
        sel.collapse(ny.parentNode, [...ny.parentNode.childNodes].indexOf(ny) + 1);
        husk();
      }
      etterEndring();
    };
    sprettTaster(legg, hva, adresse);
    sprett.replaceChildren(h('p', { class: 'sprett-tittel' }, 'Note: hvor kommer opplysningen fra?'), hva, adresse, feil,
      sprettKnapper(el ? 'Bruk' : 'Sett inn note', legg, el, 'Fjern noten'));
    sprett.hidden = false;
    hva.focus();
  }

  let bildene = null; // bildene personen har, når de er hentet
  const hentBildene = () => (bildene ||= app.api.hentVedlegg(id).then((l) => l.filter(erBildefil)).catch(() => { bildene = null; return []; }));
  /** Viser selve bildet i brikkene i teksten */
  async function fyllBrikker() {
    const brikker = [...tekst.querySelectorAll('[data-bilde]')].filter((el) => !el.querySelector('img'));
    if (!brikker.length) return;
    const liste = await hentBildene();
    for (const el of brikker) {
      const b = lesBrikke(el);
      const v = liste.find((x) => x.id === b.id);
      if (v) el.prepend(h('img', { src: v.url, alt: '' }));
      el.querySelector('figcaption').textContent = v ? renTekst(b.tekst).join(' ') || v.tekst || '' : 'Dette bildet finnes ikke lenger, og vises ikke på siden.';
    }
  }
  async function apneBilde(el = null) {
    husk();
    const start = el ? lesBrikke(el) : { id: null, bred: false, tekst: '' };
    const liste = await hentBildene();
    let valgt = start.id;
    const bildetekst = h('input', { type: 'text', 'aria-label': 'Bildetekst', autocomplete: 'off', value: start.tekst });
    const bred = h('input', { type: 'checkbox', checked: start.bred });
    const utvalg = h('div', { class: 'sprett-bilder' });
    const vis = () => {
      const v = liste.find((x) => x.id === valgt);
      bildetekst.placeholder = (v && v.tekst) || 'Bildetekst (valgfritt)';
      utvalg.replaceChildren(...liste.map((x) => h('button', {
        type: 'button', 'aria-pressed': String(x.id === valgt), title: x.tekst || '', 'aria-label': x.tekst || 'Bilde', onclick: () => { valgt = x.id; vis(); }
      }, h('img', { src: x.url, alt: '', loading: 'lazy' }))));
    };
    const legg = () => {
      if (!valgt) return;
      const ny = bildeBrikke({ id: valgt, bred: bred.checked, tekst: bildetekst.value.trim() });
      lukkSprett();
      if (el) el.replaceWith(ny);
      else {
        // Etter avsnittet markøren står i
        let blokk = omrade && iTeksten(omrade.startContainer) ? omrade.startContainer : tekst.lastElementChild;
        while (blokk && blokk.parentNode !== tekst && blokk !== tekst) blokk = blokk.parentNode;
        if (blokk && blokk !== tekst) blokk.after(ny);
        else tekst.append(ny);
        if (!ny.nextElementSibling) ny.after(h('p', {}, h('br')));
      }
      fyllBrikker();
      etterEndring();
    };
    sprettTaster(legg, bildetekst);
    vis();
    sprett.replaceChildren(h('p', { class: 'sprett-tittel' }, 'Bilde i teksten'),
      ...(liste.length ? [utvalg, bildetekst, h('label', { class: 'sprett-valg' }, bred, ' Fyll hele bredden')]
        : [h('p', { class: 'hint' }, `${p.kortnavn} har ingen bilder ennå. Legg dem til under «Bilder og dokumenter» lenger nede, så kan de settes inn her.`)]),
      liste.length ? sprettKnapper(el ? 'Bruk' : 'Sett inn', legg, el, 'Ta ut av teksten')
        : sprettKnapper('Lukk', lukkSprett, el, 'Ta ut av teksten'));
    sprett.hidden = false;
  }
  tekst.addEventListener('click', (e) => {
    const brikke = e.target.closest('[data-note], [data-bilde]');
    if (!brikke) return;
    if (brikke.dataset.note) apneNote(brikke);
    else apneBilde(brikke);
    sprett.scrollIntoView({ block: 'nearest' });
  });
  fyllBrikker();

  // ----- Det nettleseren ellers ville gjort med teksten -----
  document.execCommand('defaultParagraphSeparator', false, 'p');
  tekst.addEventListener('input', () => etterEndring());
  // Innlimt tekst blir ren tekst (ikke farger og skrifttyper fra andre sider)
  tekst.addEventListener('paste', (e) => {
    e.preventDefault();
    const t = (e.clipboardData.getData('text/plain') || '').replace(/\r\n?/g, '\n');
    if (!t) return;
    const deler = t.split(/\n\s*\n/).map((d) => d.trim()).filter(Boolean);
    if (deler.length <= 1) document.execCommand('insertText', false, t.trim());
    else {
      const esc = (x) => x.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      document.execCommand('insertHTML', false, deler.map((d) => `<p>${esc(d).replace(/\n/g, '<br>')}</p>`).join(''));
    }
  });
  tekst.addEventListener('drop', (e) => e.preventDefault());
  // Lenker i teksten åpnes ikke mens man skriver
  tekst.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); });
  tekst.addEventListener('keydown', (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      apneLenkeboks();
    }
  });

  // ---------------- Faktaboksen ----------------
  const felt = {};
  const tekstfelt = (navn, etikett, attrs = {}) => {
    felt[navn] = h('input', { type: 'text', id: `f-${navn}`, value: p[navn] || '', autocomplete: 'off', ...attrs });
    return h('div', { class: 'felt' }, h('label', { for: `f-${navn}` }, etikett), felt[navn]);
  };
  felt.kjonn = valg('f-kjonn', { '': 'Ikke oppgitt', m: 'Mann', k: 'Kvinne', a: 'Annet' }, p.kjonn || '');
  const fodt = datofelt('f-fodt', 'Født', p.fodt, 'f.eks. 1952 eller ca. 1850');
  const dod = datofelt('f-dod', 'Dødsdato', p.dod, 'f.eks. 2001 eller ca. 1950');
  dod.felt.querySelector('label').append(h('span', { class: 'valgfritt' }, ' (hvis kjent)'));
  felt.erDod = h('input', { type: 'checkbox', id: 'f-erdod', checked: !!(p.erDod || p.dod) });
  const dodDel = h('div', { class: 'dod-del' }, dod.felt, tekstfelt('dodssted', 'Dødssted'));
  const visDod = () => { dodDel.hidden = !felt.erDod.checked; };
  felt.erDod.addEventListener('change', visDod);
  visDod();

  let nyttBilde = null;
  const bildeVisning = h('div', { class: 'profil-bilde' }, p.bilde ? h('img', { src: p.bilde, alt: '' }) : (p.ukjent ? '?' : initialer(p.navn)));
  const bildeInput = h('input', { type: 'file', accept: 'image/*', id: 'f-bilde', class: 'skjult' });
  bildeInput.addEventListener('change', async () => {
    const fil = bildeInput.files[0];
    if (!fil) return;
    try {
      nyttBilde = await skalerBilde(fil, 800, 0.88);
      bildeVisning.replaceChildren(h('img', { src: URL.createObjectURL(nyttBilde), alt: '' }));
      etterEndring();
    } catch (e) {
      feilmelding(e);
    }
  });

  const faktaboks = h('aside', { class: 'infoboks faktaboks-rediger', id: 'seksjon-fakta', 'aria-label': 'Faktaboks' },
    h('div', { class: 'infoboks-tittel' }, 'Faktaboks'),
    h('figure', { class: 'infoboks-bilde' }, bildeVisning,
      h('label', { for: 'f-bilde', class: 'knapp liten' }, p.bilde ? 'Bytt bilde' : 'Velg bilde'), bildeInput),
    h('div', { class: 'faktaboks-felt' },
      h('p', { class: 'faktaboks-del' }, 'Navn'),
      tekstfelt('fornavn', 'Fornavn', { maxlength: 100 }),
      tekstfelt('mellomnavn', 'Mellomnavn', { maxlength: 100 }),
      tekstfelt('etternavn', 'Etternavn', { maxlength: 100 }),
      tekstfelt('fodenavn', 'Født som', { maxlength: 100, placeholder: 'etternavn ved fødsel' }),
      tekstfelt('andreNavn', 'Også kjent som', { maxlength: 200, placeholder: 'kallenavn' }),
      h('p', { class: 'faktaboks-del' }, 'Liv'),
      h('div', { class: 'felt' }, h('label', { for: 'f-kjonn' }, 'Kjønn'), felt.kjonn),
      fodt.felt,
      tekstfelt('fodested', 'Fødested'),
      h('div', { class: 'felt avkryssing' }, felt.erDod, h('label', { for: 'f-erdod' }, 'Personen er død')),
      dodDel,
      tekstfelt('bosted', erMeg || !p.erDod ? 'Bosted' : 'Bodde'),
      tekstfelt('yrke', 'Yrke'),
      h('p', { class: 'hint' }, 'Datoer kan være så nøyaktige dere vet: «1952», «mars 1952», «ca. 1850», «1880-årene» eller «før 1900».')));

  // ---------------- Familie, bilder, interesser og kilder ----------------
  const familie = lagFamilieRedigering(app, p, { medTittel: false });
  const galleri = lagGalleriRedigering(app, p, { medTittel: false });
  felt.hobbyer = h('input', { type: 'text', id: 'f-hobbyer', value: p.hobbyer || '', placeholder: 'Skill med komma, f.eks. fiske, strikking, fotball' });
  felt.kilder = h('textarea', { id: 'f-kilder', rows: 4, placeholder: 'Én kilde per linje, f.eks. «Folketellingen 1910» eller en lenke til Digitalarkivet' }, p.kilder || '');

  const del_ = (anker, tittel, ...innhold) => h('section', { class: `wiki-seksjon rediger-del ${anker}`, id: `seksjon-${anker}` },
    h('h2', {}, tittel), ...innhold);

  // ---------------- Privat (bare admin) ----------------
  // Hentes for seg; feltene er låst til notatet er hentet. Lagres med «Lagre» bare om noe er endret.
  let privatStart = null;
  let privatDel = null;
  const privatFelt = {
    tekst: h('textarea', { id: 'f-privat', rows: 6, disabled: true, placeholder: 'Henter …' }),
    kilder: h('textarea', { id: 'f-privat-kilder', rows: 3, disabled: true, placeholder: 'Henter …' })
  };
  const privatVerdi = () => `${privatFelt.tekst.value.trim()}\u0001${privatFelt.kilder.value.trim()}`;
  if (app.erAdmin() && app.api.hentPrivat) {
    privatDel = del_('privat', 'Privat',
      h('p', { class: 'hint privat-hint' }, h('span', { class: 'merke privat-merke' }, 'Privat'),
        ' Bare synlig for deg som admin. Skriv det som er sant, men som ikke skal vises for andre ennå. Lagres sammen med resten når du trykker «Lagre».'),
      h('div', { class: 'felt' }, h('label', { for: 'f-privat' }, 'Tekst'), privatFelt.tekst),
      h('div', { class: 'felt' }, h('label', { for: 'f-privat-kilder' }, 'Kilder'), privatFelt.kilder));
    privatDel.classList.add('privat');
    app.api.hentPrivat(id).then((x) => {
      privatFelt.tekst.value = (x && x.tekst) || '';
      privatFelt.kilder.value = (x && x.kilder) || '';
      privatFelt.tekst.placeholder = 'F.eks. ting om helse, konflikter eller hendelser som ikke skal ut ennå';
      privatFelt.kilder.placeholder = 'Hvor kommer opplysningene fra?';
      privatFelt.tekst.disabled = false;
      privatFelt.kilder.disabled = false;
      privatStart = privatVerdi();
    }).catch((e) => {
      // Uten tabellen for private notater (eldre database) skjules delen
      console.warn('Private notater:', e);
      privatDel.hidden = true;
    });
  }

  const kanSlette = app.kanSlette(p);
  oppdaterInnledningHint();
  const skjema = h('form', { class: 'skjema wiki-skjema', novalidate: false },
    verktoy,
    faktaboks,
    innledningHint,
    tekst,
    del_('familie', 'Familie',
      h('p', { class: 'hint' }, 'Endringene her lagres sammen med resten når du trykker «Lagre». En person kan ha flere partnere, og barn med flere.'),
      familie.felt),
    del_('bilder', 'Bilder og dokumenter', h('p', { class: 'hint' }, 'Bilder, avisutklipp og dokumenter lagres med en gang, uavhengig av «Lagre» nederst.'), galleri),
    del_('interesser', 'Hobbyer og interesser', felt.hobbyer),
    del_('kilder', 'Kilder', felt.kilder, h('p', { class: 'hint' }, 'Hvor kommer opplysningene fra? Lenker blir klikkbare.')),
    privatDel,
    h('div', { class: 'rediger-bunn' },
      h('button', { type: 'submit', class: 'knapp primar' }, 'Lagre'),
      h('a', { class: 'knapp', href: `#/person/${id}` }, 'Avbryt'),
      kanSlette ? h('button', { type: 'button', class: 'knapp fare', onclick: () => slett() }, 'Slett person') : null));

  /** Teksten slik den lagres: uten den automatiske innledningen når den står urørt */
  function tekstSomLagres() {
    if (autoUrort()) {
      const kopi = tekst.cloneNode(true);
      kopi.firstElementChild.remove();
      return medInnledning(domTilMd(kopi), false);
    }
    return medInnledning(domTilMd(tekst), !!autoMd || haddeEgen);
  }

  // ---------------- Ulagrede endringer ----------------
  const verdier = () => [tekstSomLagres(), ...[...faktaboks.querySelectorAll('input, select'), felt.hobbyer, felt.kilder]
    .map((el) => (el.type === 'checkbox' ? el.checked : el.type === 'file' ? '' : el.value))].join('\u0001');
  let utgangspunkt = null;
  let ferdig = false;
  const privatEndret = () => privatStart !== null && privatVerdi() !== privatStart;
  const harEndringer = () => nyttBilde !== null || familie.harEndringer() || privatEndret() || (utgangspunkt !== null && verdier() !== utgangspunkt);
  app.ulagret = () => !ferdig && skjema.isConnected && harEndringer();
  function etterEndring() {
    sjekkTom();
    oppdaterInnledningHint();
    status.textContent = harEndringer() ? 'Ikke lagret' : '';
  }
  skjema.addEventListener('input', () => etterEndring());
  skjema.addEventListener('change', () => etterEndring());
  skjema.addEventListener('click', () => setTimeout(etterEndring, 0));

  // ---------------- Lagre ----------------
  skjema.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!skjema.reportValidity()) return;
    for (const k of skjema.querySelectorAll('button[type=submit]')) k.disabled = true;
    lagreKnapp.textContent = 'Lagrer …';
    try {
      const data = { id: p.id };
      for (const navn of ['fornavn', 'mellomnavn', 'etternavn', 'fodenavn', 'andreNavn', 'fodested', 'dodssted', 'bosted', 'yrke', 'hobbyer']) data[navn] = felt[navn].value.trim();
      data.kjonn = felt.kjonn.value || null;
      data.historie = tekstSomLagres();
      data.kilder = felt.kilder.value.trim();
      data.fodt = fodt.kode();
      data.erDod = felt.erDod.checked;
      data.dod = data.erDod ? dod.kode() : null;
      if (!data.erDod) data.dodssted = '';
      const lagret = await app.api.lagrePerson(data);
      if (nyttBilde) await app.api.lastOppProfilbilde(lagret, nyttBilde);
      await familie.lagre();
      if (privatEndret()) {
        await app.api.lagrePrivat(p.id, { tekst: privatFelt.tekst.value, kilder: privatFelt.kilder.value });
        privatStart = privatVerdi();
      }
      ferdig = true;
      melding('Endringene er lagret.', 'ok');
      await app.lastPersoner();
      app.ga(`#/person/${p.id}`);
    } catch (err) {
      feilmelding(err);
      for (const k of skjema.querySelectorAll('button[type=submit]')) k.disabled = false;
      lagreKnapp.textContent = 'Lagre';
    }
  });

  async function slett() {
    const fra = app.meg.personId && app.meg.personId !== p.id ? app.meg.personId : null;
    const s = app.slekt;
    const borte = fra ? frakobletVed(s, p.id, fra).map((x) => s.byId.get(x).navn) : [];
    let tekstSlett = `Slette ${p.navn} fra treet?`;
    if (borte.length) {
      tekstSlett += `\n\n${borte.length === 1 ? 'Denne personen' : `Disse ${borte.length} personene`} henger bare sammen med deg gjennom ${p.kortnavn}, og forsvinner fra treet ditt så lenge ${p.kortnavn} er slettet:\n${borte.slice(0, 12).join(', ')}${borte.length > 12 ? ' …' : ''}`;
    }
    tekstSlett += '\n\nDu kan angre etterpå.';
    if (!confirm(tekstSlett)) return;
    try {
      await app.api.slettPerson(p.id);
      ferdig = true;
      await app.lastPersoner();
      app.ga(app.treRute());
      melding(`${p.navn} er slettet.`, 'ok', {
        knapp: {
          tekst: 'Angre',
          onclick: async () => {
            try {
              await app.api.gjenopprettPerson(p.id);
              await app.lastPersoner();
              app.ga(`#/person/${p.id}`);
              melding(`${p.navn} er tilbake.`, 'ok');
            } catch (err) {
              feilmelding(err);
            }
          }
        }
      });
    } catch (err) {
      feilmelding(err);
    }
  }

  kropp.append(skjema);
  side.replaceChildren(artikkel);
  utgangspunkt = verdier();

  // ----- Gå rett til delen det ble trykket «rediger» på -----
  requestAnimationFrame(() => {
    const scroll = (el) => el && el.scrollIntoView({ block: 'start' });
    if (!del) return;
    if (['familie', 'bilder', 'interesser', 'kilder', 'fakta'].includes(del)) {
      scroll(skjema.querySelector(`#seksjon-${del}`));
      return;
    }
    // Egne deler («tekst-oppvekst»), innledningen eller hele teksten: sett markøren der
    let mal = tekst.firstElementChild;
    if (mal && mal === autoEl && del !== 'innledning') {
      // Skriv videre under innledningen, ikke inne i den (da blir den egen tekst)
      if (!mal.nextElementSibling || /^H[1-6]$/.test(mal.nextElementSibling.tagName)) mal.after(h('p', {}, h('br')));
      mal = mal.nextElementSibling;
    }
    if (del.startsWith('tekst-')) {
      const overskrift = [...tekst.querySelectorAll('h2')].find((x) => `tekst-${anker(x.textContent)}` === del);
      if (overskrift) mal = overskrift.nextElementSibling || overskrift;
    }
    tekst.focus({ preventScroll: true });
    if (mal) {
      const omr = document.createRange();
      omr.selectNodeContents(mal);
      omr.collapse(false);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(omr);
      (mal.previousElementSibling && mal.previousElementSibling.tagName === 'H2' ? mal.previousElementSibling : mal).scrollIntoView({ block: 'start' });
    }
  });
}
