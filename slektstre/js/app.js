// Hovedfilen: innlogging, ruting mellom sider og tegning av treet.
import { folgToppfelt } from './toppfelt.js';
import { lagApi, fortellinger } from './api.js';
import { iRekkefolge } from './fortellingsdata.js';
import { byggSlekt, relasjon, FARGER, TYPENAVN, MENNINGER } from './relasjoner.js';
import { fyllUt } from './person.js';
import * as regler from './regler.js';
import { Tre, synligeIder, slektssider, antallGenerasjonerOpp, blodslekt, sammenhengende } from './tre.js';
import { $, h, initialer, feilmelding, feiltekst, melding } from './hjelp.js';
import { visInnlogging, visIngenTilgang } from './innlogging.js';
import { visProfil } from './profil.js';
import { visRedigering } from './rediger.js';
import { visRedigerSide } from './redigerside.js';
import { visHistorikk } from './historikk.js';
import { visAdmin } from './admin.js';
import { visImport } from './importside.js';
import { visHistorier } from './historier.js';
import { visMini, lukkMini, miniApen } from './mini.js';
import { kobleSok } from './sok.js';
import { vilHaDemo, nokkel } from './lager.js';

const INVITASJON = nokkel('slekt.invitasjon');
const FESTET = nokkel('slekt.festet');

