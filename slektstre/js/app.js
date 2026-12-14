// Hovedfilen: innlogging, ruting mellom sider og tegning av treet.
import { lagApi } from './api.js';
import { byggSlekt, relasjon, FARGER, TYPENAVN } from './relasjoner.js';
import { Tre } from './tre.js';
import { $, h, initialer, feilmelding, melding } from './hjelp.js';
import { visInnlogging, visIngenTilgang } from './innlogging.js';
import { visProfil } from './profil.js';
import { visRedigering } from './rediger.js';
import { visAdmin } from './admin.js';

const INVITASJON = 'slekt.invitasjon';

const app = {
  api: null,
  bruker: null,
  meg: null,
  personer: [],
  slekt: null,
  tre: null,
  treRot: null,
  tegnetRot: null,
  tegnetVersjon: -1,
  versjon: 0,

  erAdmin() {
    return this.meg && this.meg.rolle === 'admin';
  },

  /** Samme regler som i databasen (kan_redigere) */
  kanRedigere(p) {
    if (!p || !this.meg) return false;
    return this.erAdmin() || p.brukerId === this.meg.brukerId ||
      (!p.brukerId && p.opprettetAv === this.meg.brukerId);
  },

  kanSlette(p) {
    if (!p || !this.meg || p.brukerId === this.meg.brukerId) return false;
    return this.erAdmin() || (!p.brukerId && p.opprettetAv === this.meg.brukerId);
  },

  /** Hvordan personen er i slekt med den som er logget inn (eller treets utgangspunkt) */
  relasjonTilMeg(id) {
    const fra = this.meg.personId || this.treRot;
    if (!fra || !this.slekt.byId.has(fra)) return { tekst: '', type: 'ukjent' };
    return relasjon(this.slekt, fra, id);
  },

  ga(rute) {
    if (location.hash === rute) ruter();
    else location.hash = rute;
  },

  treRute() {
    return this.treRot && this.treRot !== this.meg.personId ? `#/tre/${this.treRot}` : '#/';
  },

  /** Setter personen i midten av treet (og lukker en åpen side) */
  settIMidten(id) {
    if (id === this.treRot && this.tre) this.tre.fokuser(id);
    this.ga(id === this.meg.personId ? '#/' : `#/tre/${id}`);
  },

  async lastPersoner() {
    this.personer = await this.api.hentPersoner();
    this.slekt = byggSlekt(this.personer);
    this.versjon++;
    oppdaterSokeliste();
  },

  async lastPaaNytt() {
    await this.lastPersoner();
    this.meg = await this.api.hentMeg();
    ruter();
  }
};

// ---------- Oppstart ----------

async function start() {
  // Invitasjonskode fra lenken (?invitasjon=...) huskes til etter innlogging
  const params = new URLSearchParams(location.search);
  if (params.get('invitasjon')) {
    localStorage.setItem(INVITASJON, params.get('invitasjon'));
    params.delete('invitasjon');
    const sok = params.toString();
    history.replaceState(null, '', location.pathname + (sok ? '?' + sok : '') + location.hash);
  }

  try {
    app.api = await lagApi();
  } catch (e) {
    $('#laster').textContent = e.message;
    return;
  }
  $('#demoMerke').hidden = !app.api.erDemo;
  app.api.paaInnloggingEndret(() => oppfrisk());
  koblGrensesnitt();
  await oppfrisk();
}

let oppfrisker = null;
function oppfrisk() {
  // Unngå at flere oppfriskinger går samtidig
  if (!oppfrisker) oppfrisker = gjorOppfrisk().finally(() => { oppfrisker = null; });
  return oppfrisker;
}

