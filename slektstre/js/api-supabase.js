// Datalag mot Supabase (innlogging, database og bildelagring).
// Samme grensesnitt som DemoApi. Reglene håndheves i databasen (supabase/oppsett.sql).
import { PERSONFELT, RELASJONSFELT, ENDRBARE_RELASJONSFELT } from './felt.js';

const BOTTE = 'bilder';
const URL_GYLDIG_SEK = 6 * 60 * 60;
const IKKE_LOV = 'Du har ikke lov til å gjøre dette.';

function feilVed(res) {
  if (res.error) throw new Error(oversett(res.error.message));
  return res.data;
}

/** Gjør tekniske feilmeldinger fra Supabase om til noe folk forstår */
function oversett(tekst) {
  const t = String(tekst || '');
  if (/signups not allowed|user not found/i.test(t)) return 'Fant ingen bruker med den e-posten. Du trenger en invitasjonslenke for å bli med.';
  if (/token has expired|invalid/i.test(t) && /otp|token/i.test(t)) return 'Koden er feil eller har gått ut. Prøv å sende en ny.';
  if (/rate limit|security purposes/i.test(t)) return 'For mange forsøk. Vent litt og prøv igjen.';
  if (/(fodt|dod|start_dato|slutt_dato)_check/.test(t)) return 'Ugyldig dato. Skriv for eksempel 1952, 14.03.1952 eller ca. 1850.';
  if (/kjonn_check/.test(t)) return 'Ugyldig kjønn.';
  if (/relasjoner_ikke_seg_selv/.test(t)) return 'En person kan ikke kobles til seg selv.';
  if (/relasjoner_gyldig_variant/.test(t)) return 'Ugyldig type kobling.';
  if (/relasjoner_(forelder|partner)_unik/.test(t)) return 'Den koblingen finnes allerede.';
  if (/could not find the function/i.test(t)) return 'Databasen mangler en oppdatering. Kjør supabase/oppsett.sql på nytt i Supabase (SQL Editor).';
  if (/row-level security|permission denied/i.test(t)) return IKKE_LOV;
  if (/failed to fetch|networkerror/i.test(t)) return 'Får ikke kontakt med serveren. Sjekk nettet og prøv igjen.';
  return t;
}

const ingenRader = (svar) => svar.error && /0 rows/i.test(`${svar.error.message} ${svar.error.details || ''}`);

// ---------- Rader ↔ appens objekter ----------

function fraRad(r) {
  const p = { id: r.id, bilde: null, brukerId: r.bruker_id, opprettetAv: r.opprettet_av };
  for (const [felt, kolonne] of Object.entries(PERSONFELT)) p[felt] = r[kolonne] ?? null;
  p.erDod = !!r.er_dod;
  p.slettet = r.slettet || null;
  p.slettetAv = r.slettet_av || null;
  p.slattInnI = r.slatt_inn_i || null;
  return p;
}

function tilRad(p) {
  const rad = {};
  for (const [felt, kolonne] of Object.entries(PERSONFELT)) {
    if (!(felt in p)) continue;
    const v = p[felt];
    rad[kolonne] = typeof v === 'string' ? (v.trim() || null) : (v ?? null);
  }
  if ('er_dod' in rad) rad.er_dod = !!rad.er_dod;
  return rad;
}

function relFraRad(r) {
  const k = { id: r.id, opprettetAv: r.opprettet_av };
  for (const [felt, kolonne] of Object.entries(RELASJONSFELT)) k[felt] = r[kolonne] ?? null;
  return k;
}

function relTilRad(k, felter) {
  const rad = {};
  for (const felt of felter) {
    if (!(felt in k)) continue;
    const v = k[felt];
    rad[RELASJONSFELT[felt]] = typeof v === 'string' ? (v.trim() || null) : (v ?? null);
  }
  return rad;
}

export class SupabaseApi {
  constructor(klient) {
    this.sb = klient;
    this.erDemo = false;
  }

  // ---------- Innlogging ----------

  async hentBruker() {
    const { data } = await this.sb.auth.getSession();
    const u = data.session && data.session.user;
    return u ? { id: u.id, epost: u.email } : null;
  }

  paaInnloggingEndret(cb) {
    // Supabase sier «SIGNED_IN» hver gang fanen blir synlig igjen, selv om det er samme bruker.
    // Tegnes siden på nytt da, forsvinner det du holdt på å skrive. Reager bare når brukeren byttes.
    let forrige;
    this.sb.auth.onAuthStateChange((hendelse, okt) => {
      const id = (okt && okt.user && okt.user.id) || null;
      if (hendelse === 'INITIAL_SESSION') { forrige = id; return; }
      if ((hendelse === 'SIGNED_IN' || hendelse === 'SIGNED_OUT') && id !== forrige) {
        forrige = id;
        setTimeout(cb, 0);
      }
    });
  }

  async sendKode(epost, { nyBruker = false, invitasjon = null } = {}) {
    // Invitasjonen følger med i lenken i e-posten. Da virker den selv om lenken åpnes i en annen
    // nettleser enn den invitasjonen ble åpnet i (for eksempel nettleseren inne i e-postappen).
    const omdirigering = location.origin + location.pathname +
      (invitasjon ? '?invitasjon=' + encodeURIComponent(invitasjon) : '');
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
    const person = feilVed(await this.sb.from('personer').select('id').eq('bruker_id', bruker.id).is('slettet', null).maybeSingle());
    return { medlem: true, rolle: medlem.rolle, brukerId: bruker.id, personId: person ? person.id : null };
  }

