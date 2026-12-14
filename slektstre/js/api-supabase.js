// Datalag mot Supabase (innlogging, database og bildelagring)
import { PERSONFELT } from './felt.js';

const BOTTE = 'bilder';
const URL_GYLDIG_SEK = 6 * 60 * 60;

function feilVed(res) {
  if (res.error) throw new Error(oversett(res.error.message));
  return res.data;
}

function oversett(tekst) {
  const t = String(tekst || '');
  if (/signups not allowed|user not found/i.test(t)) return 'Fant ingen bruker med den e-posten. Du trenger en invitasjonslenke for å bli med.';
  if (/token has expired|invalid/i.test(t) && /otp|token/i.test(t)) return 'Koden er feil eller har gått ut. Prøv å sende en ny.';
  if (/rate limit|security purposes/i.test(t)) return 'For mange forsøk. Vent litt og prøv igjen.';
  return t;
}

function fraRad(r) {
  return {
    id: r.id, navn: r.navn, kjonn: r.kjonn, fodt: r.fodt, dod: r.dod, fodested: r.fodested,
    bosted: r.bosted, yrke: r.yrke, hobbyer: r.hobbyer, historie: r.historie,
    bildeSti: r.bilde_sti, bilde: null,
    far: r.far_id, mor: r.mor_id, partner: r.partner_id,
    brukerId: r.bruker_id, opprettetAv: r.opprettet_av
  };
}

function tilRad(p) {
  const rad = {};
  for (const [felt, kolonne] of Object.entries(PERSONFELT)) {
    if (felt in p) rad[kolonne] = p[felt] === '' ? null : p[felt];
  }
  return rad;
}

export class SupabaseApi {
  constructor(klient) {
    this.sb = klient;
    this.erDemo = false;
  }

  async hentBruker() {
    const { data } = await this.sb.auth.getSession();
    const u = data.session && data.session.user;
    return u ? { id: u.id, epost: u.email } : null;
  }

  paaInnloggingEndret(cb) {
    this.sb.auth.onAuthStateChange((hendelse) => {
      if (hendelse === 'SIGNED_IN' || hendelse === 'SIGNED_OUT') setTimeout(cb, 0);
    });
  }

  async sendKode(epost, { nyBruker = false } = {}) {
    const omdirigering = location.origin + location.pathname;
    feilVed(await this.sb.auth.signInWithOtp({
      email: epost,
      options: { shouldCreateUser: nyBruker, emailRedirectTo: omdirigering }
    }));
  }

  async bekreftKode(epost, kode) {
    feilVed(await this.sb.auth.verifyOtp({ email: epost, token: kode, type: 'email' }));
  }

  async loggUt() {
    await this.sb.auth.signOut();
  }

  async hentMeg() {
    const bruker = await this.hentBruker();
    if (!bruker) return { medlem: false };
    const medlem = feilVed(await this.sb.from('medlemmer').select('rolle').eq('bruker_id', bruker.id).maybeSingle());
    if (!medlem) return { medlem: false, brukerId: bruker.id };
    const person = feilVed(await this.sb.from('personer').select('id').eq('bruker_id', bruker.id).maybeSingle());
    return { medlem: true, rolle: medlem.rolle, brukerId: bruker.id, personId: person ? person.id : null };
  }

  async hentPersoner() {
    const rader = feilVed(await this.sb.from('personer').select('*').order('opprettet'));
    const personer = rader.map(fraRad);
    const stier = personer.map((p) => p.bildeSti).filter(Boolean);
    if (stier.length) {
      const urler = feilVed(await this.sb.storage.from(BOTTE).createSignedUrls(stier, URL_GYLDIG_SEK));
      const etterSti = new Map(urler.filter((u) => u.signedUrl).map((u) => [u.path, u.signedUrl]));
      for (const p of personer) p.bilde = etterSti.get(p.bildeSti) || null;
    }
    return personer;
  }

  async lagrePerson(p) {
    const rad = tilRad(p);
    const svar = p.id
      ? await this.sb.from('personer').update(rad).eq('id', p.id).select().single()
      : await this.sb.from('personer').insert(rad).select().single();
    if (svar.error && /0 rows/i.test(`${svar.error.message} ${svar.error.details || ''}`)) {
      throw new Error('Du har ikke lov til å endre denne personen.');
    }
    return fraRad(feilVed(svar));
  }

  async slettPerson(id) {
    const slettet = feilVed(await this.sb.from('personer').delete().eq('id', id).select('id'));
    if (!slettet.length) throw new Error('Du har ikke lov til å slette denne personen.');
  }

  async lastOpp(personId, blob) {
    const sti = `${personId}/${crypto.randomUUID()}.jpg`;
    feilVed(await this.sb.storage.from(BOTTE).upload(sti, blob, { contentType: 'image/jpeg' }));
    return sti;
  }

  async lastOppProfilbilde(person, blob) {
    const sti = await this.lastOpp(person.id, blob);
    await this.lagrePerson({ id: person.id, bildeSti: sti });
    if (person.bildeSti) await this.sb.storage.from(BOTTE).remove([person.bildeSti]);
    return sti;
  }

  async hentBilder(personId) {
    const rader = feilVed(await this.sb.from('person_bilder').select('*').eq('person_id', personId).order('opprettet'));
    if (!rader.length) return [];
    const urler = feilVed(await this.sb.storage.from(BOTTE).createSignedUrls(rader.map((r) => r.sti), URL_GYLDIG_SEK));
    const etterSti = new Map(urler.map((u) => [u.path, u.signedUrl]));
    return rader.map((r) => ({ id: r.id, sti: r.sti, tekst: r.tekst, url: etterSti.get(r.sti) }));
  }

  async leggTilBilde(personId, blob, tekst) {
    const sti = await this.lastOpp(personId, blob);
    feilVed(await this.sb.from('person_bilder').insert({ person_id: personId, sti, tekst: tekst || null }));
  }

  async slettBilde(bilde) {
    feilVed(await this.sb.from('person_bilder').delete().eq('id', bilde.id));
    await this.sb.storage.from(BOTTE).remove([bilde.sti]);
  }

  async lesInvitasjon(kode) {
    const rader = feilVed(await this.sb.rpc('les_invitasjon', { p_kode: kode }));
    return rader && rader.length ? rader[0] : null;
  }

  async brukInvitasjon(kode) {
    return feilVed(await this.sb.rpc('bruk_invitasjon', { p_kode: kode }));
  }

  async lagInvitasjon(personId) {
    const rad = feilVed(await this.sb.from('invitasjoner').insert({ person_id: personId }).select().single());
    return { kode: rad.kode, personId: rad.person_id, utloper: rad.utloper };
  }

  async hentInvitasjoner() {
    const rader = feilVed(await this.sb.from('invitasjoner').select('*').order('opprettet', { ascending: false }));
    return rader.map((r) => ({ kode: r.kode, personId: r.person_id, opprettet: r.opprettet, utloper: r.utloper, brukt: r.brukt }));
  }

  async slettInvitasjon(kode) {
    feilVed(await this.sb.from('invitasjoner').delete().eq('kode', kode));
  }

  async hentMedlemmer() {
    const rader = feilVed(await this.sb.from('medlemmer').select('*'));
    return rader.map((r) => ({ brukerId: r.bruker_id, rolle: r.rolle }));
  }

  async settRolle(brukerId, rolle) {
    feilVed(await this.sb.from('medlemmer').update({ rolle }).eq('bruker_id', brukerId));
  }
}
