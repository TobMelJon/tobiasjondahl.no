// Demo-modus: samme grensesnitt som SupabaseApi, men alt lagres i nettleserens localStorage.
import { PERSONFELT } from './felt.js';
import { DEMO_PERSONER } from './demo-data.js';

const NOKKEL = 'slekt.demo.v3';
const OKT = 'slekt.demo.okt';
const ADMIN = 'demo-admin';

const nyId = () => (crypto.randomUUID ? crypto.randomUUID() : String(Date.now() + Math.random()));
const vent = (ms = 120) => new Promise((r) => setTimeout(r, ms));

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
      if (lagret && lagret.personer) return lagret;
    } catch { /* starter på nytt */ }
    return {
      personer: DEMO_PERSONER.map((p) => ({ ...p })),
      bilder: [],
      invitasjoner: [],
      medlemmer: [{ brukerId: ADMIN, rolle: 'admin' }],
      brukere: {}
    };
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
    return localStorage.getItem(OKT);
  }

  er_admin() {
    return this.db.medlemmer.some((m) => m.brukerId === this.brukerId() && m.rolle === 'admin');
  }

  kanRedigere(p) {
    const uid = this.brukerId();
    return this.er_admin() || p.brukerId === uid || (!p.brukerId && p.opprettetAv === uid);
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
      // Med en ventende invitasjon blir du en ny bruker, ellers logger du inn som admin
      id = localStorage.getItem('slekt.invitasjon') ? 'demo:' + epost : ADMIN;
      this.db.brukere[epost] = id;
      this.skriv();
    }
    localStorage.setItem(OKT, id);
  }

  async loggUt() {
    localStorage.removeItem(OKT);
    this.lyttere.forEach((cb) => setTimeout(cb, 0));
  }

  async hentMeg() {
    const id = this.brukerId();
    const m = this.db.medlemmer.find((x) => x.brukerId === id);
    if (!m) return { medlem: false, brukerId: id };
    const p = this.db.personer.find((x) => x.brukerId === id);
    return { medlem: true, rolle: m.rolle, brukerId: id, personId: p ? p.id : null };
  }

  // ---------- Personer ----------
  async hentPersoner() {
    await vent(60);
    return this.db.personer.map((p) => ({ ...p, bilde: p.bildeSti || null }));
  }

  async lagrePerson(data) {
    await vent();
    const rad = {};
    for (const felt of Object.keys(PERSONFELT)) if (felt in data) rad[felt] = data[felt] === '' ? null : data[felt];
    if (data.id) {
      const p = this.db.personer.find((x) => x.id === data.id);
      if (!p || !this.kanRedigere(p)) throw new Error('Du har ikke lov til å endre denne personen.');
      Object.assign(p, rad);
      this.skriv();
      return { ...p };
    }
    const p = { id: nyId(), brukerId: null, opprettetAv: this.brukerId(), ...rad };
    this.db.personer.push(p);
    this.skriv();
    return { ...p };
  }

  async slettPerson(id) {
    await vent();
    const p = this.db.personer.find((x) => x.id === id);
    if (!p || !(this.er_admin() || (!p.brukerId && p.opprettetAv === this.brukerId()))) {
      throw new Error('Du har ikke lov til å slette denne personen.');
    }
    this.db.personer = this.db.personer.filter((x) => x.id !== id);
    for (const x of this.db.personer) {
      if (x.far === id) x.far = null;
      if (x.mor === id) x.mor = null;
      if (x.partner === id) x.partner = null;
    }
    this.db.bilder = this.db.bilder.filter((b) => b.personId !== id);
    this.db.invitasjoner = this.db.invitasjoner.filter((i) => i.personId !== id);
    this.skriv();
  }

  async lastOppProfilbilde(person, blob) {
    const url = await blobTilDataUrl(blob);
    await this.lagrePerson({ id: person.id, bildeSti: url });
    return url;
  }

  async hentBilder(personId) {
    return this.db.bilder.filter((b) => b.personId === personId).map((b) => ({ ...b, url: b.sti }));
  }

  async leggTilBilde(personId, blob, tekst) {
    const sti = await blobTilDataUrl(blob);
    this.db.bilder.push({ id: nyId(), personId, sti, tekst: tekst || null });
    this.skriv();
  }

  async slettBilde(bilde) {
    this.db.bilder = this.db.bilder.filter((b) => b.id !== bilde.id);
    this.skriv();
  }

  // ---------- Invitasjoner ----------
  async lesInvitasjon(kode) {
    const inv = this.db.invitasjoner.find((i) => i.kode === kode);
    if (!inv) return null;
    const p = this.db.personer.find((x) => x.id === inv.personId);
    return { navn: p ? p.navn : '?', gyldig: !inv.brukt && p && !p.brukerId };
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
    const p = this.db.personer.find((x) => x.id === inv.personId);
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

  async hentMedlemmer() {
    return this.db.medlemmer.map((m) => ({ ...m }));
  }

  async settRolle(brukerId, rolle) {
    const m = this.db.medlemmer.find((x) => x.brukerId === brukerId);
    if (m) m.rolle = rolle;
    this.skriv();
  }
}