async function gjorOppfrisk() {
  try {
    app.bruker = await app.api.hentBruker();
    if (!app.bruker) {
      visKunInnlogging(true);
      const kode = localStorage.getItem(INVITASJON);
      const invitasjon = kode ? await app.api.lesInvitasjon(kode).catch(() => null) : null;
      visInnlogging(app, $('#innlogging'), { invitasjon, onFerdig: oppfrisk });
      return;
    }

    let nyKarakter = null;
    const kode = localStorage.getItem(INVITASJON);
    if (kode) {
      try {
        nyKarakter = await app.api.brukInvitasjon(kode);
      } catch (e) {
        feilmelding(e);
      } finally {
        localStorage.removeItem(INVITASJON);
      }
    }

    app.meg = await app.api.hentMeg();
    if (!app.meg.medlem) {
      visKunInnlogging(true);
      visIngenTilgang(app, $('#innlogging'));
      return;
    }

    await app.lastPersoner();
    visKunInnlogging(false);
    oppdaterMeny();
    if (nyKarakter) {
      const p = app.slekt.byId.get(nyKarakter);
      melding(`Velkommen! Du er nå koblet til karakteren ${p ? p.navn : ''}. Fyll gjerne ut profilen din.`, 'ok');
      location.hash = `#/person/${nyKarakter}`;
    }
    ruter();
  } catch (e) {
    feilmelding(e);
  } finally {
    $('#laster').hidden = true;
  }
}

function visKunInnlogging(vis) {
  $('#innlogging').hidden = !vis;
  $('#topp').hidden = vis;
  $('#flate').hidden = vis;
  $('#forklaring').hidden = vis;
  if (vis) lukkSide();
}

// ---------- Ruting ----------

