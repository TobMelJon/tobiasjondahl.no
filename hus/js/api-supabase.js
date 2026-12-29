// Datalag mot Supabase. Samme grensesnitt som DemoApi. Reglene håndheves i databasen (supabase/hus.sql).
//
// Feil får en kode, så laget over vet hva det skal gjøre:
//   nett (prøv igjen), innlogging (logg inn på nytt), tilgang, ugyldig

const BOTTE = 'hus', URL_SEK = 60 * 60;
const feil = (tekst, kode, svarte) => Object.assign(new Error(tekst), { kode, svarte: !!svarte });

function oversett(e, status) {
  const t = String((e && e.message) || e || ''), k = e && e.code;
  if (/rate limit|security purposes/i.test(t)) return feil('For mange forsøk. Vent litt og prøv igjen.', 'ugyldig');
  if (/failed to fetch|networkerror|load failed|network request failed|timeout|aborted/i.test(t) || status === 0 || status >= 500 || status === 429) return feil('Får ikke kontakt med serveren.', 'nett');
  if (status === 401 || /jwt|not authenticated/i.test(t)) return feil('Du må logge inn på nytt.', 'innlogging');
  if (/signups not allowed|user not found/i.test(t)) return feil('Fant ingen bruker med den e-posten. Er du invitert, må du åpne lenken du fikk tilsendt første gang.', 'ugyldig');
  if (/token has expired|otp|token.*invalid|invalid.*token/i.test(t)) return feil('Koden er feil eller har gått ut. Prøv å sende en ny.', 'ugyldig');
  if (k === '42501' || /ingen tilgang|row-level security|permission denied/i.test(t)) return feil('Du har ikke lov til å gjøre dette.', 'tilgang');
  if (/could not find the function|bucket not found|schema cache/i.test(t)) return feil('Databasen er ikke satt opp for huset ennå (hus/supabase/hus.sql).', 'ugyldig');
  if (/exceeded the maximum|too large|payload/i.test(t)) return feil('Filen er for stor. Grensen er 32 MB.', 'ugyldig');
  if (/mime type/i.test(t)) return feil('Filtypen støttes ikke.', 'ugyldig');
  if (/hus_rader_/.test(t)) return feil('Raden kan ikke lagres slik den er.', 'ugyldig');
  return feil(t || 'Noe gikk galt.', 'ugyldig');
}

export class SupabaseApi {
  constructor(klient) { this.sb = klient; this.erDemo = false; }

  async rpc(navn, arg) {
    await this.okt();
    let svar;
    try { svar = await this.sb.rpc(navn, arg); } catch (e) { throw oversett(e, 0); }
    if (svar.error) throw oversett(svar.error, svar.status);
    return svar.data;
  }
  sjekk(svar) { if (svar.error) throw oversett(svar.error, svar.status || Number(svar.error.status || svar.error.statusCode) || undefined); return svar.data; }

  // ---------- Innlogging (felles med slektstreet) ----------

  async hentBruker() {
    const { data, error } = await this.sb.auth.getSession(), u = data.session && data.session.user;
    if (!u && this.lokalBruker()) throw oversett(error || new Error('failed to fetch'), 0);
    return u ? { id: u.id, epost: u.email } : null;
  }
  /** Den som er logget inn på denne enheten, uten å spørre serveren. Innloggingen fornyes hver time, og det går ikke uten nett. */
  lokalBruker() {
    try { const u = JSON.parse(localStorage.getItem(this.sb.auth.storageKey)).user; return u && u.id ? { id: u.id, epost: u.email } : null; } catch { return null; }
  }
  /* Kan ikke innloggingen fornyes fordi nettet er borte, ville kallet gått som ukjent bruker og blitt avvist for godt */
  async okt() { if (!await this.hentBruker()) throw feil('Du må logge inn på nytt.', 'innlogging'); }
  paaInnloggingEndret(cb) {
    // Supabase sier «SIGNED_IN» hver gang fanen blir synlig. Reager bare når brukeren faktisk byttes.
    let forrige;
    this.sb.auth.onAuthStateChange((hendelse, okt) => {
      const id = (okt && okt.user && okt.user.id) || null;
      if (hendelse === 'INITIAL_SESSION') { forrige = id; return; }
      if ((hendelse === 'SIGNED_IN' || hendelse === 'SIGNED_OUT') && id !== forrige) { forrige = id; setTimeout(cb, 0); }
    });
  }
  async sendKode(epost, { nyBruker = false } = {}) {
    this.sjekk(await this.sb.auth.signInWithOtp({ email: epost, options: { shouldCreateUser: nyBruker, emailRedirectTo: location.origin + location.pathname } }));
  }
  async bekreftKode(epost, kode) { this.sjekk(await this.sb.auth.verifyOtp({ email: epost, token: kode, type: 'email' })); }
  /** Logger bare ut denne enheten. Innloggingen er felles, så slektstreet logges også ut her. */
  async loggUt() { await this.sb.auth.signOut({ scope: 'local' }); }

