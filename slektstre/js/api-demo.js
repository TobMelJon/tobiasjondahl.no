// Demo-modus: samme grensesnitt som SupabaseApi, men alt lagres i nettleserens localStorage.
// Reglene er de samme som i databasen (tilgang, gyldige koblinger, logg og sletting som kan angres).
import { PERSONFELT, ENDRBARE_RELASJONSFELT } from './felt.js';
import { DEMO_PERSONER, DEMO_RELASJONER, DEMO_TEGNINGER } from './demo-data.js';
import { byggSlekt } from './relasjoner.js';
import { fyllUt, fulltNavn } from './person.js';
import { erDatokode } from './dato.js';
import { vilHaDemo, nokkel } from './lager.js';
import { kanRedigere, kanSlette, kanEndreRelasjon, kanStyreVedlegg, sjekkRelasjon, synligeIder, foreldreUtenfor } from './regler.js';

const NOKKEL = 'slekt.demo.v5';
const OKT = 'slekt.demo.okt';
const TEGNINGER = 2; // økes når det kommer nye tegninger i eksempelet
const ADMIN = 'demo-admin';

const nyId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
const vent = (ms = 120) => new Promise((r) => setTimeout(r, ms));
const kopi = (x) => JSON.parse(JSON.stringify(x));

const TYPER = {
  forelder: ['biologisk', 'adoptiv', 'ste', 'foster'],
  partner: ['gift', 'forlovet', 'samboer', 'kjaerester', 'partner']
};

function blobTilDataUrl(blob) {
  return new Promise((ok, feil) => {
    const r = new FileReader();
    r.onload = () => ok(r.result);
    r.onerror = feil;
    r.readAsDataURL(blob);
  });
}

export class DemoApi {
  constructor() {
    this.erDemo = true;
    this.lyttere = [];
    this.db = this.les();
  }

  les() {
    try {
      const lagret = JSON.parse(localStorage.getItem(NOKKEL));
      if (lagret && lagret.personer && lagret.relasjoner) return this.medTegninger(lagret);
    } catch { /* starter på nytt */ }
    return {
      personer: kopi(DEMO_PERSONER),
      relasjoner: kopi(DEMO_RELASJONER),
      bilder: kopi(DEMO_TEGNINGER),
      tegninger: TEGNINGER,
      invitasjoner: [],
      medlemmer: [{ brukerId: ADMIN, rolle: 'admin' }],
      brukere: {},
      endringer: [],
      ikkeSamme: [],
      privat: {}
    };
  }

  /** De som prøvde eksempelet før tegningene kom, får dem også. Det de har slettet siden, kommer ikke tilbake. */
  medTegninger(db) {
    if (db.tegninger === TEGNINGER) return db;
    const har = new Set((db.bilder ||= []).map((b) => b.id));
    const personer = new Set(db.personer.map((p) => p.id));
    db.bilder.push(...kopi(DEMO_TEGNINGER).filter((t) => !har.has(t.id) && personer.has(t.personId)));
    db.tegninger = TEGNINGER;
    return db;
  }

  skriv() {
    try {
      localStorage.setItem(NOKKEL, JSON.stringify(this.db));
    } catch {
      throw new Error('Nettleseren har ikke mer plass til demo-data. Prøv mindre bilder.');
    }
  }

  nullstill() {
    localStorage.removeItem(NOKKEL);
    this.db = this.les();
  }

  brukerId() {
    return localStorage.getItem(OKT) || (vilHaDemo() ? ADMIN : null); // med ?demo er man inne med en gang
  }

  medlem() {
    const id = this.brukerId();
    return this.db.medlemmer.find((x) => x.brukerId === id) || null;
  }

  /** Den som er logget inn. Medlemmer har med `egenSlekt`: dem de kan endre (se kanRedigere i regler.js). */
  meg() {
    const id = this.brukerId();
    const m = this.medlem();
    const p = this.db.personer.find((x) => x.brukerId === id && !x.slettet);
    const meg = { brukerId: id, rolle: m ? m.rolle : null, personId: p ? p.id : null };
    if (m && m.rolle !== 'admin') meg.egenSlekt = synligeIder(this.db.personer, this.db.relasjoner, meg.personId, id, m.ekstra || []);
    return meg;
  }