function ruter() {
  if (!app.meg || !app.meg.medlem || !app.slekt) return;
  const hash = location.hash.replace(/^#\/?/, '');
  const [sti, sporring] = hash.split('?');
  const deler = sti.split('/').filter(Boolean).map(decodeURIComponent);
  const params = new URLSearchParams(sporring || '');
  const standardRot = app.slekt.byId.has(app.meg.personId) ? app.meg.personId : (app.personer[0] && app.personer[0].id);

  if (!deler.length) app.treRot = standardRot;
  else if (deler[0] === 'tre') app.treRot = app.slekt.byId.has(deler[1]) ? deler[1] : standardRot;
  else if (!app.treRot || !app.slekt.byId.has(app.treRot)) app.treRot = standardRot;

  tegnTre();

  const side = $('#side');
  if (deler[0] === 'person' && deler[1]) {
    apneSide();
    if (deler[2] === 'rediger') visRedigering(app, side, { id: deler[1] });
    else visProfil(app, side, deler[1]);
  } else if (deler[0] === 'ny') {
    apneSide();
    visRedigering(app, side, { ny: { rel: params.get('rel'), til: params.get('til') } });
  } else if (deler[0] === 'admin') {
    apneSide();
    visAdmin(app, side);
  } else {
    lukkSide();
  }
}

function apneSide() {
  const side = $('#side');
  side.hidden = false;
  document.body.classList.add('side-apen');
  side.scrollTop = 0;
}

function lukkSide() {
  const side = $('#side');
  if (side.hidden) return;
  side.hidden = true;
  side.replaceChildren();
  document.body.classList.remove('side-apen');
}

// ---------- Treet ----------

function synligOmrade() {
  const topp = $('#topp').offsetHeight || 0;
  return { venstre: 0, topp, bredde: window.innerWidth, hoyde: window.innerHeight - topp };
}

function tegnTre() {
  if (!app.tre) {
    app.tre = new Tre($('#flate'), {
      // Trykk på en person: sett dem i midten. Trykk på den i midten: åpne profilen.
      onVelg: (id) => {
        if (id === app.treRot) app.ga(`#/person/${id}`);
        else app.settIMidten(id);
      },
      synligOmrade
    });
  }
  if (app.tegnetRot === app.treRot && app.tegnetVersjon === app.versjon) return;
  const forste = app.tegnetRot === null;
  const nyRot = app.tegnetRot !== app.treRot;
  const megId = app.slekt.byId.has(app.meg.personId) ? app.meg.personId : null;
  const erMeg = app.treRot === megId;
  app.tre.tegn(app.slekt, app.treRot, {
    fraId: megId || app.treRot,
    fraTekst: megId ? 'Meg' : 'I midten',
    animer: !forste
  });
  if (forste) app.tre.startvisning();
  else if (nyRot) app.tre.fokuser(app.treRot);
  app.tegnetRot = app.treRot;
  app.tegnetVersjon = app.versjon;

  const rot = app.slekt.byId.get(app.treRot);
  const undertittel = $('#undertittel');
  undertittel.replaceChildren();
  if (rot && !erMeg) {
    const r = megId ? relasjon(app.slekt, megId, app.treRot).tekst.replace(/\s*\(.*\)$/, '') : '';
    const navn = r && r.toLowerCase() !== rot.navn.toLowerCase() ? `${rot.navn} (${r.toLowerCase()})` : rot.navn;
    undertittel.append(`I midten: ${navn} · `, h('a', { href: '#/' }, megId ? 'tilbake til meg' : 'tilbake til start'));
  } else {
    undertittel.append(`${app.personer.length} personer · trykk på noen for å sette dem i midten`);
  }
  oppdaterForklaring();
}

function oppdaterForklaring() {
  const liste = $('#forklaring');
  liste.replaceChildren();
  const typer = new Set([...app.tre.rel.values()].map((r) => r.type));
  for (const [type, navn] of Object.entries(TYPENAVN)) {
    if (!typer.has(type)) continue;
    const li = h('li', {}, navn);
    li.style.setProperty('--farge', FARGER[type]);
    liste.appendChild(li);
  }
  const brukerMerke = h('li', { class: 'har-bruker' }, 'Har egen bruker');
  liste.appendChild(brukerMerke);
}

function oppdaterSokeliste() {
  const liste = $('#navneliste');
  liste.replaceChildren(...app.personer.map((p) => h('option', { value: p.navn })));
}

function oppdaterMeny() {
  const megPerson = app.slekt.byId.get(app.meg.personId);
  const bilde = $('#menyBilde');
  bilde.replaceChildren(megPerson && megPerson.bilde ? h('img', { src: megPerson.bilde, alt: '' }) : initialer(megPerson ? megPerson.navn : app.bruker.epost));
  $('#menyEpost').textContent = app.bruker.epost;
  $('#menyMeg').hidden = !megPerson;
  if (megPerson) $('#menyMeg').href = `#/person/${megPerson.id}`;
  $('#menyAdmin').hidden = !app.erAdmin();
}

// ---------- Knapper og tastatur ----------

function koblGrensesnitt() {
  $('#zoomInn').addEventListener('click', () => app.tre && app.tre.zoom(1.3));
  $('#zoomUt').addEventListener('click', () => app.tre && app.tre.zoom(1 / 1.3));
  $('#tilpass').addEventListener('click', () => app.tre && app.tre.tilpass());
  $('#loggUt').addEventListener('click', async () => {
    $('#meny').open = false;
    await app.api.loggUt();
    history.replaceState(null, '', location.pathname);
    app.meg = null;
    app.tegnetRot = null;
    app.treRot = null;
    oppfrisk();
  });
  for (const a of document.querySelectorAll('[data-lukk]')) a.addEventListener('click', () => { $('#meny').open = false; });
  document.addEventListener('click', (e) => {
    const meny = $('#meny');
    if (meny.open && !meny.contains(e.target)) meny.open = false;
  });

  const sok = $('#sok');
  const finn = () => {
    const q = sok.value.trim().toLowerCase();
    if (!q || !app.slekt) return;
    const treff = app.personer.find((p) => p.navn.toLowerCase() === q) ||
      app.personer.find((p) => p.navn.toLowerCase().includes(q));
    if (!treff) {
      sok.classList.add('ingen-treff');
      setTimeout(() => sok.classList.remove('ingen-treff'), 900);
      return;
    }
    sok.value = '';
    sok.blur();
    app.settIMidten(treff.id);
  };
  sok.addEventListener('change', finn);
  sok.addEventListener('keydown', (e) => { if (e.key === 'Enter') finn(); });

  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea, select')) return;
    if (e.key === 'Escape' && !$('#side').hidden && !document.querySelector('.lysbilde')) app.ga(app.treRute());
    if (!$('#side').hidden || !app.tre) return;
    if (e.key === '+' || e.key === '=') app.tre.zoom(1.3);
    else if (e.key === '-') app.tre.zoom(1 / 1.3);
    else if (e.key === '0') app.tre.tilpass();
  });

  // Klikk utenfor innholdet lukker siden
  $('#side').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) app.ga(app.treRute());
  });

  window.addEventListener('hashchange', ruter);
  window.addEventListener('resize', () => {
    if (app.tre && !app.tre.harFlyttet && app.tre.sisteVisning) app.tre.sisteVisning();
  });
}

start();
