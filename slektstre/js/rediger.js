// Skjema for å redigere en karakter eller legge til en ny person.
import { h, initialer, skalerBilde, feilmelding, melding } from './hjelp.js';
import { lukkKnapp } from './profil.js';

const REL_TITTEL = {
  barn: 'Legg til barn',
  partner: 'Legg til partner',
  far: 'Legg til far',
  mor: 'Legg til mor',
  sosken: 'Legg til søsken'
};

export function visRedigering(app, side, { id, ny }) {
  const p = id ? app.slekt.byId.get(id) : null;
  const til = ny ? app.slekt.byId.get(ny.til) : null;

  if (id && !p) {
    side.replaceChildren(h('article', { class: 'side-innhold' }, lukkKnapp(app), h('h1', {}, 'Fant ikke personen')));
    return;
  }
  if (p && !app.kanRedigere(p)) {
    side.replaceChildren(h('article', { class: 'side-innhold' }, lukkKnapp(app),
      h('h1', {}, 'Ingen tilgang'),
      h('p', {}, 'Du kan bare redigere din egen karakter og personer du selv har lagt til.'),
      h('a', { class: 'knapp', href: `#/person/${id}` }, 'Tilbake til profilen')));
    return;
  }
  if (ny && (!til || !REL_TITTEL[ny.rel])) {
    side.replaceChildren(h('article', { class: 'side-innhold' }, lukkKnapp(app), h('h1', {}, 'Ugyldig lenke')));
    return;
  }

  // Startverdier
  const start = p ? { ...p } : { navn: '', kjonn: '', far: null, mor: null, partner: null };
  let fellesMed = null;
  if (ny) {
    if (ny.rel === 'barn') {
      start[til.kjonn === 'k' ? 'mor' : 'far'] = til.id;
      fellesMed = app.slekt.partnere(til.id)[0] || null;
    } else if (ny.rel === 'partner') {
      start.partner = til.id;
      start.kjonn = til.kjonn === 'm' ? 'k' : til.kjonn === 'k' ? 'm' : '';
    } else if (ny.rel === 'far') {
      start.kjonn = 'm';
    } else if (ny.rel === 'mor') {
      start.kjonn = 'k';
    } else if (ny.rel === 'sosken') {
      start.far = til.far;
      start.mor = til.mor;
    }
  }

  // ----- Felter -----
  const felt = {};
  const tekstfelt = (navn, etikett, attrs = {}) => {
    felt[navn] = h('input', { type: 'text', id: `f-${navn}`, name: navn, value: start[navn] || '', ...attrs });
    return h('div', { class: 'felt' }, h('label', { for: `f-${navn}` }, etikett), felt[navn]);
  };

  felt.kjonn = h('select', { id: 'f-kjonn' },
    h('option', { value: '' }, 'Ikke oppgitt'),
    h('option', { value: 'm', selected: start.kjonn === 'm' }, 'Mann'),
    h('option', { value: 'k', selected: start.kjonn === 'k' }, 'Kvinne'));

  felt.historie = h('textarea', { id: 'f-historie', rows: 9, placeholder: 'Hvem er (eller var) denne personen? Minner, anekdoter, hva de drev med …' }, start.historie || '');

  // Profilbilde
  let nyttBilde = null;
  const forhandsvisning = h('div', { class: 'profil-bilde liten' }, start.bilde ? h('img', { src: start.bilde, alt: '' }) : initialer(start.navn || '?'));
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

  // Foreldre og partner (bare admin kan endre på eksisterende personer)
  const andre = app.personer.filter((x) => !p || x.id !== p.id).sort((a, b) => a.navn.localeCompare(b.navn, 'no'));
  const velger = (navn, etikett, verdi) => {
    felt[navn] = h('select', { id: `f-${navn}` },
      h('option', { value: '' }, '— Ingen / ukjent —'),
      andre.map((x) => h('option', { value: x.id, selected: x.id === verdi }, x.navn)));
    return h('div', { class: 'felt' }, h('label', { for: `f-${navn}` }, etikett), felt[navn]);
  };
  const adminRelasjoner = app.erAdmin();

  let fellesBoks = null;
  if (fellesMed && !adminRelasjoner) {
    const partner = app.slekt.byId.get(fellesMed);
    felt.felles = h('input', { type: 'checkbox', id: 'f-felles', checked: true });
    fellesBoks = h('div', { class: 'felt avkryssing' }, felt.felles, h('label', { for: 'f-felles' }, `Felles barn med ${partner.navn}`));
  } else if (fellesMed && adminRelasjoner) {
    const partner = app.slekt.byId.get(fellesMed);
    const ledig = start.far ? 'mor' : 'far';
    if (!start[ledig] && partner) start[ledig] = partner.id;
  }

  // Bildegalleri (bare for personer som finnes)
  const galleri = p ? lagGalleriRedigering(app, p) : null;

  const lagreKnapp = h('button', { type: 'submit', class: 'knapp primar' }, ny ? 'Legg til' : 'Lagre');
  const skjema = h('form', { class: 'skjema rediger-skjema' },
    h('div', { class: 'rediger-bilde' },
      forhandsvisning,
      h('label', { for: 'f-bilde', class: 'knapp liten' }, start.bilde ? 'Bytt profilbilde' : 'Velg profilbilde'),
      bildeInput),
    tekstfelt('navn', 'Navn', { required: true, maxlength: 200, autocomplete: 'off' }),
    h('div', { class: 'felt-rad' },
      h('div', { class: 'felt' }, h('label', { for: 'f-kjonn' }, 'Kjønn'), felt.kjonn),
      tekstfelt('fodt', 'Født', { placeholder: 'f.eks. 1952 eller 14.03.1952' }),
      tekstfelt('dod', 'Død', { placeholder: 'tom hvis personen lever' })),
    h('div', { class: 'felt-rad' },
      tekstfelt('fodested', 'Fødested'),
      tekstfelt('bosted', 'Bosted')),
    tekstfelt('yrke', 'Yrke'),
    tekstfelt('hobbyer', 'Hobbyer og interesser', { placeholder: 'Skill med komma, f.eks. fiske, strikking, fotball' }),
    h('div', { class: 'felt' },
      h('label', { for: 'f-historie' }, 'Historie'), felt.historie,
      h('p', { class: 'hint' }, 'En tom linje gir nytt avsnitt.')),
    fellesBoks,
    adminRelasjoner ? h('fieldset', { class: 'relasjoner' },
      h('legend', {}, 'Familie (bare admin)'),
      h('div', { class: 'felt-rad' },
        velger('far', 'Far', start.far),
        velger('mor', 'Mor', start.mor),
        velger('partner', 'Partner', start.partner))) : null,
    h('div', { class: 'handlinger' },
      lagreKnapp,
      h('a', { class: 'knapp', href: p ? `#/person/${p.id}` : `#/person/${til.id}` }, 'Avbryt'),
      p && app.kanSlette(p) ? h('button', { type: 'button', class: 'knapp fare', onclick: () => slett() }, 'Slett person') : null));

  skjema.addEventListener('submit', async (e) => {
    e.preventDefault();
    lagreKnapp.disabled = true;
    lagreKnapp.textContent = 'Lagrer …';
    try {
      const data = {};
      for (const navn of ['navn', 'fodt', 'dod', 'fodested', 'bosted', 'yrke', 'hobbyer']) data[navn] = felt[navn].value.trim();
      data.kjonn = felt.kjonn.value;
      data.historie = felt.historie.value.trim();
      if (adminRelasjoner) {
        for (const navn of ['far', 'mor', 'partner']) data[navn] = felt[navn].value || null;
      } else if (ny) {
        data.far = start.far || null;
        data.mor = start.mor || null;
        data.partner = start.partner || null;
        if (felt.felles && felt.felles.checked) {
          const ledig = data.far ? 'mor' : 'far';
          data[ledig] = fellesMed;
        }
      }
      if (p) data.id = p.id;

      const lagret = await app.api.lagrePerson(data);
      if (nyttBilde) await app.api.lastOppProfilbilde(lagret, nyttBilde);
      if (ny && (ny.rel === 'far' || ny.rel === 'mor')) {
        await app.api.lagrePerson({ id: til.id, [ny.rel]: lagret.id });
      }
      melding(ny ? `${lagret.navn} er lagt til i treet.` : 'Endringene er lagret.', 'ok');
      await app.lastPersoner();
      app.ga(`#/person/${lagret.id}`);
    } catch (err) {
      feilmelding(err);
      lagreKnapp.disabled = false;
      lagreKnapp.textContent = ny ? 'Legg til' : 'Lagre';
    }
  });

  async function slett() {
    if (!confirm(`Slette ${p.navn} fra treet? Dette kan ikke angres.`)) return;
    try {
      await app.api.slettPerson(p.id);
      melding(`${p.navn} er slettet.`, 'ok');
      await app.lastPersoner();
      app.ga(app.treRute());
    } catch (err) {
      feilmelding(err);
    }
  }

  const tittel = ny ? `${REL_TITTEL[ny.rel]} til ${til.navn}` : (p.id === app.meg.personId ? 'Rediger min profil' : `Rediger ${p.navn}`);
  side.replaceChildren(h('article', { class: 'side-innhold rediger' },
    lukkKnapp(app),
    h('h1', {}, tittel),
    skjema,
    galleri));
  felt.navn.focus();
}

function lagGalleriRedigering(app, p) {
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
    h('h2', {}, 'Bildegalleri'),
    rutenett,
    h('div', { class: 'galleri-last-opp' }, tekst, h('label', { for: 'g-filer', class: 'knapp' }, 'Last opp bilder'), filer),
    status);
}