  er_admin() {
    const m = this.medlem();
    return !!m && m.rolle === 'admin';
  }

  /** Slekta slik den er nå (uten slettede), til regelsjekker */
  slekt() {
    const personer = this.db.personer.filter((p) => !p.slettet).map((p) => fyllUt({ ...p }));
    const slekt = byggSlekt(personer, this.db.relasjoner);
    const { egenSlekt } = this.meg();
    if (egenSlekt) slekt.foreldreUtenfor = foreldreUtenfor(this.db.relasjoner, egenSlekt);
    return slekt;
  }

  logg(tabell, radId, personIder, handling, gammel, ny) {
    this.db.endringer.unshift({
      id: nyId(), tid: new Date().toISOString(), brukerId: this.brukerId(),
      tabell, radId, personIder, handling, gammel: gammel ? kopi(gammel) : null, ny: ny ? kopi(ny) : null
    });
    this.db.endringer.length = Math.min(this.db.endringer.length, 500);
  }

  // ---------- Innlogging ----------
  async hentBruker() {
    const id = this.brukerId();
    if (!id) return null;
    const epost = Object.keys(this.db.brukere).find((e) => this.db.brukere[e] === id) || 'demo@eksempel.no';
    return { id, epost };
  }

  paaInnloggingEndret(cb) {
    this.lyttere.push(cb);
  }

  async sendKode(epost) {
    await vent(300);
    this.ventendeEpost = epost;
  }

  async bekreftKode(epost) {
    await vent(300);
    epost = epost.toLowerCase();
    let id = this.db.brukere[epost];
    if (!id) {
      // Med en ventende invitasjon (lenke eller e-post) blir du en ny bruker, ellers logger du inn som admin
      id = localStorage.getItem(nokkel('slekt.invitasjon')) || (await this.epostErInvitert(epost)) ? 'demo:' + epost : ADMIN;
      this.db.brukere[epost] = id;
      this.skriv();
    }
    localStorage.setItem(OKT, id);
  }

  harLagretInnlogging() {
    return !!this.brukerId();
  }

  async loggUt() {
    localStorage.removeItem(OKT);
    this.lyttere.forEach((cb) => setTimeout(cb, 0));
  }

  async hentMeg() {
    const { egenSlekt, ...meg } = this.meg();
    if (!meg.rolle) return { medlem: false, brukerId: meg.brukerId };
    // Som i databasen: slekta følger bare med når medlemmet ser flere enn den («Ser hele treet»)
    return { medlem: true, ...meg, ...(egenSlekt && this.medlem().serAlt ? { egenSlekt } : {}) };
  }

  /** Som i databasen: hvem i slekta mi har foreldre i en annen slekt (som jeg ikke ser)? */
  async hentForeldreUtenfor() {
    const { egenSlekt } = this.meg();
    return egenSlekt ? [...foreldreUtenfor(this.db.relasjoner, egenSlekt)] : [];
  }

  /** Som i databasen: null betyr at brukeren ser alle, ellers et Set med dem brukeren ser */
  synlige() {
    const id = this.brukerId();
    const m = this.db.medlemmer.find((x) => x.brukerId === id);
    if (!m) return new Set();
    if (m.rolle === 'admin' || m.serAlt) return null;
    const meg = this.db.personer.find((p) => p.brukerId === id && !p.slettet);
    return synligeIder(this.db.personer, this.db.relasjoner, meg ? meg.id : null, id, m.ekstra || []);
  }

  // ---------- Personer ----------
  async hentPersoner() {
    await vent(60);
    const admin = this.er_admin();
    const ser = this.synlige();
    return this.db.personer.filter((p) => (admin || !p.slettet) && (!ser || ser.has(p.id))).map((p) => ({ ...p, bilde: p.bildeSti || null }));
  }