  // ---------- Personer ----------

  /** Alle personer. Admin får også de som ligger i papirkurven (med `slettet` satt). */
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
    if (ingenRader(svar)) throw new Error('Du har ikke lov til å endre denne personen.');
    return fraRad(feilVed(svar));
  }

  /** Legger personen i papirkurven. Koblingene blir liggende, så det kan angres. */
  async slettPerson(id) {
    feilVed(await this.sb.rpc('slett_person', { p_id: id }));
  }

  async gjenopprettPerson(id) {
    feilVed(await this.sb.rpc('gjenopprett_person', { p_id: id }));
  }

  /** Bare admin, og bare for personer i papirkurven. Bildene slettes også fra lagringen. */
  async slettForGodt(id) {
    const person = feilVed(await this.sb.from('personer').select('bilde_sti').eq('id', id).maybeSingle());
    const bilder = feilVed(await this.sb.from('person_bilder').select('sti').eq('person_id', id));
    const slettet = feilVed(await this.sb.from('personer').delete().eq('id', id).not('slettet', 'is', null).select('id'));
    if (!slettet.length) throw new Error('Bare admin kan slette for godt, og bare personer som ligger i papirkurven.');
    const stier = [person && person.bilde_sti, ...bilder.map((b) => b.sti)].filter(Boolean);
    if (stier.length) await this.sb.storage.from(BOTTE).remove(stier);
  }

  /** Slår sammen to personer som er samme person. `fjernId` flyttes inn i `beholdId`. */
  async slaaSammen(beholdId, fjernId) {
    feilVed(await this.sb.rpc('slaa_sammen', { p_behold: beholdId, p_fjern: fjernId }));
  }

  // ---------- Koblinger ----------

  async hentRelasjoner() {
    const rader = feilVed(await this.sb.from('relasjoner').select('*').order('opprettet'));
    return rader.map(relFraRad);
  }

  /** Ny kobling ({ type, fra, til, … }) eller endring av en som finnes ({ id, … }) */
  async lagreRelasjon(k) {
    let svar;
    if (k.id) {
      svar = await this.sb.from('relasjoner').update(relTilRad(k, ENDRBARE_RELASJONSFELT)).eq('id', k.id).select().single();
      if (ingenRader(svar)) throw new Error('Du har ikke lov til å endre denne koblingen.');
    } else {
      svar = await this.sb.from('relasjoner').insert(relTilRad(k, ['type', 'fra', 'til', ...ENDRBARE_RELASJONSFELT])).select().single();
      if (svar.error && /row-level security/i.test(svar.error.message)) {
        throw new Error('Du har ikke lov til å lage denne koblingen. Du kan koble sammen personer du selv kan redigere.');
      }
    }
    return relFraRad(feilVed(svar));
  }

  async slettRelasjon(id) {
    const slettet = feilVed(await this.sb.from('relasjoner').delete().eq('id', id).select('id'));
    if (!slettet.length) throw new Error('Du har ikke lov til å fjerne denne koblingen.');
  }

  // ---------- Endringslogg (bare admin) ----------

  async hentEndringer(grense = 60, personId = null) {
    let sporring = this.sb.from('endringer').select('*').order('id', { ascending: false }).limit(grense);
    if (personId) sporring = sporring.contains('person_ider', [personId]);
    const rader = feilVed(await sporring);
    return rader.map((e) => {
      const tilApp = e.tabell === 'relasjoner' ? relFraRad : fraRad;
      return {
        id: e.id, tid: e.tid, brukerId: e.bruker_id, tabell: e.tabell, radId: e.rad_id,
        personIder: e.person_ider || [], handling: e.handling,
        gammel: e.gammel ? tilApp(e.gammel) : null,
        ny: e.ny ? tilApp(e.ny) : null
      };
    });
  }

  // ---------- Bilder ----------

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

  // ---------- Invitasjoner og medlemmer ----------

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
    return rader.map((r) => ({ kode: r.kode, personId: r.person_id, opprettet: r.opprettet, utloper: r.utloper, brukt: r.brukt, epost: r.epost || null }));
  }

  /** Admin kobler en e-post til en person. Svarer 'koblet' (med en gang) eller 'venter' (til første innlogging). */
  async koblEpost(personId, epost) {
    return feilVed(await this.sb.rpc('koble_epost', { p_person: personId, p_epost: epost }));
  }

  /** Etter innlogging: venter det en kobling til e-posten, brukes den. Gir person-id eller null. */
  async brukEpostInvitasjon() {
    const { data, error } = await this.sb.rpc('bruk_epost_invitasjon');
    if (error) {
      // Er ikke oppsett.sql kjørt på nytt ennå, finnes ikke funksjonen: da er det bare ingenting å bruke
      if (error.code === 'PGRST202' || /could not find the function/i.test(error.message)) return null;
      throw new Error(oversett(error.message));
    }
    return data || null;
  }

  /** Innloggingssiden: er denne e-posten ventet? Da får den lov til å lage en ny bruker. */
  async epostErInvitert(epost) {
    const { data, error } = await this.sb.rpc('epost_er_invitert', { p_epost: epost });
    return !error && data === true;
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
