// node --test slektstre/test/sperre-side.test.mjs
// Det sidene sender når noen ber om innloggingskode, og det de viser når sperren for nye brukere sier nei.
// Uten nett og uten database. Selve sperren (public.bare_inviterte) prøves i sperre-db.test.mjs.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { SupabaseApi, IKKE_TILGANG } from '../js/api-supabase.js';
import { SupabaseApi as HusApi } from '../../hus/js/api-supabase.js';

globalThis.location = { origin: 'https://eksempel.no', pathname: '/slektstre/' };

/** Står i stedet for Supabase-klienten: husker hva siden ba om, og svarer det prøven vil */
function klient(svar = { data: { user: null, session: null }, error: null }) {
  const sendt = [];
  return { sendt, auth: { signInWithOtp: async (a) => { sendt.push(a); return svar; } } };
}
/** Slik klienten gir videre et nei fra innloggingstjenesten */
const avslag = (message, status) => ({ data: { user: null, session: null }, error: Object.assign(new Error(message), { status }) });
const SVARER_IKKE = 'Error running hook: before-user-created';

test('med en gyldig invitasjonslenke følger koden fra lenken med når brukeren skal lages', async () => {
  const k = klient();
  await new SupabaseApi(k).sendKode('kari@eksempel.no', { nyBruker: true, invitasjon: 'abc123' });
  assert.deepEqual(k.sendt, [{
    email: 'kari@eksempel.no',
    options: { shouldCreateUser: true, emailRedirectTo: 'https://eksempel.no/slektstre/?invitasjon=abc123', data: { invitasjon: 'abc123' } }
  }]);
});

test('uten lenke, eller når det ikke skal lages ny bruker, sendes ingen kode med', async () => {
  const uten = 'https://eksempel.no/slektstre/';
  for (const [valg, ventet] of [
    [{ nyBruker: true }, { shouldCreateUser: true, emailRedirectTo: uten }],
    [undefined, { shouldCreateUser: false, emailRedirectTo: uten }],
    [{ nyBruker: false, invitasjon: 'abc123' }, { shouldCreateUser: false, emailRedirectTo: uten + '?invitasjon=abc123' }]
  ]) {
    const k = klient();
    await new SupabaseApi(k).sendKode('ola@eksempel.no', valg);
    assert.deepEqual(k.sendt, [{ email: 'ola@eksempel.no', options: ventet }]);
  }
});

test('innloggingssiden gir koden fra en gyldig lenke videre, og lar svaret fra sperren bli stående', () => {
  const kilde = readFileSync(new URL('../js/innlogging.js', import.meta.url), 'utf8');
  assert.match(kilde, /sendKode\(epost, \{ nyBruker, invitasjon: gyldigInvitasjon \? kode : null \}\)/);
  assert.match(kilde, /err\.message === IKKE_TILGANG\) \{\s*svar\.textContent = err\.message;\s*svar\.hidden = false;/);
});

test('sier sperren nei, står det «Hør med Tobias» i slektstreet', async () => {
  assert.equal(IKKE_TILGANG, 'Den e-posten har ikke tilgang ennå. Hør med Tobias.');
  for (const [melding, status] of [[IKKE_TILGANG, 403], ['Signups not allowed for otp', 422]]) {
    await assert.rejects(new SupabaseApi(klient(avslag(melding, status))).sendKode('fremmed@eksempel.no', { nyBruker: true }),
      (e) => e.message === IKKE_TILGANG);
  }
});

test('huset viser den samme setningen når sperren sier nei', async () => {
  const k = klient(avslag(IKKE_TILGANG, 403));
  await assert.rejects(new HusApi(k).sendKode('fremmed@eksempel.no', { nyBruker: true }), (e) => e.message === IKKE_TILGANG);
  assert.deepEqual(k.sendt[0].options.shouldCreateUser, true);
});

test('svarer ikke sperren, får folk en vanlig melding uten tekniske ord', async () => {
  await assert.rejects(new SupabaseApi(klient(avslag(SVARER_IKKE, 500))).sendKode('kari@eksempel.no', { nyBruker: true }),
    (e) => e.message === 'Får ikke sendt kode akkurat nå. Prøv igjen om litt, eller hør med Tobias.');
  await assert.rejects(new HusApi(klient(avslag(SVARER_IKKE, 500))).sendKode('kari@eksempel.no', { nyBruker: true }),
    (e) => e.message === 'Får ikke kontakt med serveren.');
});