  async lagrePerson(data) {
    await vent();
    const rad = {};
    for (const felt of Object.keys(PERSONFELT)) {
      if (!(felt in data)) continue;
      const v = data[felt];
      rad[felt] = typeof v === 'string' ? (v.trim() || null) : (v ?? null);
    }
    if ('erDod' in rad) rad.erDod = !!rad.erDod;
    for (const felt of ['fodt', 'dod']) {
      if (rad[felt] && !erDatokode(rad[felt])) throw new Error(`Ugyldig dato: ${rad[felt]}`);
    }
    if (rad.kjonn && !['m', 'k', 'a'].includes(rad.kjonn)) throw new Error('Ugyldig kjønn');
    const meg = this.meg();
    if (data.id) {
      const p = this.db.personer.find((x) => x.id === data.id && !x.slettet);
      if (!p || !kanRedigere(meg, p)) throw new Error('Du har ikke lov til å endre denne personen.');
      const gammel = { ...p };
      Object.assign(p, rad);
      this.logg('personer', p.id, [p.id], 'update', gammel, p);
      this.skriv();
      return { ...p };
    }
    if (!meg.rolle) throw new Error('Du har ikke tilgang.');
    const p = {
      id: nyId(), fornavn: null, mellomnavn: null, etternavn: null, fodenavn: null, andreNavn: null,
      kjonn: null, fodt: null, dod: null, erDod: false, fodested: null, dodssted: null, bosted: null,
      yrke: null, hobbyer: null, historie: null, kilder: null, bildeSti: null,
      brukerId: null, opprettetAv: meg.brukerId, slettet: null, slettetAv: null, ...rad
    };
    this.db.personer.push(p);
    this.logg('personer', p.id, [p.id], 'insert', null, p);
    this.skriv();
    return { ...p };
  }

  async slettPerson(id) {
    await vent();
    const p = this.db.personer.find((x) => x.id === id && !x.slettet);
    if (!p || !kanSlette(this.meg(), p)) throw new Error('Du har ikke lov til å slette denne personen.');
    const gammel = { ...p };
    p.slettet = new Date().toISOString();
    p.slettetAv = this.brukerId();
    this.logg('personer', p.id, [p.id], 'update', gammel, p);
    this.skriv();
  }

  async gjenopprettPerson(id) {
    await vent();
    const p = this.db.personer.find((x) => x.id === id && x.slettet);
    if (!p || !(this.er_admin() || p.slettetAv === this.brukerId())) throw new Error('Du har ikke lov til å gjenopprette denne personen.');
    const gammel = { ...p };
    p.slettet = null;
    p.slettetAv = null;
    p.slattInnI = null;
    this.logg('personer', p.id, [p.id], 'update', gammel, p);
    this.skriv();
  }

  async slettForGodt(id) {
    await vent();
    const p = this.db.personer.find((x) => x.id === id);
    if (!p || !this.er_admin() || !p.slettet) throw new Error('Bare admin kan slette for godt, og bare personer som ligger i papirkurven.');
    for (const r of this.db.relasjoner.filter((x) => x.fra === id || x.til === id)) this.logg('relasjoner', r.id, [r.fra, r.til], 'delete', r, null);
    this.db.relasjoner = this.db.relasjoner.filter((x) => x.fra !== id && x.til !== id);
    this.db.personer = this.db.personer.filter((x) => x.id !== id);
    // Som i databasen: vedlegg som også gjelder andre, blir liggende hos den første av dem
    for (const b of this.db.bilder) {
      if (b.personId === id && (b.ogsa || []).length) [b.personId, ...b.ogsa] = b.ogsa;
      else if ((b.ogsa || []).includes(id)) b.ogsa = b.ogsa.filter((x) => x !== id);
    }
    this.db.bilder = this.db.bilder.filter((b) => b.personId !== id);
    this.db.invitasjoner = this.db.invitasjoner.filter((i) => i.personId !== id);
    this.db.ikkeSamme = (this.db.ikkeSamme || []).filter((x) => x.a !== id && x.b !== id);
    if (this.db.privat) delete this.db.privat[id];
    this.logg('personer', id, [id], 'delete', p, null);
    this.skriv();
  }

  // ---------- Koblinger ----------
  async hentRelasjoner() {
    const ser = this.synlige();
    return this.db.relasjoner.filter((r) => !ser || (ser.has(r.fra) && ser.has(r.til))).map((r) => ({ ...r }));
  }

