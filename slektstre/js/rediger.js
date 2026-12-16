// Skjema for å redigere en karakter eller legge til en ny person, med koblinger til familien.
import { h, initialer, skalerBilde, feilmelding, melding } from './hjelp.js';
import { lukkKnapp, personBrikke } from './profil.js';
import { FORELDERTYPER, PARTNERFORMER, AVSLUTNING } from './relasjoner.js';
import { tolkDato, visDato } from './dato.js';
import { navnMedAar, fulltNavn } from './person.js';
import { sjekkRelasjon, lignende, frakobletVed } from './regler.js';

const REL_TITTEL = {
  barn: 'Legg til barn',
  partner: 'Legg til partner',
  forelder: 'Legg til forelder',
  sosken: 'Legg til søsken'
};

// ---------------- Små byggeklosser ----------------

/** Tekstfelt for dato som forstår «ca. 1850», «1880-årene», «før 1900» … og viser hvordan det tolkes */
export function datofelt(id, etikett, kode, plassholder = 'f.eks. 1952, 14.03.1952 eller ca. 1850') {
  const input = h('input', { type: 'text', id, value: kode ? visDato(kode) : '', placeholder: plassholder, autocomplete: 'off' });
  const tolkning = h('p', { class: 'hint dato-tolkning', 'aria-live': 'polite' });
  const oppdater = () => {
    const r = tolkDato(input.value);
    input.setCustomValidity(r.feil || '');
    input.classList.toggle('ugyldig', !!r.feil);
    tolkning.classList.toggle('feil', !!r.feil);
    tolkning.textContent = r.feil || (r.kode && visDato(r.kode) !== input.value.trim() ? `Tolkes som: ${visDato(r.kode)}` : '');
  };
  input.addEventListener('input', oppdater);
  // Ved blur skrives datoen om til slik den tolkes. «Tolkes som» blir stående til neste endring,
  // ellers hopper alt under feltet opp, og et klikk på neste felt kan bomme.
  input.addEventListener('blur', () => {
    const r = tolkDato(input.value);
    if (r.kode) input.value = visDato(r.kode);
  });
  return {
    felt: h('div', { class: 'felt' }, h('label', { for: id }, etikett), input, tolkning),
    input,
    kode: () => tolkDato(input.value).kode || null,
    onEndring: (fn) => input.addEventListener('input', fn)
  };
}

export function valg(id, alternativer, verdi, attrs = {}) {
  return h('select', { id, ...attrs },
    Object.entries(alternativer).map(([v, tekst]) => h('option', { value: v, selected: v === (verdi ?? '') }, tekst)));
}

function personVelger(app, id, utelat, tom = '— Velg person —') {
  const personer = app.personer.filter((x) => !utelat.has(x.id))
    .sort((a, b) => (a.ukjent - b.ukjent) || a.navn.localeCompare(b.navn, 'no'));
  return h('select', { id },
    h('option', { value: '' }, tom),
    personer.map((x) => h('option', { value: x.id }, navnMedAar(x))));
}

/**
 * Forhold, når de ble sammen, status og når det tok slutt.
 * «Til» vises bare når forholdet er avsluttet (skilt, separert, slått opp).
 */
function partnerFelter(prefiks, { variant = 'gift', start = null, slutt = null, avsluttet = null } = {}) {
  const form = valg(`${prefiks}-form`, PARTNERFORMER, variant);
  const status = valg(`${prefiks}-avsluttet`, { '': 'Fortsatt sammen', ...AVSLUTNING }, avsluttet || '');
  const fra = datofelt(`${prefiks}-start`, 'Sammen fra', start, 'f.eks. 1992 eller ca. 1950');
  const til = datofelt(`${prefiks}-slutt`, 'Til', slutt, 'f.eks. 2024');
  const lyttere = [];
  const oppdater = () => {
    til.felt.hidden = !status.value;
    lyttere.forEach((fn) => fn());
  };
  status.addEventListener('change', oppdater);
  oppdater();
  return {
    rad: h('div', { class: 'felt-rad' },
      h('div', { class: 'felt' }, h('label', { for: `${prefiks}-form` }, 'Forhold'), form),
      fra.felt,
      h('div', { class: 'felt' }, h('label', { for: `${prefiks}-avsluttet` }, 'Status'), status),
      til.felt),
    avsluttet: () => !!status.value,
    vedStatus: (fn) => lyttere.push(fn),
    verdier: () => ({
      variant: form.value,
      start: fra.kode(),
      slutt: status.value ? til.kode() : null,
      avsluttet: status.value || null
    })
  };
}

// ---------------- Siden ----------------