  /** { rolle } – null når brukeren ikke er med i huset */
  async start() { return this.rpc('hus_start'); }

  // ---------- Data ----------

  async hent(siden) { return this.rpc('hus_hent', { p_siden: siden }); }
  /* En endring kastes bare når databasen selv har sagt nei: ulovlig verdi (22, 23), ingen tilgang (42501) eller en regel i huset (P0).
     Alt annet, som en påloggingsside på et fremmed nett eller en funksjon som ikke finnes akkurat nå, prøves igjen. */
  async skriv(ops, gruppe) {
    await this.okt(); let svar;
    try { svar = await this.sb.rpc('hus_skriv', { p_ops: ops, p_gruppe: gruppe }); } catch (e) { throw oversett(e, 0); }
    if (!svar.error) { if (svar.data && typeof svar.data === 'object') return svar.data; throw feil('Får ikke kontakt med serveren.', 'nett', true); }
    if (svar.status !== 401 && !/^(22|23|42501|P0)/.test(String(svar.error.code || ''))) throw feil('Får ikke kontakt med serveren.', 'nett', svar.status > 0);
    throw oversett(svar.error, svar.status);
  }
  async hentLogg(antall = 30, eldreEnn = null) { return this.rpc('hus_logg', { p_antall: antall, p_for: eldreEnn }); }
  async angre(gruppe) { return this.rpc('hus_angre', { p_gruppe: gruppe }); }

  // ---------- Tilgang ----------

  async hentTilgang() {
    const [m, i] = await Promise.all([
      this.sb.from('hus_medlemmer').select('bruker_id, epost, rolle').order('lagt_til'),
      this.sb.from('hus_invitasjoner').select('epost, rolle').order('lagt_til')]);
    return { medlemmer: this.sjekk(m).map((r) => ({ brukerId: r.bruker_id, epost: r.epost, rolle: r.rolle })), venter: this.sjekk(i) };
  }
  async settTilgang(epost, rolle) { return this.rpc('hus_sett_tilgang', { p_epost: epost, p_rolle: rolle }); }
  async fjernTilgang(epost) { return this.rpc('hus_fjern_tilgang', { p_epost: epost }); }

  // ---------- Filer ----------

  async lastOpp(id, blob, type) { await this.okt(); this.sjekk(await this.sb.storage.from(BOTTE).upload(id, blob, { contentType: type })); }
  async filUrler(ider) {
    const ut = {};
    for (const u of this.sjekk(await this.sb.storage.from(BOTTE).createSignedUrls(ider, URL_SEK))) if (u.signedUrl) ut[u.path] = u.signedUrl;
    return ut;
  }
  async listFiler() {
    const ut = [];
    for (;;) {
      const side = this.sjekk(await this.sb.storage.from(BOTTE).list('', { limit: 1000, offset: ut.length }));
      ut.push(...side.map((f) => f.name));
      if (side.length < 1000) return ut;
    }
  }
  async slettFiler(ider) { this.sjekk(await this.sb.storage.from(BOTTE).remove(ider)); }
}