  async lagreRelasjon(data) {
    await vent(60);
    const slekt = this.slekt();
    const meg = this.meg();
    const gammel = data.id ? this.db.relasjoner.find((x) => x.id === data.id) : null;
    if (data.id && !gammel) throw new Error('Fant ikke koblingen.');
    const r = gammel ? { ...gammel } : {
      id: nyId(), type: data.type, fra: data.fra, til: data.til, variant: null, sikkerhet: 'sikker',
      start: null, slutt: null, avsluttet: null, kilde: null, merknad: null, opprettetAv: meg.brukerId
    };
    for (const felt of ENDRBARE_RELASJONSFELT) {
      if (felt in data) r[felt] = typeof data[felt] === 'string' ? (data[felt].trim() || null) : (data[felt] ?? null);
    }
    if (!TYPER[r.type]) throw new Error('Ukjent type kobling.');
    r.variant = r.variant || TYPER[r.type][0];
    if (!TYPER[r.type].includes(r.variant)) throw new Error('Ugyldig type kobling.');
    if (!['sikker', 'usikker'].includes(r.sikkerhet)) r.sikkerhet = 'sikker';
    if (r.type !== 'partner') r.avsluttet = null;
    if (r.avsluttet && !['skilt', 'separert', 'brudd'].includes(r.avsluttet)) throw new Error('Ugyldig avslutning.');
    for (const felt of ['start', 'slutt']) if (r[felt] && !erDatokode(r[felt])) throw new Error(`Ugyldig dato: ${r[felt]}`);
    if (!kanEndreRelasjon(meg, slekt, r.type, r.fra, r.til)) {
      throw new Error('Du har ikke lov til å endre denne koblingen. Du kan koble sammen personer du selv kan redigere.');
    }
    const feil = sjekkRelasjon(slekt, r);
    if (feil) throw new Error(feil);
    if (gammel) {
      const forrige = { ...gammel };
      Object.assign(gammel, r);
      this.logg('relasjoner', r.id, [r.fra, r.til], 'update', forrige, r);
    } else {
      this.db.relasjoner.push(r);
      this.logg('relasjoner', r.id, [r.fra, r.til], 'insert', null, r);
    }
    this.skriv();
    return { ...r };
  }

  async slettRelasjon(id) {
    await vent(60);
    const r = this.db.relasjoner.find((x) => x.id === id);
    if (!r) return;
    if (!kanEndreRelasjon(this.meg(), this.slekt(), r.type, r.fra, r.til)) throw new Error('Du har ikke lov til å fjerne denne koblingen.');
    this.db.relasjoner = this.db.relasjoner.filter((x) => x.id !== id);
    this.logg('relasjoner', r.id, [r.fra, r.til], 'delete', r, null);
    this.skriv();
  }