export function visRedigering(app, side, { id, ny, del }) {
  const p = id ? app.slekt.byId.get(id) : null;
  if (ny && (ny.rel === 'far' || ny.rel === 'mor')) ny = { ...ny, kjonn: ny.rel === 'far' ? 'm' : 'k', rel: 'forelder' };
  const til = ny ? app.slekt.byId.get(ny.til) : null;

  const feilside = (tittel, ...innhold) => side.replaceChildren(h('article', { class: 'side-innhold' }, lukkKnapp(app), h('h1', {}, tittel), ...innhold));
  if (id && !p) return feilside('Fant ikke personen');
  if (p && !app.kanRedigere(p)) {
    return feilside('Ingen tilgang',
      h('p', {}, 'Du kan bare redigere din egen karakter og personer du selv har lagt til.'),
      h('a', { class: 'knapp', href: `#/person/${id}` }, 'Tilbake til profilen'));
  }
  if (ny && (!til || !REL_TITTEL[ny.rel])) return feilside('Ugyldig lenke');

  const s = app.slekt;
  const utkastNy = app.nyPersonUtkast();
  const start = p ? { ...p } : { kjonn: ny.kjonn || '' };
  if (ny && ny.rel === 'partner' && !start.kjonn) start.kjonn = til.kjonn === 'm' ? 'k' : til.kjonn === 'k' ? 'm' : '';
  if (ny && ny.rel === 'sosken' && til.etternavn) start.etternavn = til.etternavn;
  if (ny && ny.rel === 'barn' && til.etternavn) start.etternavn = til.etternavn;

  // ----- Personfelter -----
  const felt = {};
  const tekstfelt = (navn, etikett, attrs = {}) => {
    felt[navn] = h('input', { type: 'text', id: `f-${navn}`, value: start[navn] || '', autocomplete: 'off', ...attrs });
    return h('div', { class: 'felt' }, h('label', { for: `f-${navn}` }, etikett), felt[navn]);
  };
  felt.kjonn = valg('f-kjonn', { '': 'Ikke oppgitt', m: 'Mann', k: 'Kvinne', a: 'Annet' }, start.kjonn || '');
  felt.historie = h('textarea', { id: 'f-historie', rows: 8, placeholder: 'Hvem er (eller var) denne personen? Minner, anekdoter, hva de drev med …' }, start.historie || '');
  felt.kilder = h('textarea', { id: 'f-kilder', rows: 3, placeholder: 'Hvor kommer opplysningene fra? F.eks. «Folketellingen 1910 (Digitalarkivet)», «kirkebok for Voss», «bestemor fortalte»' }, start.kilder || '');
  const fodt = datofelt('f-fodt', 'Født', start.fodt);
  // Død: først om personen er død, så når og hvor (det vises bare når krysset er satt)
  const dod = datofelt('f-dod', 'Dødsdato', start.dod, 'f.eks. 2001, 14.03.2001 eller ca. 1950');
  dod.felt.querySelector('label').append(h('span', { class: 'valgfritt' }, ' (hvis kjent)'));
  felt.erDod = h('input', { type: 'checkbox', id: 'f-erdod', checked: !!(start.erDod || start.dod) });
  const erDodBoks = h('div', { class: 'felt avkryssing' }, felt.erDod, h('label', { for: 'f-erdod' }, 'Personen er død'));
  const dodRad = h('div', { class: 'felt-rad dod-rad' }, dod.felt, tekstfelt('dodssted', 'Dødssted'));
  const visDod = () => { dodRad.hidden = !felt.erDod.checked; };
  felt.erDod.addEventListener('change', visDod);
  visDod();

  // Profilbilde
  let nyttBilde = null;
  const forhandsvisning = h('div', { class: 'profil-bilde liten' }, start.bilde ? h('img', { src: start.bilde, alt: '' }) : (p && p.ukjent ? '?' : initialer(p ? p.navn : '?')));
  const bildeInput = h('input', { type: 'file', accept: 'image/*', id: 'f-bilde', class: 'skjult' });
  bildeInput.addEventListener('change', async () => {
    const fil = bildeInput.files[0];
    if (!fil) return;
    try {
      nyttBilde = await skalerBilde(fil, 800, 0.88);
      forhandsvisning.replaceChildren(h('img', { src: URL.createObjectURL(nyttBilde), alt: '' }));
    } catch (e) {
      feilmelding(e);
    }
  });

  const personFelter = [
    h('div', { class: 'rediger-bilde' },
      forhandsvisning,
      h('label', { for: 'f-bilde', class: 'knapp liten' }, start.bilde ? 'Bytt profilbilde' : 'Velg profilbilde'),
      bildeInput),
    h('fieldset', { class: 'gruppe' },
      h('legend', {}, 'Navn'),
      h('div', { class: 'felt-rad' },
        tekstfelt('fornavn', 'Fornavn', { maxlength: 100 }),
        tekstfelt('mellomnavn', 'Mellomnavn', { maxlength: 100 }),
        tekstfelt('etternavn', 'Etternavn', { maxlength: 100 })),
      h('div', { class: 'felt-rad' },
        tekstfelt('fodenavn', 'Født som (etternavn ved fødsel)', { maxlength: 100, placeholder: 'f.eks. pikenavn' }),
        tekstfelt('andreNavn', 'Andre navn', { maxlength: 200, placeholder: 'kallenavn, andre stavemåter' })),
      h('p', { class: 'hint' }, 'La navnet stå tomt hvis dere ikke vet hvem det er. Da vises personen som «Ukjent», og kan fylles inn senere.')),
    h('fieldset', { class: 'gruppe' },
      h('legend', {}, 'Liv'),
      h('div', { class: 'felt-rad' },
        h('div', { class: 'felt' }, h('label', { for: 'f-kjonn' }, 'Kjønn'), felt.kjonn),
        fodt.felt,
        tekstfelt('fodested', 'Fødested')),
      h('div', { class: 'felt-rad' },
        tekstfelt('bosted', 'Bosted')),
      erDodBoks,
      dodRad,
      h('p', { class: 'hint' }, 'Datoer kan være så nøyaktige dere vet: «14.03.1952», «mars 1952», «1952», «ca. 1850», «1880-årene», «1800-tallet», «før 1900», «etter 1850» eller «mellom 1850 og 1860».')),
    tekstfelt('yrke', 'Yrke'),
    tekstfelt('hobbyer', 'Hobbyer og interesser', { placeholder: 'Skill med komma, f.eks. fiske, strikking, fotball' }),
    h('div', { class: 'felt' },
      h('label', { for: 'f-historie' }, 'Historie'), felt.historie,
      h('p', { class: 'hint' }, 'En tom linje gir nytt avsnitt.')),
    h('div', { class: 'felt' }, h('label', { for: 'f-kilder' }, 'Kilder'), felt.kilder)
  ];

  const lesPerson = () => {
    const data = {};
    for (const navn of ['fornavn', 'mellomnavn', 'etternavn', 'fodenavn', 'andreNavn', 'fodested', 'dodssted', 'bosted', 'yrke', 'hobbyer']) data[navn] = felt[navn].value.trim();
    data.kjonn = felt.kjonn.value || null;
    data.historie = felt.historie.value.trim();
    data.kilder = felt.kilder.value.trim();
    data.fodt = fodt.kode();
    // Uten kryss er personen i live: da lagres verken dødsdato eller dødssted
    data.erDod = felt.erDod.checked;
    data.dod = data.erDod ? dod.kode() : null;
    if (!data.erDod) data.dodssted = '';
    return data;
  };

  // ----- Kobling for en ny person -----
  const nyKobling = ny ? lagNyKobling(app, ny, til, utkastNy) : null;

  // ----- Mulige duplikater (bare for nye personer) -----
  const duplikatBoks = h('div', { class: 'duplikat-boks', hidden: true, 'aria-live': 'polite' });
  if (ny) {
    const sjekk = () => {
      const funnet = lignende(app.personer, { ...lesPerson(), id: null }).filter((x) => x.id !== til.id);
      duplikatBoks.hidden = !funnet.length;
      duplikatBoks.replaceChildren(
        h('p', {}, h('strong', {}, 'Finnes personen allerede i treet?'), ' Da er det bedre å koble til den som finnes enn å lage en ny.'),
        h('ul', {}, funnet.map((x) => h('li', {},
          personBrikke(app, x.id),
          h('button', {
            type: 'button', class: 'knapp liten',
            onclick: () => brukEksisterende(x)
          }, 'Bruk denne')))));
    };
    for (const navn of ['fornavn', 'etternavn', 'fodenavn']) felt[navn].addEventListener('input', sjekk);
    fodt.onEndring(sjekk);
    felt.kjonn.addEventListener('change', sjekk);
  }

  async function brukEksisterende(x) {
    try {
      for (const k of nyKobling.kanter(x.id)) {
        const feil = sjekkRelasjon(s, k);
        if (feil) throw new Error(feil);
      }
      await nyKobling.lagre(x.id);
      slippVakt();
      melding(`${x.navn} er koblet til ${til.navn}.`, 'ok');
      await app.lastPersoner();
      app.ga(`#/person/${x.id}`);
    } catch (e) {
      feilmelding(e);
      await app.lastPersoner().catch(() => {});
    }
  }

  // ----- Koblinger for en som finnes -----
  const familie = p ? lagFamilieRedigering(app, p) : null;

  // Bildegalleri (bare for personer som finnes)
  const galleri = p ? lagGalleriRedigering(app, p) : null;

  const lagreKnapp = h('button', { type: 'submit', class: 'knapp primar' }, ny ? 'Legg til' : 'Lagre');
  const skjema = h('form', { class: 'skjema rediger-skjema', novalidate: false },
    ...personFelter,
    nyKobling ? nyKobling.felt : null,
    duplikatBoks,
    familie ? familie.felt : null,
    h('div', { class: 'handlinger' },
      lagreKnapp,
      h('a', { class: 'knapp', href: p ? `#/person/${p.id}` : `#/person/${til.id}` }, 'Avbryt'),
      p && app.kanSlette(p) ? h('button', { type: 'button', class: 'knapp fare', onclick: () => slett() }, 'Slett person') : null));

  // Ulagrede endringer: appen spør før de forkastes (lukk, klikk utenfor, tilbake, lukke fanen)
  const verdier = () => [...skjema.elements]
    .map((el) => (el.type === 'checkbox' || el.type === 'radio' ? el.checked : el.type === 'file' ? el.files.length : el.value))
    .join('\u0001');
  let utgangspunkt = null;
  let ferdig = false;
  app.ulagret = () => !ferdig && skjema.isConnected &&
    (nyttBilde !== null || (familie && familie.harEndringer()) || (utgangspunkt !== null && verdier() !== utgangspunkt));
  // Når appen selv går videre etter lagring eller sletting, skal den ikke spørre
  const slippVakt = () => { ferdig = true; };

  skjema.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!skjema.reportValidity()) return;
    lagreKnapp.disabled = true;
    lagreKnapp.textContent = 'Lagrer …';
    let lagret = null;
    try {
      const data = lesPerson();
      if (p) data.id = p.id;
      if (ny) {
        const feil = nyKobling.sjekk();
        if (feil) throw new Error(feil);
      }
      lagret = await app.api.lagrePerson(data);
      if (nyttBilde) await app.api.lastOppProfilbilde(lagret, nyttBilde);
      if (ny) await nyKobling.lagre(lagret.id);
      if (familie) await familie.lagre();
      slippVakt();
      melding(ny ? `${fulltNavn(lagret) || 'Ukjent person'} er lagt til i treet.` : 'Endringene er lagret.', 'ok');
      await app.lastPersoner();
      app.ga(`#/person/${lagret.id}`);
    } catch (err) {
      feilmelding(err);
      lagreKnapp.disabled = false;
      lagreKnapp.textContent = ny ? 'Legg til' : 'Lagre';
      if (lagret) {
        // Personen ble lagret, men ikke alle koblingene: vis det som faktisk ligger lagret
        slippVakt();
        await app.lastPersoner().catch(() => {});
        app.ga(`#/person/${lagret.id}`);
      }
    }
  });

  async function slett() {
    const fra = app.meg.personId && app.meg.personId !== p.id ? app.meg.personId : null;
    const borte = fra ? frakobletVed(s, p.id, fra).map((x) => s.byId.get(x).navn) : [];
    let tekst = `Slette ${p.navn} fra treet?`;
    if (borte.length) {
      tekst += `\n\n${borte.length === 1 ? 'Denne personen' : `Disse ${borte.length} personene`} henger bare sammen med deg gjennom ${p.kortnavn}, og forsvinner fra treet ditt så lenge ${p.kortnavn} er slettet:\n${borte.slice(0, 12).join(', ')}${borte.length > 12 ? ' …' : ''}`;
    }
    tekst += '\n\nDu kan angre etterpå.';
    if (!confirm(tekst)) return;
    try {
      await app.api.slettPerson(p.id);
      slippVakt();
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

  const tittel = ny
    ? `${REL_TITTEL[ny.rel]} til ${til.navn}`
    : (p.id === app.meg.personId ? 'Rediger min profil' : (p.ukjent ? 'Fyll inn ukjent person' : `Rediger ${p.navn}`));
  side.replaceChildren(h('article', { class: 'side-innhold rediger' },
    lukkKnapp(app),
    h('h1', {}, tittel),
    skjema,
    galleri));
  utgangspunkt = verdier();
  if (del === 'familie' && familie) familie.felt.scrollIntoView({ block: 'start' });
  else felt.fornavn.focus();
}

// ---------------- Ny person: hvordan hen kobles til ----------------

function lagNyKobling(app, ny, til, utkastNy) {
  const s = app.slekt;
  const kan = (type, fra, tilId) => app.kanEndreRelasjon(type, fra, tilId, utkastNy);
  const forelderValg = valg('k-variant', FORELDERTYPER, 'biologisk');
  const usikker = h('input', { type: 'checkbox', id: 'k-usikker' });
  const usikkerBoks = h('div', { class: 'felt avkryssing' }, usikker, h('label', { for: 'k-usikker' }, 'Vi er ikke sikre på denne koblingen'));
  const kant = (type, fra, tilId, ekstra = {}) => ({ type, fra, til: tilId, sikkerhet: usikker.checked ? 'usikker' : 'sikker', ...ekstra });
  let innhold = [];
  let kanter = () => [];
  let ekstraLagring = async () => {};

  if (ny.rel === 'barn') {
    // Den andre forelderen: nåværende partner først, så andre man har barn med
    const kandidater = [...new Set([
      ...s.partnere(til.id).filter((q) => !(s.partnerKant(til.id, q) || {}).avsluttet),
      ...s.medforeldre(til.id),
      ...s.partnere(til.id)
    ])].filter((q) => kan('forelder', q, utkastNy.id) ||
      (til.id === app.meg.personId && s.partnerKant(q, til.id)));
    const annen = h('select', { id: 'k-annen' },
      kandidater.map((q) => h('option', { value: q }, s.byId.get(q).navn)),
      h('option', { value: '' }, '— Ingen / ukjent —'));
    innhold = [
      h('div', { class: 'felt-rad' },
        h('div', { class: 'felt' }, h('label', { for: 'k-annen' }, 'Den andre forelderen'), annen),
        h('div', { class: 'felt' }, h('label', { for: 'k-variant' }, 'Type'), forelderValg)),
      kandidater.length ? null : h('p', { class: 'hint' }, `${til.kortnavn} har ingen partner i treet. Legg til partneren først hvis barnet har en kjent andre forelder.`)
    ];
    kanter = (nyId) => [
      kant('forelder', til.id, nyId, { variant: forelderValg.value }),
      annen.value ? kant('forelder', annen.value, nyId, { variant: forelderValg.value }) : null
    ].filter(Boolean);
  } else if (ny.rel === 'partner') {
    const forhold = partnerFelter('k');
    innhold = [forhold.rad];
    kanter = (nyId) => [kant('partner', til.id, nyId, forhold.verdier())];
  } else if (ny.rel === 'forelder') {
    // Er det allerede én forelder, er de to kanskje partnere
    const andre = s.foreldre(til.id);
    const partnerMed = andre.length === 1 && kan('partner', utkastNy.id, andre[0])
      ? h('input', { type: 'checkbox', id: 'k-partner', checked: true }) : null;
    let forhold = null;
    let partnerDel = null;
    if (partnerMed) {
      // «Er partner med …» så lenge de er sammen, «Var partner med …» når status sier at det er slutt
      const annenNavn = s.byId.get(andre[0]).navn;
      const etikett = h('label', { for: 'k-partner' });
      forhold = partnerFelter('k', { variant: 'partner' });
      const detaljer = h('div', { class: 'partner-detaljer' }, forhold.rad);
      const oppdater = () => {
        etikett.textContent = `${forhold.avsluttet() ? 'Var' : 'Er'} partner med ${annenNavn}`;
        detaljer.hidden = !partnerMed.checked;
      };
      forhold.vedStatus(oppdater);
      partnerMed.addEventListener('change', oppdater);
      oppdater();
      partnerDel = [h('div', { class: 'felt avkryssing' }, partnerMed, etikett), detaljer];
    }
    innhold = [
      h('div', { class: 'felt-rad' }, h('div', { class: 'felt' }, h('label', { for: 'k-variant' }, 'Type forelder'), forelderValg)),
      ...(partnerDel || [])
    ];
    kanter = (nyId) => [
      kant('forelder', nyId, til.id, { variant: forelderValg.value }),
      partnerMed && partnerMed.checked
        ? { type: 'partner', fra: andre[0], til: nyId, sikkerhet: 'sikker', ...forhold.verdier() } : null
    ].filter(Boolean);
  } else if (ny.rel === 'sosken') {
    const foreldre = s.foreldre(til.id);
    const bokser = foreldre.filter((f) => kan('forelder', f, utkastNy.id)).map((f) => {
      const boks = h('input', { type: 'checkbox', id: `k-f-${f}`, checked: true, value: f });
      return [boks, h('div', { class: 'felt avkryssing' }, boks, h('label', { for: `k-f-${f}` }, `Samme ${s.byId.get(f).kjonn === 'm' ? 'far' : s.byId.get(f).kjonn === 'k' ? 'mor' : 'forelder'}: ${s.byId.get(f).navn}`))];
    });
    innhold = foreldre.length
      ? [h('p', { class: 'hint' }, 'Fjern et kryss for halvsøsken.'), ...bokser.map(([, e]) => e),
        h('div', { class: 'felt-rad' }, h('div', { class: 'felt' }, h('label', { for: 'k-variant' }, 'Type'), forelderValg))]
      : [h('p', {}, `Foreldrene til ${til.navn} er ikke lagt inn. Vi lager en ukjent forelder som binder søsknene sammen, og den kan fylles inn senere.`)];
    kanter = (nyId) => bokser.filter(([b]) => b.checked).map(([b]) => kant('forelder', b.value, nyId, { variant: forelderValg.value }));
    if (!foreldre.length) {
      ekstraLagring = async (nyId) => {
        const ukjent = await app.api.lagrePerson({ erDod: false });
        await app.api.lagreRelasjon(kant('forelder', ukjent.id, til.id, { variant: 'biologisk' }));
        await app.api.lagreRelasjon(kant('forelder', ukjent.id, nyId, { variant: 'biologisk' }));
      };
    }
  }

  return {
    felt: h('fieldset', { class: 'gruppe kobling' },
      h('legend', {}, `Kobling til ${til.navn}`),
      ...innhold.filter(Boolean),
      ny.rel === 'partner' ? null : usikkerBoks),
    kanter,
    sjekk() {
      const ut = kanter('__ny__');
      if (ny.rel === 'sosken' && s.foreldre(til.id).length && !ut.length) return 'Velg minst én felles forelder.';
      return null;
    },
    async lagre(nyId) {
      for (const k of kanter(nyId)) await app.api.lagreRelasjon(k);
      await ekstraLagring(nyId);
    }
  };
}

// ---------------- Koblinger for en som finnes ----------------

export function lagFamilieRedigering(app, p, { medTittel = true } = {}) {
  const s = app.slekt;
  const fjernet = new Set();
  const endret = new Map();
  const nye = [];
  const boks = h('div', {});
  const felt = medTittel
    ? h('fieldset', { class: 'gruppe familie-rediger', id: 'familie' }, h('legend', {}, 'Familie og koblinger'), boks)
    : h('div', { class: 'familie-rediger', id: 'familie' }, boks);
  // Søsken henger sammen gjennom felles foreldre (også en ukjent forelder)
  const nyeSosken = [];

  const kanEndre = (k) => app.kanEndreRelasjon(k.type, k.fra, k.til);
  const naa = (k) => ({ ...k, ...(endret.get(k.id) || {}) });
  const sett = (k, felt, verdi) => {
    if (k.ny) k[felt] = verdi;
    else endret.set(k.id, { ...(endret.get(k.id) || {}), [felt]: verdi });
  };

  function rad(k, annenId) {
    const v = naa(k);
    const lov = kanEndre(k);
    const deaktivert = !lov || undefined;
    const kontroller = [];
    if (k.type === 'forelder') {
      const sel = valg(`r-${k.id}-v`, FORELDERTYPER, v.variant, { disabled: deaktivert, 'aria-label': 'Type' });
      sel.addEventListener('change', () => sett(k, 'variant', sel.value));
      kontroller.push(sel);
    } else {
      const form = valg(`r-${k.id}-v`, PARTNERFORMER, v.variant, { disabled: deaktivert, 'aria-label': 'Forhold' });
      form.addEventListener('change', () => sett(k, 'variant', form.value));
      const av = valg(`r-${k.id}-a`, { '': 'Fortsatt sammen', ...AVSLUTNING }, v.avsluttet || '', { disabled: deaktivert, 'aria-label': 'Status' });
      const fra = datofelt(`r-${k.id}-s`, 'Fra', v.start, 'år');
      const tilDato = datofelt(`r-${k.id}-e`, 'Til', v.slutt, 'år');
      for (const [d, navn] of [[fra, 'start'], [tilDato, 'slutt']]) {
        d.input.disabled = !lov;
        d.onEndring(() => sett(k, navn, d.kode()));
        d.input.addEventListener('blur', () => sett(k, navn, d.kode()));
      }
      // «Til» gir bare mening når forholdet er avsluttet
      tilDato.felt.hidden = !v.avsluttet && !v.slutt;
      av.addEventListener('change', () => {
        sett(k, 'avsluttet', av.value || null);
        tilDato.felt.hidden = !av.value;
        sett(k, 'slutt', av.value ? tilDato.kode() : null);
      });
      kontroller.push(form, av, h('div', { class: 'dato-par' }, fra.felt, tilDato.felt));
    }
    const usikker = h('input', { type: 'checkbox', id: `r-${k.id}-u`, checked: v.sikkerhet === 'usikker', disabled: deaktivert });
    usikker.addEventListener('change', () => sett(k, 'sikkerhet', usikker.checked ? 'usikker' : 'sikker'));
    const kilde = h('input', { type: 'text', id: `r-${k.id}-k`, value: v.kilde || '', placeholder: 'Kilde', 'aria-label': 'Kilde', disabled: deaktivert });
    kilde.addEventListener('input', () => sett(k, 'kilde', kilde.value.trim() || null));
    return h('li', { class: `kobling-rad${fjernet.has(k.id) ? ' fjernet' : ''}` },
      h('div', { class: 'kobling-hvem' }, personBrikke(app, annenId)),
      h('div', { class: 'kobling-kontroller' },
        ...kontroller,
        h('label', { class: 'liten-avkryssing' }, usikker, 'Usikker'),
        kilde),
      lov ? h('button', {
        type: 'button', class: 'knapp liten fare',
        onclick: () => {
          if (k.ny) nye.splice(nye.indexOf(k), 1);
          else if (fjernet.has(k.id)) fjernet.delete(k.id);
          else fjernet.add(k.id);
          tegn();
        }
      }, fjernet.has(k.id) ? 'Angre' : 'Fjern') : h('span', { class: 'hint' }, 'Bare admin eller de det gjelder kan endre'));
  }

  function leggTilRad(type, retning, tittel) {
    const utelat = new Set([p.id]);
    const sel = personVelger(app, `ny-${retning}`, utelat, `— ${tittel} —`);
    const variant = type === 'forelder' ? valg(`ny-${retning}-v`, FORELDERTYPER, 'biologisk', { 'aria-label': 'Type' }) : null;
    return h('div', { class: 'legg-til-finnes' }, sel, variant, h('button', {
      type: 'button', class: 'knapp liten',
      onclick: () => {
        if (!sel.value) return;
        const k = { id: `ny-${Date.now()}-${nye.length}`, ny: true, type, sikkerhet: 'sikker' };
        if (retning === 'forelder') Object.assign(k, { fra: sel.value, til: p.id, variant: variant.value });
        else if (retning === 'barn') Object.assign(k, { fra: p.id, til: sel.value, variant: variant.value });
        else Object.assign(k, { fra: p.id, til: sel.value, variant: 'partner' });
        if (!kanEndre(k)) {
          feilmelding(new Error('Du har ikke lov til å lage denne koblingen. Du kan koble sammen personer du selv kan redigere.'));
          return;
        }
        const feil = sjekkRelasjon(s, k) || (nye.some((x) => x.type === k.type && x.fra === k.fra && x.til === k.til) ? 'Den koblingen er allerede lagt til.' : null);
        if (feil) {
          feilmelding(new Error(feil));
          return;
        }
        nye.push(k);
        tegn();
      }
    }, 'Legg til'));
  }

  function tegn() {
    const foreldre = [...s.foreldreKanter(p.id), ...nye.filter((k) => k.type === 'forelder' && k.til === p.id)];
    const partnere = [...s.partnerKanter(p.id), ...nye.filter((k) => k.type === 'partner')];
    const barn = [...s.barneKanter(p.id), ...nye.filter((k) => k.type === 'forelder' && k.fra === p.id)];
    const annen = (k) => (k.fra === p.id ? k.til : k.fra);
    const liste = (kanter) => (kanter.length ? h('ul', { class: 'kobling-liste' }, kanter.map((k) => rad(k, annen(k)))) : h('p', { class: 'dempet' }, 'Ingen.'));
    boks.replaceChildren(
      h('p', { class: 'hint' }, 'Endringene her lagres når du trykker «Lagre». En person kan ha flere partnere, og barn med flere. Adoptivforeldre vises i treet i stedet for biologiske.'),
      h('h3', {}, 'Foreldre'), liste(foreldre), leggTilRad('forelder', 'forelder', 'Legg til en forelder som finnes'),
      h('h3', {}, 'Partnere'), liste(partnere), leggTilRad('partner', 'partner', 'Legg til en partner som finnes'),
      h('h3', {}, 'Barn'), liste(barn), leggTilRad('forelder', 'barn', 'Legg til et barn som finnes'),
      h('h3', {}, 'Søsken'), soskenListe(), soskenRad());
  }

  // ----- Søsken -----
  const rolle = (f) => {
    const k = s.byId.get(f).kjonn;
    return k === 'm' ? 'far' : k === 'k' ? 'mor' : 'forelder';
  };
  const navnPaa = (id) => s.byId.get(id).navn;
  const variantFor = (f, barn) => (s.kant(f, barn) || {}).variant || 'biologisk';

  function soskenListe() {
    const naa = s.sosken(p.id);
    const rader = naa.map((x) => {
      const felles = s.foreldre(x).filter((f) => s.foreldre(p.id).includes(f));
      return h('li', { class: 'kobling-rad sosken-rad' },
        h('div', { class: 'kobling-hvem' }, personBrikke(app, x)),
        h('p', { class: 'hint' }, felles.length ? `Gjennom ${felles.map(navnPaa).join(' og ')}` : ''));
    });
    for (const n of nyeSosken) {
      rader.push(h('li', { class: 'kobling-rad sosken-rad ny' },
        h('div', { class: 'kobling-hvem' }, personBrikke(app, n.x)),
        h('p', { class: 'hint' }, `Ny: ${n.tekst}`),
        h('button', {
          type: 'button', class: 'knapp liten fare',
          onclick: () => { nyeSosken.splice(nyeSosken.indexOf(n), 1); tegn(); }
        }, 'Fjern')));
    }
    return h('div', {},
      rader.length ? h('ul', { class: 'kobling-liste' }, rader) : h('p', { class: 'dempet' }, 'Ingen.'),
      naa.length ? h('p', { class: 'hint' }, 'Søsken henger sammen gjennom foreldrene. Et søsken fjernes ved å fjerne forelderkoblingen på siden til søskenet.') : null);
  }

  /** Hvordan et søsken kan kobles: til mine foreldre, til deres foreldre, eller via en ukjent felles forelder */
  function soskenValg(x) {
    const mine = s.foreldre(p.id);
    const deres = s.foreldre(x);
    const ut = [];
    if (mine.length) {
      if (mine.length === 2) ut.push({ verdi: 'mine', tekst: `Helsøsken: samme ${rolle(mine[0])} og ${rolle(mine[1])}`, kanter: mine.map((f) => [f, x, variantFor(f, p.id)]) });
      for (const f of mine) ut.push({ verdi: `mine:${f}`, tekst: `${mine.length === 2 ? 'Halvsøsken: ' : ''}samme ${rolle(f)} (${navnPaa(f)})`, kanter: [[f, x, variantFor(f, p.id)]] });
    } else if (deres.length) {
      if (deres.length === 2) ut.push({ verdi: 'deres', tekst: `Helsøsken: samme foreldre som ${s.byId.get(x).kortnavn}`, kanter: deres.map((f) => [f, p.id, variantFor(f, x)]) });
      for (const f of deres) ut.push({ verdi: `deres:${f}`, tekst: `${deres.length === 2 ? 'Halvsøsken: ' : ''}samme ${rolle(f)} (${navnPaa(f)})`, kanter: [[f, p.id, variantFor(f, x)]] });
    } else {
      ut.push({ verdi: 'ukjent', tekst: 'Felles forelder er ikke lagt inn (lages som «Ukjent»)', kanter: [], ukjent: true });
    }
    return ut;
  }

  function soskenRad() {
    const utelat = new Set([p.id, ...s.sosken(p.id), ...nyeSosken.map((n) => n.x), ...s.foreldre(p.id), ...s.barn(p.id), ...s.partnere(p.id)]);
    const sel = personVelger(app, 'ny-sosken', utelat, '— Legg til et søsken som finnes —');
    const type = h('select', { id: 'ny-sosken-type', 'aria-label': 'Hvordan de er søsken', hidden: true });
    sel.addEventListener('change', () => {
      type.hidden = !sel.value;
      type.replaceChildren(...(sel.value ? soskenValg(sel.value) : []).map((v) => h('option', { value: v.verdi }, v.tekst)));
    });
    return h('div', { class: 'legg-til-finnes' }, sel, type, h('button', {
      type: 'button', class: 'knapp liten',
      onclick: () => {
        if (!sel.value) return;
        const x = sel.value;
        const v = soskenValg(x).find((a) => a.verdi === type.value);
        if (!v) return;
        const utkast = app.nyPersonUtkast();
        const kanter = v.kanter.map(([fra, til, variant]) => ({ type: 'forelder', fra, til, variant, sikkerhet: 'sikker' }));
        const lov = v.ukjent
          ? app.kanEndreRelasjon('forelder', utkast.id, p.id, utkast) && app.kanEndreRelasjon('forelder', utkast.id, x, utkast)
          : kanter.every((k) => app.kanEndreRelasjon(k.type, k.fra, k.til));
        if (!lov) {
          feilmelding(new Error('Du har ikke lov til å lage denne koblingen. Du kan koble sammen personer du selv kan redigere.'));
          return;
        }
        const feil = kanter.map((k) => sjekkRelasjon(s, k)).find(Boolean);
        if (feil) {
          feilmelding(new Error(feil));
          return;
        }
        nyeSosken.push({ x, tekst: v.tekst.replace(/^./, (c) => c.toLowerCase()), kanter, ukjent: !!v.ukjent });
        tegn();
      }
    }, 'Legg til'));
  }
  tegn();

  /** Koblinger der noe faktisk er endret (skriver man seg tilbake til det som sto, teller det ikke) */
  function endredeKoblinger() {
    return [...endret].filter(([id, endring]) => {
      if (fjernet.has(id)) return false;
      const gammel = s.relasjoner.find((k) => k.id === id);
      return gammel && Object.entries(endring).some(([f, v]) => (gammel[f] ?? null) !== (v ?? null));
    });
  }

  return {
    felt,
    // Fjernet, lagt til eller endret (status, forhold, år, kilde …) på en kobling som finnes
    harEndringer: () => fjernet.size > 0 || nye.length > 0 || nyeSosken.length > 0 || endredeKoblinger().length > 0,
    async lagre() {
      for (const id of fjernet) await app.api.slettRelasjon(id);
      for (const [id, endring] of endredeKoblinger()) await app.api.lagreRelasjon({ id, ...endring });
      for (const k of nye) {
        const { id: _id, ny: _ny, ...rest } = k;
        await app.api.lagreRelasjon(rest);
      }
      for (const n of nyeSosken) {
        if (n.ukjent) {
          const ukjent = await app.api.lagrePerson({ erDod: false });
          await app.api.lagreRelasjon({ type: 'forelder', fra: ukjent.id, til: p.id, variant: 'biologisk', sikkerhet: 'sikker' });
          await app.api.lagreRelasjon({ type: 'forelder', fra: ukjent.id, til: n.x, variant: 'biologisk', sikkerhet: 'sikker' });
        } else {
          for (const k of n.kanter) await app.api.lagreRelasjon(k);
        }
      }
    }
  };
}

// ---------------- Bildegalleri ----------------

export function lagGalleriRedigering(app, p, { medTittel = true } = {}) {
  const rutenett = h('div', { class: 'galleri-rutenett' });
  const tekst = h('input', { type: 'text', id: 'g-tekst', placeholder: 'Bildetekst (valgfritt)' });
  const filer = h('input', { type: 'file', accept: 'image/*', multiple: true, id: 'g-filer', class: 'skjult' });
  const status = h('p', { class: 'hint' });

  async function last() {
    const bilder = await app.api.hentBilder(p.id);
    rutenett.replaceChildren(...bilder.map((b) => h('figure', { class: 'galleri-bilde' },
      h('img', { src: b.url, alt: b.tekst || '' }),
      b.tekst ? h('figcaption', {}, b.tekst) : null,
      h('button', {
        type: 'button', class: 'slett-bilde', 'aria-label': 'Slett bildet',
        onclick: async () => {
          if (!confirm('Slette dette bildet?')) return;
          try {
            await app.api.slettBilde(b);
            await last();
          } catch (e) {
            feilmelding(e);
          }
        }
      }, '×'))));
    if (!bilder.length) rutenett.replaceChildren(h('p', { class: 'dempet' }, 'Ingen bilder ennå.'));
  }

  filer.addEventListener('change', async () => {
    const valgt = [...filer.files];
    if (!valgt.length) return;
    try {
      for (let i = 0; i < valgt.length; i++) {
        status.textContent = `Laster opp ${i + 1} av ${valgt.length} …`;
        const blob = await skalerBilde(valgt[i]);
        await app.api.leggTilBilde(p.id, blob, tekst.value.trim());
      }
      tekst.value = '';
      status.textContent = '';
      melding('Bildene er lastet opp.', 'ok');
      await last();
    } catch (e) {
      status.textContent = '';
      feilmelding(e);
    } finally {
      filer.value = '';
    }
  });

  last().catch(feilmelding);
  return h('section', { class: 'galleri rediger-galleri' },
    medTittel ? h('h2', {}, 'Bildegalleri') : null,
    rutenett,
    h('div', { class: 'galleri-last-opp' }, tekst, h('label', { for: 'g-filer', class: 'knapp' }, 'Last opp bilder'), filer),
    status);
}
