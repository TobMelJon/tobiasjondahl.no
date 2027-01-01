// Datalag mot Supabase (innlogging, database og bildelagring).
// Samme grensesnitt som DemoApi. Reglene håndheves i databasen (supabase/oppsett.sql).
import { PERSONFELT, RELASJONSFELT, ENDRBARE_RELASJONSFELT } from './felt.js';
import { hentAlle } from './alle-rader.js';

const BOTTE = 'bilder';
const URL_GYLDIG_SEK = 6 * 60 * 60;
/** Vises på innloggingssiden når e-posten ikke er kjent */
export const IKKE_TILGANG = 'Den e-posten har ikke tilgang ennå. Hør med Tobias.';
const IKKE_LOV = 'Du har ikke lov til å gjøre dette.';

function feilVed(res) {
  if (res.error) throw new Error(oversett(res.error.message));
  return res.data;
}

/** Gjør tekniske feilmeldinger fra Supabase om til noe folk forstår */
function oversett(tekst) {
  const t = String(tekst || '');
  if (/signups not allowed|user not found/i.test(t)) return IKKE_TILGANG;
  // Sperren for nye brukere (bare_inviterte i supabase/oppsett.sql) svarte ikke. Da lages det ingen bruker.
  if (/error running hook/i.test(t)) return 'Får ikke sendt kode akkurat nå. Prøv igjen om litt, eller hør med Tobias.';
  if (/token has expired|invalid/i.test(t) && /otp|token/i.test(t)) return 'Koden er feil eller har gått ut. Prøv å sende en ny.';
  if (/rate limit|security purposes/i.test(t)) return 'For mange forsøk. Vent litt og prøv igjen.';
  if (/(fodt|dod|start_dato|slutt_dato)_check/.test(t)) return 'Ugyldig dato. Skriv for eksempel 1952, 14.03.1952 eller ca. 1850.';
  if (/kjonn_check/.test(t)) return 'Ugyldig kjønn.';
  if (/relasjoner_ikke_seg_selv/.test(t)) return 'En person kan ikke kobles til seg selv.';
  if (/relasjoner_gyldig_variant/.test(t)) return 'Ugyldig type kobling.';
  if (/relasjoner_(forelder|partner)_unik/.test(t)) return 'Den koblingen finnes allerede.';
  if (/person_bilder_dato_check/.test(t)) return 'Ugyldig dato. Skriv for eksempel 1952, 14.03.1952 eller ca. 1850.';
  if (/person_bilder_type_check/.test(t)) return 'Ugyldig type vedlegg.';
  if (/person_bilder_lenke_check/.test(t)) return 'Lenken må begynne med https:// eller http://.';
  if (/person_bilder_fil_eller_lenke/.test(t)) return 'Et vedlegg trenger en fil eller en lenke.';
  if (/could not find the function|could not find the table|could not find the '[^']+' column|column \S+ does not exist/i.test(t)) return 'Databasen mangler en oppdatering. Kjør supabase/oppsett.sql på nytt i Supabase (SQL Editor).';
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

/** Vedlegg (tabellen person_bilder) ↔ appen. Gamle rader uten de nye kolonnene får standardverdier. */
function vedleggFraRad(r, url) {
  return {
    id: r.id, personId: r.person_id, sti: r.sti || null, type: r.type || 'bilde', tekst: r.tekst || null,
    dato: r.dato || null, kilde: r.kilde || null, lenke: r.lenke || null, ogsa: r.ogsa || [],
    opprettet: r.opprettet || null, opprettetAv: r.opprettet_av || null, privat: !!r.privat, url: url || null
  };
}

/** Ved ny rad tas bare det som er fylt ut med, så vanlige bilder kan lagres før databasen er oppdatert */
function vedleggTilRad(felt, alle = false) {
  const rad = {};
  for (const k of ['type', 'tekst', 'dato', 'kilde', 'lenke']) {
    if (!(k in felt)) continue;
    const v = typeof felt[k] === 'string' ? felt[k].trim() : felt[k];
    if (v || alle) rad[k] = v || null;
  }
  if (rad.type === 'bilde' && !alle) delete rad.type;
  if (alle && 'type' in rad && !rad.type) rad.type = 'bilde';
  if ('ogsa' in felt && (alle || (felt.ogsa || []).length)) rad.ogsa = [...new Set(felt.ogsa || [])];
  // «Bare for meg»: sendes bare når admin har tatt stilling til det
  if ('privat' in felt && (alle || felt.privat)) rad.privat = !!felt.privat;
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
    // E-posten har bare en kode (se README). Adressen under er den Supabase ville sendt folk til om malen
    // hadde hatt en lenke. Siden logger aldri inn fra en lenke, men invitasjonen i adressen huskes som ellers.
    const omdirigering = location.origin + location.pathname +
      (invitasjon ? '?invitasjon=' + encodeURIComponent(invitasjon) : '');
    const valg = { shouldCreateUser: nyBruker, emailRedirectTo: omdirigering };
    // Koden fra invitasjonslenken følger med når det skal lages en ny bruker. Databasen slipper bare inviterte til
    // (bare_inviterte i supabase/oppsett.sql), og slik ser den at denne e-posten kommer fra en gyldig lenke.
    if (nyBruker && invitasjon) valg.data = { invitasjon };
    feilVed(await this.sb.auth.signInWithOtp({ email: epost, options: valg }));
  }

  async bekreftKode(epost, kode) {
    feilVed(await this.sb.auth.verifyOtp({ email: epost, token: kode, type: 'email' }));
  }

  /** Ligger det en innlogging lagret i nettleseren? Sier ikke om den fortsatt virker. */
  harLagretInnlogging() {
    try { return !!localStorage.getItem(this.sb.auth.storageKey); } catch { return false; }
  }

  /** Logger ut på alle enheter. Svarer ikke serveren, logges i alle fall denne enheten ut. */
  async loggUt() {
    const { error } = await this.sb.auth.signOut();
    if (error) await this.sb.auth.signOut({ scope: 'local' });
  }

  async hentMeg() {
    const bruker = await this.hentBruker();
    if (!bruker) return { medlem: false };
    const medlem = feilVed(await this.sb.from('medlemmer').select('rolle, ser_alt').eq('bruker_id', bruker.id).maybeSingle());
    if (!medlem) return { medlem: false, brukerId: bruker.id };
    const person = feilVed(await this.sb.from('personer').select('id').eq('bruker_id', bruker.id).is('slettet', null).maybeSingle());
    const meg = { medlem: true, rolle: medlem.rolle, brukerId: bruker.id, personId: person ? person.id : null };
    // «Ser hele treet» gir bare innsyn. Hvem medlemmet kan endre (sin egen slekt), må da hentes for seg.
    // Ellers er alle medlemmet ser, i slekta (se kanRedigere i regler.js).
    if (medlem.rolle !== 'admin' && medlem.ser_alt) meg.egenSlekt = new Set(feilVed(await this.sb.rpc('synlige_ider')) || []);
    return meg;
  }

  /** Hvem i slekta mi har foreldre i en annen slekt (som jeg ikke ser)? Se foreldreUtenfor i regler.js. */
  async hentForeldreUtenfor() {
    return feilVed(await this.sb.rpc('foreldre_utenfor')) || [];
  }

  // ---------- Personer ----------

  /** Alle personer. Admin får også de som ligger i papirkurven (med `slettet` satt). */
  async hentPersoner() {
    const rader = feilVed(await hentAlle((valg) => this.sb.from('personer').select('*', valg).order('opprettet').order('id')));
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
    // Vedlegg som også gjelder andre, flytter databasen til dem; de filene skal ikke slettes
    const bilder = feilVed(await this.sb.from('person_bilder').select('*').eq('person_id', id))
      .filter((b) => !(b.ogsa || []).length);
    const slettet = feilVed(await this.sb.from('personer').delete().eq('id', id).not('slettet', 'is', null).select('id'));
    if (!slettet.length) throw new Error('Bare admin kan slette for godt, og bare personer som ligger i papirkurven.');
    const stier = [person && person.bilde_sti, ...bilder.map((b) => b.sti)].filter(Boolean);
    if (stier.length) await this.sb.storage.from(BOTTE).remove(stier);
  }

  /** Slår sammen to personer som er samme person. `fjernId` flyttes inn i `beholdId`. */
  async slaaSammen(beholdId, fjernId) {
    feilVed(await this.sb.rpc('slaa_sammen', { p_behold: beholdId, p_fjern: fjernId }));
  }

  /** Par fra «Kanskje samme person» som er sjekket og ikke er samme person */
  async hentIkkeSamme() {
    const rader = feilVed(await hentAlle((valg) => this.sb.from('ikke_samme').select('*', valg).order('avgjort').order('id')));
    return rader.map((r) => ({ id: r.id, a: r.person_a, b: r.person_b, avgjortAv: r.avgjort_av, avgjort: r.avgjort }));
  }

  async markerIkkeSamme(a, b) {
    const { error } = await this.sb.from('ikke_samme').insert({ person_a: a, person_b: b });
    // Allerede markert (23505: paret finnes) er greit
    if (error && error.code !== '23505') throw new Error(oversett(error.message));
  }

  async angreIkkeSamme(id) {
    feilVed(await this.sb.from('ikke_samme').delete().eq('id', id));
  }

  // ---------- Fortellinger på tvers av slekta ----------

  /** De fortellingene man får se. Finnes ikke tabellen ennå, er lista tom. */
  async hentFortellinger() {
    const svar = await hentAlle((valg) => this.sb.from('fortellinger').select('*', valg).order('nr').order('id'));
    if (svar.error && ['42P01', 'PGRST205'].includes(svar.error.code)) return [];
    return feilVed(svar).map((r) => ({
      id: r.id, nr: r.nr, tittel: r.tittel, ingress: r.ingress, bilde: r.bilde_id, bildefokus: r.bildefokus, tekst: r.tekst,
      personer: r.personer || [], steder: r.steder || [], fra: r.fra, til: r.til, klar: r.klar
    }));
  }

  // ---------- Private notater (bare admin) ----------

  async hentPrivat(personId) {
    const rad = feilVed(await this.sb.from('person_privat').select('tekst, kilder, endret').eq('person_id', personId).maybeSingle());
    return rad ? { tekst: rad.tekst || null, kilder: rad.kilder || null, endret: rad.endret || null } : null;
  }

  /** Lagrer privat tekst og kilder. Tomt i begge fjerner notatet. */
  async lagrePrivat(personId, { tekst = '', kilder = '' } = {}) {
    const t = String(tekst || '').trim() || null;
    const k = String(kilder || '').trim() || null;
    if (!t && !k) {
      feilVed(await this.sb.from('person_privat').delete().eq('person_id', personId));
      return;
    }
    feilVed(await this.sb.from('person_privat').upsert({ person_id: personId, tekst: t, kilder: k }, { onConflict: 'person_id' }));
  }

  // ---------- Koblinger ----------

  async hentRelasjoner() {
    const rader = feilVed(await hentAlle((valg) => this.sb.from('relasjoner').select('*', valg).order('opprettet').order('id')));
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

  /** De nyeste endringene, `grense` om gangen; `fra` hopper over så mange (for «Vis flere») */
  async hentEndringer(grense = 60, personId = null, fra = 0) {
    let sporring = this.sb.from('endringer').select('*').order('id', { ascending: false }).range(fra, fra + grense - 1);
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

  // ---------- Bilder og vedlegg ----------

  async lastOpp(personId, blob, filtype = 'jpg') {
    const sti = `${personId}/${crypto.randomUUID()}.${filtype}`;
    feilVed(await this.sb.storage.from(BOTTE).upload(sti, blob, { contentType: filtype === 'pdf' ? 'application/pdf' : 'image/jpeg' }));
    return sti;
  }

  async lastOppProfilbilde(person, blob) {
    const sti = await this.lastOpp(person.id, blob);
    await this.lagrePerson({ id: person.id, bildeSti: sti });
    if (person.bildeSti) await this.sb.storage.from(BOTTE).remove([person.bildeSti]);
    return sti;
  }

  /** Vedleggene til en person: de som ligger hos personen, og de som også gjelder personen */
  async hentVedlegg(personId) {
    let svar = await this.sb.from('person_bilder').select('*').or(`person_id.eq.${personId},ogsa.cs.{${personId}}`).order('opprettet');
    // Databasen er ikke oppdatert ennå (ingen «ogsa»): vis bildene som før
    if (svar.error && /ogsa/.test(svar.error.message)) svar = await this.sb.from('person_bilder').select('*').eq('person_id', personId).order('opprettet');
    const rader = feilVed(svar);
    const stier = rader.map((r) => r.sti).filter(Boolean);
    const urler = stier.length ? feilVed(await this.sb.storage.from(BOTTE).createSignedUrls(stier, URL_GYLDIG_SEK)) : [];
    const etterSti = new Map(urler.map((u) => [u.path, u.signedUrl]));
    return rader.map((r) => vedleggFraRad(r, r.sti ? etterSti.get(r.sti) : null));
  }

  hentBilder(personId) {
    return this.hentVedlegg(personId);
  }

  /** Alle vedlegg uten filadresser (importen bruker det for å se hva som finnes) */
  async hentAlleVedlegg() {
    const svar = await hentAlle((valg) => this.sb.from('person_bilder').select('*', valg).order('opprettet').order('id'));
    if (svar.error && /ogsa|column/i.test(svar.error.message)) return [];
    return feilVed(svar).map((r) => vedleggFraRad(r, null));
  }

  /** `fil` er en Blob (JPEG eller PDF, se `filtype`). Uten fil må `lenke` være med. */
  async leggTilVedlegg(personId, { fil = null, filtype = 'jpg', ...felt } = {}) {
    const sti = fil ? await this.lastOpp(personId, fil, filtype) : null;
    const svar = await this.sb.from('person_bilder').insert({ person_id: personId, sti, ...vedleggTilRad(felt) }).select().single();
    if (svar.error && sti) await this.sb.storage.from(BOTTE).remove([sti]);
    return vedleggFraRad(feilVed(svar), null);
  }

  async leggTilBilde(personId, blob, tekst) {
    return this.leggTilVedlegg(personId, { fil: blob, tekst });
  }

  /** Endrer tekst, dato, kilde, lenke, type og hvem det også gjelder. `fil` legger til eller bytter fila. */
  async endreVedlegg(v, { fil = null, filtype = 'jpg', ...felt } = {}) {
    const sti = fil ? await this.lastOpp(v.personId, fil, filtype) : null;
    const rad = vedleggTilRad(felt, true);
    if (sti) rad.sti = sti;
    const svar = await this.sb.from('person_bilder').update(rad).eq('id', v.id).select().single();
    if (svar.error && sti) await this.sb.storage.from(BOTTE).remove([sti]);
    if (ingenRader(svar)) throw new Error('Du har ikke lov til å endre dette vedlegget.');
    const ny = feilVed(svar);
    if (sti && v.sti) await this.sb.storage.from(BOTTE).remove([v.sti]);
    return vedleggFraRad(ny, null);
  }

  async slettVedlegg(v) {
    // Fila slettes bare når raden faktisk ble slettet (databasen sier ikke fra om rader den ikke slipper til)
    const slettet = feilVed(await this.sb.from('person_bilder').delete().eq('id', v.id).select('id'));
    if (!slettet.length) throw new Error('Du har ikke lov til å slette dette vedlegget.');
    if (v.sti) await this.sb.storage.from(BOTTE).remove([v.sti]);
  }

  slettBilde(v) {
    return this.slettVedlegg(v);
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
    const [rader, ekstra] = await Promise.all([
      this.sb.from('medlemmer').select('*').then(feilVed),
      // Tåler at tabellen ikke finnes ennå (eldre database): da har ingen ekstra slekter
      this.sb.from('ekstra_slekt').select('bruker_id, person_id').then(({ data, error }) => (error ? [] : data || [])),
    ]);
    return rader.map((r) => ({
      brukerId: r.bruker_id, rolle: r.rolle, serAlt: !!r.ser_alt,
      ekstra: ekstra.filter((e) => e.bruker_id === r.bruker_id).map((e) => e.person_id),
    }));
  }

  /** La et medlem se slekta til en person til (bare admin) */
  async leggTilSlekt(brukerId, personId) {
    const { error } = await this.sb.from('ekstra_slekt').insert({ bruker_id: brukerId, person_id: personId });
    if (error && error.code !== '23505') feilVed({ error });
  }

  async fjernSlekt(brukerId, personId) {
    feilVed(await this.sb.from('ekstra_slekt').delete().eq('bruker_id', brukerId).eq('person_id', personId));
  }

  /** «Ser hele treet» for et medlem (bare admin) */
  async settSerAlt(brukerId, serAlt) {
    feilVed(await this.sb.from('medlemmer').update({ ser_alt: !!serAlt }).eq('bruker_id', brukerId));
  }

  async settRolle(brukerId, rolle) {
    feilVed(await this.sb.from('medlemmer').update({ rolle }).eq('bruker_id', brukerId));
  }
}