  /** Slår sammen to personer som er samme person. `fjernId` flyttes inn i `beholdId`. */
  async slaaSammen(beholdId, fjernId) {
    await vent();
    if (!this.er_admin()) throw new Error('Bare admin kan slå sammen personer.');
    const behold = this.db.personer.find((x) => x.id === beholdId && !x.slettet);
    const fjern = this.db.personer.find((x) => x.id === fjernId && !x.slettet);
    if (!behold || !fjern || beholdId === fjernId) throw new Error('Velg to forskjellige personer.');
    if (behold.brukerId && fjern.brukerId) throw new Error('Begge har egen bruker, og kan ikke slås sammen.');

    // Regn ut de nye koblingene først, så ingenting endres hvis noe ikke går
    const personer = this.db.personer.filter((p) => !p.slettet && p.id !== fjernId).map((p) => fyllUt({ ...p }));
    const ut = this.db.relasjoner.filter((r) => r.fra !== fjernId && r.til !== fjernId).map((r) => ({ ...r }));
    const flyttet = [];
    const mellom = (a, b) => (x) => (x.fra === a && x.til === b) || (x.fra === b && x.til === a);
    for (const r of this.db.relasjoner.filter((x) => x.fra === fjernId || x.til === fjernId)) {
      const ny = { ...r, fra: r.fra === fjernId ? beholdId : r.fra, til: r.til === fjernId ? beholdId : r.til };
      // En kobling mellom de to, eller en som finnes fra før, faller bort
      if (ny.fra === ny.til || ut.some(mellom(ny.fra, ny.til))) {
        flyttet.push([r, null]);
        continue;
      }
      const feil = sjekkRelasjon(byggSlekt(personer, ut), ny);
      if (feil) throw new Error(`Kan ikke slå sammen: ${feil}`);
      ut.push(ny);
      flyttet.push([r, ny]);
    }

    const gammelBehold = { ...behold };
    for (const felt of Object.keys(PERSONFELT)) {
      const tom = behold[felt] == null || behold[felt] === '' || behold[felt] === false;
      if (tom && fjern[felt]) behold[felt] = fjern[felt];
      else if ((felt === 'historie' || felt === 'kilder') && fjern[felt] && fjern[felt] !== behold[felt]) {
        behold[felt] = `${behold[felt]}\n\n${fjern[felt]}`;
      }
    }
    if (!behold.brukerId && fjern.brukerId) {
      behold.brukerId = fjern.brukerId;
      fjern.brukerId = null;
    }
    this.db.relasjoner = ut;
    for (const [gammel, ny] of flyttet) {
      this.logg('relasjoner', gammel.id, [gammel.fra, gammel.til], ny ? 'update' : 'delete', gammel, ny);
    }
    // Private notater legges sammen som historie og kilder
    const pr = this.db.privat || (this.db.privat = {});
    if (pr[fjernId]) {
      const b = pr[beholdId] || {};
      const slaa = (x, y) => (!y || y === x ? x : !x ? y : `${x}\n\n${y}`);
      pr[beholdId] = { ...b, tekst: slaa(b.tekst, pr[fjernId].tekst), kilder: slaa(b.kilder, pr[fjernId].kilder), endret: new Date().toISOString() };
    }
    // Tilgang til slekta til den som slås inn, gjelder nå den som beholdes
    for (const m of this.db.medlemmer) {
      if ((m.ekstra || []).includes(fjernId)) m.ekstra = [...new Set(m.ekstra.map((x) => (x === fjernId ? beholdId : x)))];
    }
    for (const b of this.db.bilder) {
      if (b.personId === fjernId) b.personId = beholdId;
      if ((b.ogsa || []).length) b.ogsa = [...new Set(b.ogsa.map((x) => (x === fjernId ? beholdId : x)))].filter((x) => x !== b.personId);
    }
    this.db.invitasjoner = this.db.invitasjoner.filter((i) => i.personId !== fjernId || i.brukt);
    const gammelFjern = { ...fjern };
    fjern.slettet = new Date().toISOString();
    fjern.slettetAv = this.brukerId();
    fjern.slattInnI = beholdId;
    this.logg('personer', behold.id, [behold.id], 'update', gammelBehold, behold);
    this.logg('personer', fjern.id, [fjern.id], 'update', gammelFjern, fjern);
    this.skriv();
  }

  /** Par fra «Kanskje samme person» som er sjekket og ikke er samme person */
  async hentIkkeSamme() {
    if (!this.er_admin()) return [];
    return (this.db.ikkeSamme || []).map((x) => ({ ...x }));
  }

  async markerIkkeSamme(a, b) {
    await vent(60);
    if (!this.er_admin()) throw new Error('Bare admin kan gjøre dette.');
    if (!a || !b || a === b) throw new Error('Velg to forskjellige personer.');
    if (![a, b].every((id) => this.db.personer.some((p) => p.id === id))) throw new Error('Fant ikke personen.');
    this.db.ikkeSamme = this.db.ikkeSamme || [];
    if (this.db.ikkeSamme.some((x) => (x.a === a && x.b === b) || (x.a === b && x.b === a))) return;
    this.db.ikkeSamme.push({ id: nyId(), a, b, avgjortAv: this.brukerId(), avgjort: new Date().toISOString() });
    this.skriv();
  }

  async angreIkkeSamme(id) {
    await vent(60);
    if (!this.er_admin()) throw new Error('Bare admin kan gjøre dette.');
    this.db.ikkeSamme = (this.db.ikkeSamme || []).filter((x) => x.id !== id);
    this.skriv();
  }