const app = {
  api: null,
  bruker: null,
  meg: null,
  personer: [],
  slettede: [],
  slekt: null,
  tre: null,
  treRot: null,
  tegnetRot: null,
  tegnetVersjon: -1,
  versjon: 0,
  // Det som er hentet inn med pluss-knappene, husket per midtpunkt
  utvidelser: new Map(),
  utvidVersjon: 0,
  tegnetUtvid: -1,
  festet: localStorage.getItem(FESTET) === '1',
  // Hva treet viser: 'naer' (de nærmeste, med + og −), 'aner' (bare forfedre), 'hele' (blodslekta)
  // eller 'alle' (alle i treet, også inngiftede og de som ikke er koblet ennå).
  // `opp`: hvor mange generasjoner opp (null: alle). `via`: bare den siden (en av foreldrene til den i midten).
  // `opp` og `via` gjelder bare 'aner' og 'hele'.
  visning: 'naer',
  opp: null,
  via: null,
  tegnetVisning: '',

  utvidelseFor(id) {
    if (!this.utvidelser.has(id)) this.utvidelser.set(id, { opp: new Set(), ned: new Set(), skjul: new Set() });
    return this.utvidelser.get(id);
  },

  erAdmin() {
    return this.meg && this.meg.rolle === 'admin';
  },

  /** Samme regler som i databasen (se regler.js og supabase/oppsett.sql) */
  kanRedigere(p) {
    return regler.kanRedigere(this.meg, p);
  },

  kanSlette(p) {
    return regler.kanSlette(this.meg, p);
  },

  /** Kan jeg endre eller slette vedlegget? `eier` er personen det ligger hos. */
  kanStyreVedlegg(v, eier) {
    return regler.kanStyreVedlegg(this.meg, v, eier);
  },

  /** Har personen foreldre i en annen slekt, som jeg ikke ser? Da kan bare admin endre foreldrene. */
  harForeldreUtenfor(id) {
    return !this.erAdmin() && !!this.slekt.foreldreUtenfor && this.slekt.foreldreUtenfor.has(id);
  },

  /** Kan jeg lage/endre en kobling? `ny` er en person som ikke er lagret ennå (jeg lager den). */
  kanEndreRelasjon(type, fra, til, ny = null) {
    const hent = (id) => (ny && id === ny.id ? ny : this.slekt.byId.get(id));
    return regler.kanEndreRelasjon(this.meg, this.slekt, type, fra, til, hent);
  },

  /** En tenkt ny person som jeg lager (til tilgangssjekker før den er lagret) */
  nyPersonUtkast() {
    return { id: '__ny__', brukerId: null, opprettetAv: this.meg && this.meg.brukerId };
  },

  /** Hvordan personen er i slekt med den som er logget inn (eller treets utgangspunkt) */
  relasjonTilMeg(id) {
    const fra = this.meg.personId || this.treRot;
    if (!fra || !this.slekt.byId.has(fra)) return { tekst: '', type: 'ukjent' };
    return relasjon(this.slekt, fra, id);
  },

  ga(rute) {
    if (!slippUlagret()) return;
    if (location.hash === rute) ruter();
    else location.hash = rute;
  },

  treRute() {
    return this.treRot && this.treRot !== this.meg.personId ? `#/tre/${this.treRot}` : '#/';
  },

  /** Setter personen i midten av treet (og lukker en åpen side) */
  settIMidten(id) {
    if (!slippUlagret()) return;
    if (id === this.treRot && this.tre) this.tre.fokuser(id);
    this.ga(id === this.meg.personId ? '#/' : `#/tre/${id}`);
  },

  /** Fortellingene på tvers av slekta. Hentes én gang for hver som logger inn. Går det galt, er det som om det ikke finnes noen. */
  hentFortellinger() {
    if (this.fortellingerTil !== this.bruker?.epost) {
      this.fortellingerTil = this.bruker?.epost;
      this.fortellingsliste = fortellinger(this.api).then(iRekkefolge).catch((e) => { console.warn('Fortellinger:', e); return []; });
    }
    return this.fortellingsliste;
  },

  async lastPersoner() {
    // Medlemmer får også vite hvem i slekta som har foreldre i en annen slekt (de vises ikke, se regler.js).
    // Svarer ikke databasen på det, er lista tom: da sier databasen selv nei når noen prøver.
    const utenfor = this.erAdmin() || !this.api.hentForeldreUtenfor ? []
      : this.api.hentForeldreUtenfor().catch((e) => { console.warn('Foreldre utenfor slekta:', e); return []; });
    const [alle, relasjoner, foreldreUtenfor] = await Promise.all([this.api.hentPersoner(), this.api.hentRelasjoner(), utenfor]);
    alle.forEach(fyllUt);
    this.personer = alle.filter((p) => !p.slettet);
    this.slettede = alle.filter((p) => p.slettet);
    this.relasjoner = relasjoner;
    this.slekt = byggSlekt(this.personer, relasjoner);
    this.slekt.foreldreUtenfor = new Set(foreldreUtenfor);
    this.versjon++;
    this.sistLastet = Date.now();
  },

  async lastPaaNytt() {
    this.meg = await this.api.hentMeg();
    await this.lastPersoner();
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

  const lenkeforsok = ryddInnloggingFraAdressen();

  try {
    app.api = await lagApi();
  } catch (e) {
    $('#laster').textContent = e.message;
    return;
  }
  // Åpnet med ?demo: en tydelig linje øverst, og ingenting å logge ut av
  $('#demoLinje').hidden = !vilHaDemo();
  $('#loggUt').hidden = vilHaDemo();
  $('#demoMerke').hidden = !app.api.erDemo || vilHaDemo();
  app.api.paaInnloggingEndret(() => oppfrisk());
  koblGrensesnitt();
  await oppfrisk();
  if (lenkeforsok && !app.bruker) melding('Innloggingslenken virket ikke. Logg inn med koden i e-posten.', 'feil', { varighet: 12000 });
}

// Innloggingen skjer bare med koden i e-posten, aldri med en lenke. Står det likevel en innlogging eller en feil
// fra en lenke i adressen (#access_token=... eller #error=...), tas den bort uten å bli brukt. Teksten i den vises
// aldri: den kan komme fra hvem som helst. Svarer true når noe ble ryddet bort.
const FRA_LENKE = ['access_token', 'refresh_token', 'expires_in', 'expires_at', 'token_type', 'provider_token', 'provider_refresh_token', 'error', 'error_code', 'error_description', 'sb'];
function ryddInnloggingFraAdressen() {
  const hash = new URLSearchParams(location.hash.replace(/^#/, ''));
  const sok = new URLSearchParams(location.search);
  const fraLenke = (p) => ['access_token', 'refresh_token', 'error', 'error_code', 'error_description'].some((n) => p.has(n));
  if (!fraLenke(hash) && !fraLenke(sok)) return false;
  for (const n of FRA_LENKE) sok.delete(n);
  const rest = sok.toString();
  history.replaceState(null, '', location.pathname + (rest ? '?' + rest : '') + (fraLenke(hash) ? '' : location.hash));
  return true;
}

let oppfrisker = null;
function oppfrisk() {
  // Unngå at flere oppfriskinger går samtidig
  if (!oppfrisker) oppfrisker = gjorOppfrisk().finally(() => { oppfrisker = null; });
  return oppfrisker;
}

let varInne = false;
async function gjorOppfrisk() {
  try {
    app.bruker = await app.api.hentBruker();
    if (!app.bruker) {
      visKunInnlogging(true);
      const kode = localStorage.getItem(INVITASJON);
      const invitasjon = kode ? await app.api.lesInvitasjon(kode).catch(() => null) : null;
      visInnlogging(app, $('#innlogging'), { invitasjon, kode, onFerdig: oppfrisk });
      // Var noen logget inn i denne fanen, og innloggingen nå er borte (logget ut her eller i en annen fane, eller
      // den tok slutt), lastes siden på nytt. Da ligger ingenting om slekta igjen i fanen for den neste som bruker den.
      // Er det bare nettet som er borte, ligger innloggingen der fortsatt, og da lastes ikke siden på nytt.
      if (varInne && !app.api.harLagretInnlogging()) { varInne = false; location.reload(); }
      return;
    }
    varInne = true;

    let nyKarakter = null;
    let invitasjonsfeil = null;
    const kode = localStorage.getItem(INVITASJON);
    if (kode) {
      try {
        nyKarakter = await app.api.brukInvitasjon(kode);
      } catch (e) {
        invitasjonsfeil = e;
      } finally {
        localStorage.removeItem(INVITASJON);
      }
    }

    app.meg = await app.api.hentMeg();
    if (!app.meg.medlem) {
      // Har admin koblet e-posten din til noen i treet («Koble e-post»), blir du koblet nå
      try {
        const id = await app.api.brukEpostInvitasjon();
        if (id) {
          nyKarakter = id;
          invitasjonsfeil = null;
          app.meg = await app.api.hentMeg();
        }
      } catch (e) {
        invitasjonsfeil = invitasjonsfeil || e;
      }
    }
    if (!app.meg.medlem) {
      // Ikke med ennå: vis hvorfor invitasjonen ikke virket, og la dem lime inn lenken her
      visKunInnlogging(true);
      visIngenTilgang(app, $('#innlogging'), {
        feil: invitasjonsfeil ? feiltekst(invitasjonsfeil) : null,
        onInvitasjon: (k) => {
          localStorage.setItem(INVITASJON, k);
          return oppfrisk();
        }
      });
      return;
    }
    if (invitasjonsfeil) feilmelding(invitasjonsfeil);

    await app.lastPersoner();
    visKunInnlogging(false);
    oppdaterMeny();
    maalTopp();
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

// ---------- Ulagrede endringer ----------

// Skjemaet setter app.ulagret til en funksjon som sier om noe er endret og ikke lagret
const ULAGRET_SPORSMAL = 'Du har endringer som ikke er lagret. Vil du forkaste dem?';
let gjeldendeHash = location.hash;

/** Spør før ulagrede endringer forkastes. Gir true hvis det er greit å gå videre. */
function slippUlagret() {
  if (!app.ulagret || !app.ulagret()) return true;
  if (!confirm(ULAGRET_SPORSMAL)) return false;
  app.ulagret = null;
  return true;
}

// Tilbake-knappen og adressefeltet: angrer brukeren, legges adressen tilbake slik den var
function vedHashEndring() {
  if (location.hash !== gjeldendeHash && !slippUlagret()) {
    history.replaceState(null, '', location.pathname + location.search + gjeldendeHash);
    return;
  }
  ruter();
}

// ---------- Bildeadresser ----------

// Bildene hentes med adresser som varer i 6 timer. Står siden åpen lenge, hentes ferske
// adresser stille i bakgrunnen, men aldri mens noe er åpent oppå treet.
const FORNY_ETTER_MS = 5 * 60 * 60 * 1000;
let fornyer = null;

function fornyHvisGammelt() {
  if (fornyer || document.hidden || !app.sistLastet || !app.meg || !app.meg.medlem) return;
  if (Date.now() - app.sistLastet < FORNY_ETTER_MS) return;
  if (!$('#side').hidden || miniApen()) return; // prøver igjen når siden lukkes
  fornyer = app.lastPersoner()
    .then(() => {
      if (!$('#side').hidden || miniApen()) return; // noe ble åpnet i mellomtiden; treet tegnes når det lukkes
      tegnTre();
      oppdaterMeny();
    })
    .catch(() => {})
    .finally(() => { fornyer = null; });
}

// ---------- Ruting ----------

function ruter() {
  gjeldendeHash = location.hash;
  app.ulagret = null;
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
  lukkMini(app);

  const side = $('#side');
  // Personsidene og historiene er egne sider under toppfeltet, ikke et lag over treet
  const personside = (deler[0] === 'person' && !!deler[1]) || ['historier', 'steder', 'tidslinje', 'fortellinger'].includes(deler[0]);
  side.classList.toggle('side-wiki', personside);
  document.body.classList.toggle('personside', personside);
  if (personside) {
    apneSide();
    if (deler[0] === 'historier') visHistorier(app, side);
    else if (deler[0] === 'steder' || deler[0] === 'tidslinje') import('./sider.js').then((m) => { if (location.hash === gjeldendeHash) return m.visSide(app, side, deler[0], deler[1]); }).catch(feilmelding);
    else if (deler[0] === 'fortellinger') import('./fortellinger.js').then((m) => { if (location.hash === gjeldendeHash) m.visFortellinger(app, side, deler[1]); }).catch(feilmelding);
    else if (deler[2] === 'rediger') visRedigerSide(app, side, deler[1], params.get('del'));
    else if (deler[2] === 'historikk') visHistorikk(app, side, deler[1]);
    else visProfil(app, side, deler[1], params.get('til'));
  } else if (deler[0] === 'ny') {
    apneSide();
    visRedigering(app, side, { ny: { rel: params.get('rel'), til: params.get('til'), kjonn: params.get('kjonn') } });
  } else if (deler[0] === 'admin') {
    apneSide();
    visAdmin(app, side, { slaa: params.get('slaa') });
  } else if (deler[0] === 'importer') {
    apneSide();
    visImport(app, side);
  } else {
    lukkSide();
    if (app.miniEtter && app.miniEtter === app.treRot) {
      visMini(app, app.treRot);
      app.tre.fokuser(app.treRot); // midt i det som er igjen av skjermen
    }
    app.miniEtter = null;
    fornyHvisGammelt();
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
  document.body.classList.remove('personside');
  if (side.hidden) return;
  side.hidden = true;
  side.replaceChildren();
  document.body.classList.remove('side-apen');
}

/** Høyden på toppfeltet, så personsidene kan legge seg rett under det */
function maalTopp() {
  document.documentElement.style.setProperty('--topp-hoyde', `${$('#topp').offsetHeight || 0}px`);
}

// ---------- Treet ----------

function synligOmrade() {
  const sti = $('#sti'); // vises ikke på telefon
  const topp = ($('#topp').offsetHeight || 0) + (sti && sti.offsetHeight ? sti.offsetHeight + 12 : 0);
  // Fargeforklaringen ligger nederst og skal ikke dekke kortene
  const forklaring = $('#forklaring');
  const mini = $('#mini');
  const ark = mini && !mini.hidden && mini.classList.contains('ark');
  const tips = $('#tips');
  const bunn = ark ? mini.offsetHeight + 8 : tips ? window.innerHeight - tips.offsetTop : forklaring && !forklaring.hidden ? forklaring.offsetHeight + 16 : 0;
  return { venstre: 0, topp, bredde: window.innerWidth, hoyde: window.innerHeight - topp - bunn };
}

/**
 * Stien fra meg til den som står i midten («Meg › Far › Farfar › Farbror»), med en tydelig
 * knapp tilbake. Hvert steg kan trykkes på for å gå dit.
 */
function oppdaterSti() {
  const sti = $('#sti');
  const megId = app.slekt.byId.has(app.meg.personId) ? app.meg.personId : null;
  const startRot = megId || (app.personer[0] && app.personer[0].id);
  if (!app.treRot || app.treRot === startRot) {
    sti.hidden = true;
    $('#tilMeg').hidden = true;
    sti.replaceChildren();
    return;
  }
  const kort = (id) => {
    const r = megId ? relasjon(app.slekt, megId, id) : { tekst: '' };
    const tekst = r.tekst.replace(/\s*\(.*\)$/, '');
    return tekst && tekst !== 'Ikke koblet' && !r.fjern ? tekst : app.slekt.byId.get(id).kortnavn;
  };
  const vei = megId ? relasjon(app.slekt, megId, app.treRot).vei : null;
  const steg = vei && vei.length ? vei.map((s) => s.id) : [app.treRot];
  // Lange stier kortes inn i midten (mer på smale skjermer)
  const smal = window.innerWidth < 600;
  const maks = smal ? 2 : 4;
  const vis = steg.length > maks ? [...(smal ? [] : [steg[0]]), null, ...steg.slice(smal ? -2 : -3)] : steg;
  const rot = app.slekt.byId.get(app.treRot);
  const punkter = [];
  if (megId && !smal) punkter.push(h('li', {}, h('a', { class: 'sti-steg', href: '#/' }, 'Meg')));
  for (const id of vis) {
    if (id === null) punkter.push(h('li', { class: 'sti-hopp', 'aria-hidden': 'true' }, '…'));
    else if (id === app.treRot) {
      punkter.push(h('li', {}, h('span', { class: 'sti-steg gjeldende', 'aria-current': 'location' },
        h('strong', {}, rot.navn), kort(id) !== rot.kortnavn ? h('span', { class: 'sti-rel' }, ` · ${kort(id).toLowerCase()}`) : null)));
    } else punkter.push(h('li', {}, h('a', { class: 'sti-steg', href: `#/tre/${id}` }, kort(id))));
  }
  sti.replaceChildren(
    h('a', { class: 'sti-hjem', href: '#/' }, h('span', { 'aria-hidden': 'true' }, '⌂'), megId ? 'Tilbake til meg' : 'Tilbake til start'),
    h('ol', {}, punkter));
  sti.hidden = false;
  // På telefon står veien tilbake under tittelen, så stien ikke ligger oppå kortene (style.css viser én av dem)
  $('#tilMeg').hidden = false;
  $('#tilMeg').replaceChildren(h('span', { 'aria-hidden': 'true' }, '← '), megId ? h('span', { class: 'til-meg-lang' }, 'Tilbake ') : '', megId ? 'til meg' : 'Til start');
  plasserSti();
  sti.scrollLeft = sti.scrollWidth; // den i midten skal alltid synes
}

function plasserSti() {
  const sti = $('#sti');
  if (!sti.hidden) sti.style.top = `${($('#topp').offsetHeight || 0) + 10}px`;
}

function tegnTre({ anker = null } = {}) {
  if (!app.tre) {
    app.tre = new Tre($('#flate'), {
      onVelg: velgKort,
      onLes: (id) => app.ga(`#/person/${id}`),
      onUtvid: utvid,
      onFlytt: () => lukkMini(app),
      onFest: () => settFestet(!app.festet),
      synligOmrade
    });
    app.tre.settFestet(app.festet);
  }
  // En valgt side (farssiden, morssiden) hører til den i midten
  if (app.via && !app.slekt.foreldre(app.treRot).includes(app.via)) app.via = null;
  const modus = `${app.visning}|${app.opp}|${app.via}`;
  if (app.tegnetRot === app.treRot && app.tegnetVersjon === app.versjon && app.tegnetUtvid === app.utvidVersjon &&
      app.tegnetVisning === modus) return;
  lukkMini(app);
  const forste = app.tegnetRot === null;
  const nyRot = app.tegnetRot !== app.treRot;
  const nyModus = app.tegnetVisning !== modus;
  const oversikt = app.visning !== 'naer';
  const megId = app.slekt.byId.has(app.meg.personId) ? app.meg.personId : null;
  app.tre.tegn(app.slekt, app.treRot, {
    megId,
    animer: !forste,
    utvid: app.utvidelseFor(app.treRot),
    visning: app.visning,
    opp: app.opp,
    via: app.via,
    anker
  });
  oppdaterSti();
  if (forste) { oppdaterForklaring(); visTips(); app.tre.startvisning(); } // det som ligger nederst, må stå der før plassen måles
  else if (oversikt && (nyModus || nyRot)) app.tre.tilpass();
  else if (nyRot || nyModus) app.tre.fokuser(app.treRot);
  else if (anker) app.tre.visNye();
  app.tegnetRot = app.treRot;
  app.tegnetVersjon = app.versjon;
  app.tegnetUtvid = app.utvidVersjon;
  app.tegnetVisning = modus;
  oppdaterUndertittel();
  oppdaterVisningsvalg();
  oppdaterForklaring();
}

// Første besøk på telefon: PC-en har det samme i linjen under tittelen
const TIPS = nokkel('slekt.tips');
function visTips() {
  if (window.innerWidth > 760 || localStorage.getItem(TIPS)) return;
  document.body.append(h('p', { class: 'tips', id: 'tips', role: 'note' }, 'Trykk på noen for å se hvem de er'));
}
function fjernTips() {
  if (!$('#tips')) return;
  $('#tips').remove();
  localStorage.setItem(TIPS, '1');
}

/**
 * Trykk på en person: sett dem i midten. Trykk på den i midten, eller på hvem som helst når
 * midtpunktet er festet, eller aner eller hele slekta vises: kort info, med knapp til personsiden.
 * Trykk på tom flate: lukk kort info.
 */
function velgKort(id) {
  if (id) fjernTips();
  if (!id) lukkMini(app);
  else if (id === app.treRot || app.festet || app.visning !== 'naer') visMini(app, id);
  else {
    // På telefon kommer kort info med en gang, så ett trykk er nok for å se hvem det er og gå videre
    app.miniEtter = window.innerWidth < 640 ? id : null;
    app.settIMidten(id);
  }
}

/**
 * Bytt visning: { visning, opp, via, rot }. `rot` setter en annen i midten samtidig
 * (en side av partnerens slekt hører til partneren).
 */
function settVisning(endring) {
  if (!slippUlagret()) return;
  for (const k of ['visning', 'opp', 'via']) if (k in endring) app[k] = endring[k];
  if (app.visning === 'naer' || app.visning === 'alle') app.via = null;
  $('#flate').classList.toggle('hele-slekta', app.visning !== 'naer');
  lukkMini(app);
  if (endring.rot && endring.rot !== app.treRot) app.settIMidten(endring.rot);
  else if (!$('#side').hidden) app.ga(app.treRute());
  else tegnTre();
}

const GEN_NAVN = ['', 'Foreldre', 'Besteforeldre', 'Oldeforeldre', 'Tippoldeforeldre'];
const genNavn = (n) => GEN_NAVN[n] || 'Tipp-'.repeat(n - 4) + 'tippoldeforeldre';

/** Menyen under «Visning»: hva treet viser, hvor langt opp og hvilken side av slekta */
function oppdaterVisningsvalg() {
  const panel = $('#visningPanel');
  if (!panel || !app.slekt || !app.slekt.byId.has(app.treRot)) return;
  const rot = app.slekt.byId.get(app.treRot);
  const sider = slektssider(app.slekt, app.treRot);
  const valgtSide = sider.find((sd) => sd.rot === app.treRot && sd.via === app.via);
  const navn = { naer: 'Nærmeste', aner: 'Bare aner', hele: 'Hele slekta', alle: 'Alle' };
  $('#visningTekst').textContent = navn[app.visning] + (valgtSide ? ` · ${valgtSide.navn}` : '');
  $('#visning').dataset.modus = app.visning;

  const radio = (gruppe, valgt, tittel, hint, ved) => h('label', { class: 'visning-valg' },
    h('input', { type: 'radio', name: gruppe, checked: valgt, onchange: ved }),
    h('span', {}, h('strong', {}, tittel), hint ? h('small', {}, hint) : null));

  const vis = h('fieldset', {}, h('legend', {}, 'Vis'),
    radio('vis', app.visning === 'naer', 'Nærmeste', 'Foreldre, besteforeldre, søsken og barn. Hent inn flere med +, skjul dem igjen med −.',
      () => settVisning({ visning: 'naer' })),
    radio('vis', app.visning === 'aner', 'Bare aner', 'Foreldre, besteforeldre og videre opp: bare de rene mors- og farslinjene.',
      () => settVisning({ visning: 'aner' })),
    radio('vis', app.visning === 'hele', 'Hele slekta', 'Alle i blodslekt, uten inngiftede.',
      () => settVisning({ visning: 'hele' })),
    radio('vis', app.visning === 'alle', 'Alle', 'Alle i treet: også de som har giftet seg inn, familiene deres og de som ikke er koblet til noen ennå.',
      () => settVisning({ visning: 'alle' })));

  let opp = null;
  if (app.visning === 'aner' || app.visning === 'hele') {
    const maks = antallGenerasjonerOpp(app.slekt, app.treRot, app.via);
    const tekst = (n) => (app.visning === 'hele' && MENNINGER[n] ? `${genNavn(n)} (${MENNINGER[n]})` : genNavn(n));
    const valg = [h('option', { value: '', selected: app.opp == null }, `Alle generasjoner (${maks})`)];
    for (let n = 1; n <= Math.max(maks, app.opp || 0); n++) valg.push(h('option', { value: String(n), selected: app.opp === n }, tekst(n)));
    opp = h('div', { class: 'visning-opp' },
      h('label', { for: 'visOpp' }, 'Hvor langt opp'),
      h('select', { id: 'visOpp', onchange: (e) => settVisning({ opp: e.target.value ? Number(e.target.value) : null }) }, valg),
      app.visning === 'hele' ? h('small', {}, 'Med oldeforeldre ser du alle tremenningene, med tippoldeforeldre alle firmenningene.') : null);
  }

  let slekt = null;
  if (sider.length) {
    const hvem = app.treRot === app.meg.personId ? 'deg' : rot.kortnavn;
    slekt = h('fieldset', {}, h('legend', {}, 'Slekt'),
      radio('side', !valgtSide, 'Begge sider', `All slekt til ${hvem}.`, () => settVisning({ via: null })),
      sider.map((sd) => radio('side', sd === valgtSide, sd.navn, sd.side,
        () => settVisning({ via: sd.via, rot: sd.rot, visning: app.visning === 'aner' ? 'aner' : 'hele' }))));
  }
  panel.replaceChildren(...[vis, opp, slekt].filter(Boolean));
}

/**
 * Pluss-knappene: hent inn foreldrene (opp) eller resten av barna (ned). Minus (skjul-opp, skjul-ned) skjuler dem igjen.
 * Over partneren: «−» (skjul-partner) skjuler partnerens foreldre, «+» (partner) henter dem igjen.
 */
function utvid(type, ider) {
  const u = app.utvidelseFor(app.treRot);
  if (type === 'partner') ider.forEach((id) => u.skjul.delete(id));
  else if (type.startsWith('skjul-')) {
    if (type === 'skjul-partner') ider.forEach((id) => u.skjul.add(id));
    else ider.forEach((id) => u[type.slice(6)].delete(id));
    // Det som bygde på det som nå skjules (+ over oldemor etter + over mormor), glemmes også
    const { synlig, linje } = synligeIder(app.slekt, app.treRot, u);
    for (const id of [...u.opp]) if (!linje.has(id)) u.opp.delete(id);
    for (const id of [...u.ned]) if (!synlig.has(id)) u.ned.delete(id);
  } else ider.forEach((id) => u[type].add(id));
  app.utvidVersjon++;
  tegnTre({ anker: ider[0] });
}

function nullstillUtvidelser() {
  // Det du har skjult med «−» over partneren, forblir skjult
  const u = app.utvidelseFor(app.treRot);
  u.opp.clear();
  u.ned.clear();
  app.utvidVersjon++;
  tegnTre({ anker: app.treRot });
  app.tre.fokuser(app.treRot);
}

function settFestet(festet) {
  app.festet = festet;
  localStorage.setItem(FESTET, festet ? '1' : '0');
  settFestetKnapp();
  lukkMini(app);
  if (app.tre) app.tre.settFestet(festet);
  if (app.slekt) oppdaterUndertittel();
}

function oppdaterUndertittel() {
  const undertittel = $('#undertittel');
  undertittel.replaceChildren();
  const leggTil = (...deler) => {
    if (undertittel.childNodes.length) undertittel.append(' · ');
    undertittel.append(...deler);
  };
  // Rådene om hva man kan trykke på, får ikke plass øverst på telefon
  const rad = (tekst) => undertittel.append(h('span', { class: 'undertittel-rad' }, `${undertittel.childNodes.length ? ' · ' : ''}${tekst}`));
  const megId = app.slekt.byId.has(app.meg.personId) ? app.meg.personId : null;
  const rot = app.slekt.byId.get(app.treRot);
  if (app.visning === 'alle' && rot) {
    // Bare ekte personer telles (ikke «Ukjent»-plassholdere)
    const ekte = (ider) => [...ider].filter((id) => !app.slekt.byId.get(id).ukjent).length;
    const alle = ekte(app.slekt.byId.keys());
    const koblet = ekte(sammenhengende(app.slekt, app.treRot));
    const blod = ekte(blodslekt(app.slekt, app.treRot).synlig);
    leggTil(`Alle i treet: ${alle} ${alle === 1 ? 'person' : 'personer'}`);
    leggTil(`${blod} i blodslekt med ${app.treRot === megId ? 'deg' : rot.navn}`);
    if (koblet - blod) leggTil(`${koblet - blod} inngiftet og familiene deres`);
    if (alle - koblet) leggTil(`${alle - koblet} ikke koblet ennå (helt til høyre)`);
    rad('trykk på noen for kort info');
    return;
  }
  if (app.visning !== 'naer' && rot) {
    const antall = app.tre && app.tre.pos ? app.tre.pos.size : 0;
    const side = slektssider(app.slekt, app.treRot).find((sd) => sd.via === app.via);
    const hvem = [app.treRot === megId ? 'deg' : rot.navn, side ? `${side.side.toLowerCase()} (${side.navn})` : null,
      app.opp ? `opp til ${genNavn(app.opp).toLowerCase()}` : null].filter(Boolean).join(', ');
    if (app.visning === 'aner') {
      const gener = app.tre && app.tre.pos ? Math.max(0, ...[...app.tre.pos.values()].map((n) => n.gen)) : 0;
      leggTil(`Aner til ${hvem}: ${antall - 1} i ${gener} ${gener === 1 ? 'generasjon' : 'generasjoner'}`);
    } else {
      leggTil(`Hele slekta til ${hvem}: ${antall} i blodslekt`);
      leggTil('inngiftede vises i «Alle»');
    }
    rad('trykk på noen for kort info');
    return;
  }
  if (rot && app.treRot !== megId) {
    const r = megId ? relasjon(app.slekt, megId, app.treRot).tekst.replace(/\s*\(.*\)$/, '') : '';
    const navn = r && r.toLowerCase() !== rot.navn.toLowerCase() ? `${rot.navn} (${r.toLowerCase()})` : rot.navn;
    leggTil(`${app.festet ? 'Festet' : 'I midten'}: ${navn}`);
    if (app.festet) rad('trykk på noen for kort info');
  } else if (app.festet) {
    leggTil('Festet');
    rad('trykk på noen for kort info');
  } else {
    const antall = app.personer.length;
    leggTil(`${antall} ${antall === 1 ? 'person' : 'personer'}`);
    rad('trykk på noen for å sette dem i midten, eller fest den i midten med nålen');
  }
  const u = app.utvidelser.get(app.treRot);
  if (u && (u.opp.size || u.ned.size) && app.visning === 'naer') {
    leggTil(h('a', { href: '#', onclick: (e) => { e.preventDefault(); nullstillUtvidelser(); } }, 'vis bare nærmeste'));
  }
}

function oppdaterForklaring() {
  const liste = $('#forklaring');
  liste.replaceChildren();
  // På telefon tar forklaringen mye av skjermen, så der åpnes den med en knapp
  const knapp = h('button', { type: 'button', 'aria-expanded': String(liste.classList.contains('apen')), onclick: () => {
    knapp.setAttribute('aria-expanded', String(liste.classList.toggle('apen')));
  } }, 'Hva betyr fargene?');
  liste.appendChild(h('li', { class: 'forklaring-knapp' }, knapp));
  const typer = new Set([...app.tre.rel].filter(([id]) => !app.tre.grenTil || !app.tre.grenTil.has(id)).map(([, r]) => r.type));
  for (const [type, navn] of Object.entries(TYPENAVN)) {
    if (!typer.has(type) || (app.tre.grener.length && (type === 'far' || type === 'mor'))) continue; // der står grenene
    // Gull er den i midten: meg, eller den som er satt i midten
    const li = h('li', {}, type === 'rot' && app.tre.rotId !== app.tre.megId ? 'I midten' : navn);
    li.style.setProperty('--farge', FARGER[type]);
    liste.appendChild(li);
  }
  for (const g of app.tre.grener) {
    const li = h('li', {}, g.navn);
    li.style.setProperty('--farge', g.farge);
    liste.appendChild(li);
  }
  const brukerMerke = h('li', { class: 'har-bruker' }, 'Har egen bruker');
  liste.appendChild(brukerMerke);
  // Linjetyper som finnes i treet akkurat nå
  const klasser = new Set((app.tre.linjer || []).flatMap((l) => [...l.sti.classList]));
  if (klasser.has('ikke-bio')) liste.appendChild(h('li', { class: 'strek strek-ikke-bio' }, 'Adoptiv, ste eller foster'));
  if (klasser.has('usikker')) liste.appendChild(h('li', { class: 'strek strek-usikker' }, 'Usikker'));
  if (klasser.has('tidligere')) liste.appendChild(h('li', { class: 'strek strek-tidligere' }, 'Tidligere partner'));
  if (!app.tre.grener.length && (app.tre.linjer || []).some((l) => l.sti.style.getPropertyValue('--gf'))) {
    liste.appendChild(h('li', { class: 'strek strek-farger' }, 'Egen linjefarge for hvert foreldrepar'));
  }
}

function oppdaterMeny() {
  const megPerson = app.slekt.byId.get(app.meg.personId);
  const bilde = $('#menyBilde');
  bilde.replaceChildren(megPerson && megPerson.bilde ? h('img', { src: megPerson.bilde, alt: '' }) : initialer(megPerson ? megPerson.navn : app.bruker.epost));
  $('#menyEpost').textContent = app.bruker.epost;
  $('#menyMeg').hidden = !megPerson;
  if (megPerson) $('#menyMeg').href = `#/person/${megPerson.id}`;
  $('#menyAdmin').hidden = !app.erAdmin();
  app.hentFortellinger().then((liste) => { $('#menyFortellinger').hidden = !liste.length; });
}

// ---------- Knapper og tastatur ----------

function koblGrensesnitt() {
  $('#zoomInn').addEventListener('click', () => app.tre && app.tre.zoom(1.3));
  $('#zoomUt').addEventListener('click', () => app.tre && app.tre.zoom(1 / 1.3));
  $('#tilpass').addEventListener('click', () => app.tre && app.tre.tilpass());
  $('#fest').addEventListener('click', () => settFestet(!app.festet));
  settFestetKnapp();
  $('#loggUt').addEventListener('click', async () => {
    $('#meny').open = false;
    if (!slippUlagret()) return;
    await app.api.loggUt();
    history.replaceState(null, '', location.pathname);
    app.meg = null;
    localStorage.removeItem(nokkel('slekt.fortelling'));
    app.fortellingerTil = undefined;
    app.tegnetRot = null;
    app.treRot = null;
    oppfrisk(); // viser innloggingen og laster siden på nytt, se gjorOppfrisk
  });
  for (const a of document.querySelectorAll('[data-lukk]')) a.addEventListener('click', () => { $('#meny').open = false; });
  // Menyene i toppfeltet lukkes ved trykk utenfor og med Esc
  const menyer = [$('#meny'), $('#visning')];
  document.addEventListener('click', (e) => {
    for (const meny of menyer) if (meny.open && !meny.contains(e.target)) meny.open = false;
  });
  document.addEventListener('keydown', (e) => {
    const apen = menyer.find((m) => m.open);
    if (e.key === 'Escape' && apen) {
      apen.open = false;
      apen.querySelector('summary').focus();
    }
  });

  // Søk: treff mens man skriver. Fra en personside går søket til personsiden, ellers settes personen i midten av treet.
  kobleSok($('#sok'), $('#sokListe'), {
    personer: () => app.personer,
    relasjon: (id) => (app.slekt ? app.relasjonTilMeg(id) : null),
    velg: (p) => {
      if (document.body.classList.contains('personside')) app.ga(`#/person/${p.id}`);
      else app.settIMidten(p.id);
    },
    les: (p) => (document.body.classList.contains('personside') ? null : () => app.ga(`#/person/${p.id}`))
  });

  document.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea, select, [contenteditable="true"]')) return;
    if (e.key === 'Escape' && miniApen()) {
      lukkMini(app, true);
      return;
    }
    // Esc lukker skjemaer og admin oppå treet; personsidene er egne sider og har «Tilbake til treet»
    if (e.key === 'Escape' && !$('#side').hidden && !$('#side').classList.contains('side-wiki') &&
        !document.querySelector('.lysbilde')) app.ga(app.treRute());
    if (!$('#side').hidden || !app.tre) return;
    if (e.key === '+' || e.key === '=') app.tre.zoom(1.3);
    else if (e.key === '-') app.tre.zoom(1 / 1.3);
    else if (e.key === '0') app.tre.tilpass();
    else if (e.key === 'Home') app.ga('#/');
  });

  // Klikk utenfor innholdet lukker siden
  $('#side').addEventListener('click', (e) => {
    if (e.target === e.currentTarget && !e.currentTarget.classList.contains('side-wiki')) app.ga(app.treRute());
  });

  // Lenker (lukkeknappen, «Avbryt», personer i menyen og på siden): spør før skjemaet forlates
  document.addEventListener('click', (e) => {
    const lenke = e.target.closest && e.target.closest('a[href^="#"]');
    // Lenker inne i teksten som redigeres, er ikke til å trykke på
    if (lenke && lenke.closest('[contenteditable="true"]')) return;
    if (lenke && lenke.getAttribute('href') !== location.hash && !slippUlagret()) {
      e.preventDefault();
      e.stopPropagation();
    }
  }, true);
  window.addEventListener('hashchange', vedHashEndring);
  // Lukke fanen eller laste siden på nytt
  window.addEventListener('beforeunload', (e) => {
    if (app.ulagret && app.ulagret()) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  document.addEventListener('visibilitychange', fornyHvisGammelt);
  setInterval(fornyHvisGammelt, 5 * 60 * 1000);
  maalTopp();
  // Toppfeltet blir høyere når undertittelen brytes over flere linjer
  if (window.ResizeObserver) new ResizeObserver(maalTopp).observe($('#topp'));
  folgToppfelt($('#side'), $('#topp'));
  // Siden får navn etter overskriften, for skjermlesere og i fanen og historikken i nettleseren
  const fanetittel = document.title;
  new MutationObserver(() => {
    const navn = $('#side').querySelector('h1, h2')?.textContent || '';
    $('#side').setAttribute('aria-label', navn || 'Side');
    document.title = navn ? `${navn} – ${fanetittel}` : fanetittel;
  }).observe($('#side'), { childList: true });
  window.addEventListener('resize', () => {
    maalTopp();
    plasserSti();
    if (app.tre && !app.tre.harFlyttet && app.tre.sisteVisning) app.tre.sisteVisning();
  });
}

function settFestetKnapp() {
  const knapp = $('#fest');
  knapp.setAttribute('aria-pressed', String(app.festet));
  knapp.title = app.festet
    ? 'Løsne midtpunktet: trykk på en person for å sette dem i midten igjen'
    : 'Fest den i midten: trykk på andre for kort info uten å bytte midtpunkt';
  $('#festTekst').textContent = app.festet ? 'Festet' : 'Fest';
}

start();