  async hentEndringer(grense = 60, personId = null, fra = 0) {
    if (!this.er_admin()) return [];
    const alle = personId ? this.db.endringer.filter((e) => (e.personIder || []).includes(personId)) : this.db.endringer;
    return kopi(alle.slice(fra, fra + grense));
  }

  // ---------- Bilder og vedlegg ----------
  async lastOppProfilbilde(person, blob) {
    const url = await blobTilDataUrl(blob);
    await this.lagrePerson({ id: person.id, bildeSti: url });
    return url;
  }

  vedleggUt(b) {
    return { type: 'bilde', tekst: null, dato: null, kilde: null, lenke: null, ogsa: [], opprettet: null, opprettetAv: null, privat: false, ...kopi(b), sti: b.sti || null, url: b.sti || null };
  }

  /** Som i databasen: private vedlegg ser bare admin, og andre ser bare vedlegg om noen de ser */
  kanSeVedlegg(b, ser = this.synlige()) {
    if (b.privat && !this.er_admin()) return false;
    return !ser || ser.has(b.personId) || (b.ogsa || []).some((x) => ser.has(x));
  }

  /** Samme regler som i databasen */
  sjekkVedlegg(v) {
    const p = this.db.personer.find((x) => x.id === v.personId && !x.slettet);
    if (!p || !kanRedigere(this.meg(), p)) throw new Error('Du har ikke lov til å endre denne personen.');
    if (!['bilde', 'avis', 'dokument'].includes(v.type)) throw new Error('Ugyldig type vedlegg.');
    if (v.dato && !erDatokode(v.dato)) throw new Error(`Ugyldig dato: ${v.dato}`);
    if (v.lenke && !/^https?:\/\//i.test(v.lenke)) throw new Error('Lenken må begynne med https:// eller http://.');
    if (!v.sti && !v.lenke) throw new Error('Et vedlegg trenger en fil eller en lenke.');
    if (v.privat && !this.er_admin()) throw new Error('Bare admin kan lage private vedlegg.');
  }

  /** Som i databasen: endre og slette kan bare admin, den som la vedlegget inn, og den som råder over siden */
  sjekkStyring(b) {
    const p = this.db.personer.find((x) => x.id === b.personId && !x.slettet);
    if (!p || !kanStyreVedlegg(this.meg(), b, p)) throw new Error('Du kan bare endre og slette vedlegg du selv har lagt inn.');
  }

  async hentVedlegg(personId) {
    const ser = this.synlige();
    return this.db.bilder.filter((b) => (b.personId === personId || (b.ogsa || []).includes(personId)) && this.kanSeVedlegg(b, ser))
      .map((b) => this.vedleggUt(b));
  }

  hentBilder(personId) {
    return this.hentVedlegg(personId);
  }

  async hentAlleVedlegg() {
    const ser = this.synlige();
    return this.db.bilder.filter((b) => this.kanSeVedlegg(b, ser)).map((b) => ({ ...this.vedleggUt(b), url: null }));
  }

  async leggTilVedlegg(personId, { fil = null, filtype = 'jpg', ...felt } = {}) {
    const v = { id: nyId(), personId, sti: fil ? await blobTilDataUrl(fil) : null, type: 'bilde', ogsa: [], privat: false, opprettet: new Date().toISOString(), opprettetAv: this.brukerId() };
    for (const k of ['type', 'tekst', 'dato', 'kilde', 'lenke']) if (k in felt) v[k] = (typeof felt[k] === 'string' ? felt[k].trim() : felt[k]) || (k === 'type' ? 'bilde' : null);
    if (felt.ogsa) v.ogsa = [...new Set(felt.ogsa)];
    if ('privat' in felt) v.privat = !!felt.privat;
    this.sjekkVedlegg(v);
    this.db.bilder.push(v);
    this.skriv();
    return this.vedleggUt(v);
  }

  async leggTilBilde(personId, blob, tekst) {
    return this.leggTilVedlegg(personId, { fil: blob, tekst });
  }

  async endreVedlegg(gammel, { fil = null, filtype = 'jpg', ...felt } = {}) {
    const b = this.db.bilder.find((x) => x.id === gammel.id);
    if (!b) throw new Error('Fant ikke vedlegget.');
    const v = { ...b };
    for (const k of ['type', 'tekst', 'dato', 'kilde', 'lenke']) if (k in felt) v[k] = (typeof felt[k] === 'string' ? felt[k].trim() : felt[k]) || (k === 'type' ? 'bilde' : null);
    if ('ogsa' in felt) v.ogsa = [...new Set(felt.ogsa || [])];
    if ('privat' in felt) v.privat = !!felt.privat;
    if (b.privat && !this.er_admin()) throw new Error('Fant ikke vedlegget.');
    this.sjekkStyring(b);
    if (fil) v.sti = await blobTilDataUrl(fil);
    this.sjekkVedlegg(v);
    Object.assign(b, v);
    this.skriv();
    return this.vedleggUt(b);
  }

  async slettVedlegg(v) {
    const b = this.db.bilder.find((x) => x.id === v.id);
    if (b && b.privat && !this.er_admin()) throw new Error('Fant ikke vedlegget.');
    if (b) this.sjekkStyring(b);
    this.db.bilder = this.db.bilder.filter((x) => x.id !== v.id);
    this.skriv();
  }

  slettBilde(v) {
    return this.slettVedlegg(v);
  }

  // ---------- Invitasjoner ----------
  async lesInvitasjon(kode) {
    const inv = this.db.invitasjoner.find((i) => i.kode === kode);
    if (!inv) return null;
    const p = this.db.personer.find((x) => x.id === inv.personId && !x.slettet);
    return { navn: p ? (fulltNavn(p) || 'Ukjent') : '?', gyldig: !inv.brukt && !!p && !p.brukerId };
  }

  async brukInvitasjon(kode) {
    await vent();
    const uid = this.brukerId();
    const inv = this.db.invitasjoner.find((i) => i.kode === kode);
    if (!inv) throw new Error('Ugyldig invitasjon');
    if (inv.brukt) {
      if (inv.bruktAv === uid) return inv.personId;
      throw new Error('Invitasjonen er allerede brukt');
    }
    if (this.db.personer.some((p) => p.brukerId === uid)) throw new Error('Du har allerede en karakter i treet');
    const p = this.db.personer.find((x) => x.id === inv.personId && !x.slettet);
    if (!p || p.brukerId) throw new Error('Denne karakteren har allerede en bruker');
    p.brukerId = uid;
    if (!this.db.medlemmer.some((m) => m.brukerId === uid)) this.db.medlemmer.push({ brukerId: uid, rolle: 'medlem' });
    inv.brukt = new Date().toISOString();
    inv.bruktAv = uid;
    this.skriv();
    return p.id;
  }

  async lagInvitasjon(personId) {
    const inv = {
      kode: nyId().replace(/-/g, ''),
      personId,
      opprettet: new Date().toISOString(),
      utloper: new Date(Date.now() + 30 * 864e5).toISOString(),
      brukt: null
    };
    this.db.invitasjoner.unshift(inv);
    this.skriv();
    return inv;
  }

  async hentInvitasjoner() {
    return this.db.invitasjoner.map((i) => ({ ...i }));
  }

  async slettInvitasjon(kode) {
    this.db.invitasjoner = this.db.invitasjoner.filter((i) => i.kode !== kode);
    this.skriv();
  }

  async koblEpost(personId, epost) {
    await vent();
    if (!this.er_admin()) throw new Error('Bare admin kan koble e-post.');
    const e = String(epost || '').trim().toLowerCase();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(e)) throw new Error('Skriv en gyldig e-postadresse.');
    const p = this.db.personer.find((x) => x.id === personId && !x.slettet);
    if (!p) throw new Error('Fant ikke personen.');
    const navn = (id) => fulltNavn(this.db.personer.find((x) => x.id === id) || {}) || 'Ukjent';
    const uid = this.db.brukere[e];
    if (uid && p.brukerId === uid) return 'koblet';
    if (p.brukerId) throw new Error(`${navn(p.id)} er allerede koblet til en annen e-post.`);
    const naa = Date.now();
    if (uid) {
      const annen = this.db.personer.find((x) => x.brukerId === uid);
      if (annen) throw new Error(`E-posten ${e} er allerede koblet til ${navn(annen.id)}.`);
      p.brukerId = uid;
      if (!this.db.medlemmer.some((m) => m.brukerId === uid)) this.db.medlemmer.push({ brukerId: uid, rolle: 'medlem' });
      for (const i of this.db.invitasjoner) if (i.personId === p.id && !i.brukt) { i.brukt = new Date().toISOString(); i.bruktAv = uid; }
      this.skriv();
      return 'koblet';
    }
    const venter = this.db.invitasjoner.find((i) => i.epost === e && !i.brukt && new Date(i.utloper) > naa && i.personId !== p.id);
    if (venter) throw new Error(`E-posten ${e} venter allerede på å bli koblet til ${navn(venter.personId)}.`);
    this.db.invitasjoner = this.db.invitasjoner.filter((i) => !(i.personId === p.id && i.epost && !i.brukt));
    this.db.invitasjoner.unshift({
      kode: nyId().replace(/-/g, ''), personId: p.id, epost: e, opprettet: new Date().toISOString(),
      utloper: new Date(naa + 365 * 864e5).toISOString(), brukt: null
    });
    this.skriv();
    return 'venter';
  }

  async brukEpostInvitasjon() {
    const bruker = await this.hentBruker();
    if (!bruker) return null;
    const inv = this.db.invitasjoner.find((i) => i.epost && i.epost === bruker.epost.toLowerCase() && !i.brukt && new Date(i.utloper) > Date.now());
    return inv ? this.brukInvitasjon(inv.kode) : null;
  }

  async epostErInvitert(epost) {
    const e = String(epost || '').trim().toLowerCase();
    return this.db.invitasjoner.some((i) => i.epost === e && !i.brukt && new Date(i.utloper) > Date.now());
  }

  async hentMedlemmer() {
    return this.db.medlemmer.map((m) => ({ serAlt: false, ...m, ekstra: [...(m.ekstra || [])] }));
  }

  /** La et medlem se slekta til en person til (bare admin) */
  async leggTilSlekt(brukerId, personId) {
    if (!this.er_admin()) throw new Error('Bare admin kan gjøre dette.');
    const m = this.db.medlemmer.find((x) => x.brukerId === brukerId);
    if (!m || !this.db.personer.some((p) => p.id === personId)) throw new Error('Fant ikke medlemmet eller personen.');
    m.ekstra = [...new Set([...(m.ekstra || []), personId])];
    this.skriv();
  }

  async fjernSlekt(brukerId, personId) {
    if (!this.er_admin()) throw new Error('Bare admin kan gjøre dette.');
    const m = this.db.medlemmer.find((x) => x.brukerId === brukerId);
    if (m) m.ekstra = (m.ekstra || []).filter((x) => x !== personId);
    this.skriv();
  }

  /** «Ser hele treet» for et medlem (bare admin) */
  async settSerAlt(brukerId, serAlt) {
    if (!this.er_admin()) throw new Error('Bare admin kan gjøre dette.');
    const m = this.db.medlemmer.find((x) => x.brukerId === brukerId);
    if (m) m.serAlt = !!serAlt;
    this.skriv();
  }

  // ---------- Private notater (bare admin) ----------
  async hentPrivat(personId) {
    if (!this.er_admin()) return null;
    const x = (this.db.privat || {})[personId];
    return x ? { tekst: x.tekst || null, kilder: x.kilder || null, endret: x.endret || null } : null;
  }

  async lagrePrivat(personId, { tekst = '', kilder = '' } = {}) {
    await vent(60);
    if (!this.er_admin()) throw new Error('Bare admin kan skrive private notater.');
    if (!this.db.personer.some((p) => p.id === personId)) throw new Error('Fant ikke personen.');
    const pr = this.db.privat || (this.db.privat = {});
    const t = String(tekst || '').trim();
    const k = String(kilder || '').trim();
    if (!t && !k) delete pr[personId];
    else pr[personId] = { tekst: t || null, kilder: k || null, endret: new Date().toISOString() };
    this.skriv();
  }

  async settRolle(brukerId, rolle) {
    const m = this.db.medlemmer.find((x) => x.brukerId === brukerId);
    if (m) m.rolle = rolle;
    this.skriv();
  }
}
