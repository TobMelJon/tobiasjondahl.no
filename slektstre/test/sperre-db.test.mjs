// Sperren som bare lar inviterte lage bruker (public.bare_inviterte i slektstre/supabase/oppsett.sql), prøvd på en
// lokal, tom Postgres slik innloggingstjenesten i Supabase spør den. Kjører aldri mot den ekte databasen.
// node --test slektstre/test/sperre-db.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { startPostgres, ROT } from '../../hus/test/pg.mjs';
import { IKKE_TILGANG } from '../js/api-supabase.js';

const db = startPostgres();
after(() => db.stopp());
const OPPSETT = join(ROT, 'slektstre/supabase/oppsett.sql'), HUS = join(ROT, 'hus/supabase/hus.sql');
db.fil(OPPSETT); // huset settes opp lenger ned: sperren skal virke uten det også

const admin = db.nyBruker('admin@eksempel.no');
db.sql(`insert into public.medlemmer (bruker_id, rolle) values ('${admin}', 'admin');`);
const person = (fornavn) => db.sql(`insert into public.personer (fornavn, etternavn) values ('${fornavn}', 'Eksempel') returning id;`);
const lenke = (pid) => db.som(admin, `insert into public.invitasjoner (person_id) values ('${pid}') returning kode`);

/** Det innloggingstjenesten sender rett før en ny bruker lages. data er det siden sendte med (options.data). */
const hendelse = (epost, data = {}, mer = {}) => ({
  metadata: { uuid: '8b34dcdd-9df1-4c10-850a-b3277c653040', time: '2027-01-01T12:00:00Z', name: 'before-user-created', ip_address: '127.0.0.1' },
  user: {
    id: 'ff7fc9ae-3b1b-4642-9241-64adb9848a03', aud: 'authenticated', role: '', email: epost, phone: '',
    app_metadata: { provider: 'email', providers: ['email'] }, user_metadata: data, identities: [],
    created_at: '0001-01-01T00:00:00Z', updated_at: '0001-01-01T00:00:00Z', is_anonymous: false, ...mer
  }
});
/** Spør som innloggingstjenesten: rollen supabase_auth_admin, som ikke slipper forbi radreglene */
const sporSql = (uttrykk) => db.sql(`begin; set local role supabase_auth_admin; select public.bare_inviterte(${uttrykk}); commit;`);
const json = (verdi) => `$j$${typeof verdi === 'string' ? verdi : JSON.stringify(verdi)}$j$::jsonb`;
const NEI = { error: { http_code: 403, message: IKKE_TILGANG } };
const ja = (h, hva) => assert.equal(sporSql(json(h)), '{}', hva);
const nei = (h, hva) => assert.deepEqual(JSON.parse(sporSql(json(h))), NEI, hva);

test('ukjent e-post får nei, med den samme teksten som siden viser', () => {
  assert.equal(IKKE_TILGANG, 'Den e-posten har ikke tilgang ennå. Hør med Tobias.');
  nei(hendelse('fremmed@eksempel.no'));
  nei(hendelse('fremmed@eksempel.no', { invitasjon: 'finnes-ikke' }));
  nei(hendelse('admin@eksempel.no'), 'at e-posten har bruker fra før, er ingen invitasjon');
});

test('e-post som admin har koblet til noen, får ja – helt til invitasjonen er utløpt, karakteren er opptatt, eller den er brukt', () => {
  const p = person('Kari');
  assert.equal(db.som(admin, `select public.koble_epost('${p}', ' Kari@Eksempel.no ')`), 'venter');
  ja(hendelse('kari@eksempel.no'));
  ja(hendelse('KARI@Eksempel.NO'), 'store og små bokstaver spiller ingen rolle');
  nei(hendelse('kari2@eksempel.no'), 'en annen e-post slipper ikke til');
  nei(hendelse('kari@eksempel.no.ondsinnet.example'), 'og ikke en som bare begynner likt');

  db.sql(`update public.invitasjoner set utloper = now() - interval '1 minute' where person_id = '${p}';`);
  nei(hendelse('kari@eksempel.no'), 'utløpt');
  db.sql(`update public.invitasjoner set utloper = now() + interval '1 day' where person_id = '${p}';`);
  ja(hendelse('kari@eksempel.no'));

  db.sql(`update public.personer set slettet = now() where id = '${p}';`);
  nei(hendelse('kari@eksempel.no'), 'karakteren er slettet');
  db.sql(`update public.personer set slettet = null, bruker_id = '${admin}' where id = '${p}';`);
  nei(hendelse('kari@eksempel.no'), 'karakteren har fått en annen bruker');
  db.sql(`update public.personer set bruker_id = null where id = '${p}';`);
  ja(hendelse('kari@eksempel.no'));

  assert.equal(db.sql(`select count(*) from public.invitasjoner where person_id = '${p}' and brukt is null`), '1', 'å spørre bruker ikke opp invitasjonen');
  const kari = db.nyBruker('kari@eksempel.no');
  assert.equal(db.som(kari, 'select public.bruk_epost_invitasjon()'), p, 'og innloggingen etterpå virker som før');
  nei(hendelse('kari@eksempel.no'), 'brukt');
  // Kobles karakteren fra brukeren senere, åpner ikke den gamle, brukte invitasjonen for en ny bruker
  db.sql(`update public.personer set bruker_id = null where id = '${p}';`);
  assert.equal(db.sql(`select count(*) from public.invitasjoner where person_id = '${p}' and brukt is not null`), '1');
  nei(hendelse('kari@eksempel.no'), 'brukt, selv om karakteren er ledig igjen');
});

test('invitasjonslenke: koden siden sender med, slipper til den e-posten personen velger – så lenge lenken er gyldig', () => {
  const p = person('Ola'), kode = lenke(p);
  assert.match(kode, /^[0-9a-f]{32}$/);
  ja(hendelse('ola@eksempel.no', { invitasjon: kode }));
  nei(hendelse('ola@eksempel.no'), 'uten koden');
  nei(hendelse('ola@eksempel.no', { invitasjon: kode.slice(0, -1) }), 'nesten riktig kode');
  nei(hendelse('ola@eksempel.no', { kode }), 'koden under et annet navn');
  for (const rart of [123, true, null, '', [kode], { kode }]) nei(hendelse('ola@eksempel.no', { invitasjon: rart }), JSON.stringify(rart));
  nei(hendelse('', { invitasjon: kode }, { is_anonymous: true }), 'uten e-post hjelper ikke koden');

  db.sql(`update public.invitasjoner set utloper = now() - interval '1 minute' where kode = '${kode}';`);
  nei(hendelse('ola@eksempel.no', { invitasjon: kode }), 'utløpt lenke');
  db.sql(`update public.invitasjoner set utloper = now() + interval '1 day' where kode = '${kode}';
    update public.personer set bruker_id = '${admin}' where id = '${p}';`);
  nei(hendelse('ola@eksempel.no', { invitasjon: kode }), 'karakteren har fått en annen bruker');
  db.sql(`update public.personer set bruker_id = null where id = '${p}';`);

  const ola = db.nyBruker('ola@eksempel.no');
  assert.equal(db.som(ola, `select public.bruk_invitasjon('${kode}')`), p);
  nei(hendelse('per@eksempel.no', { invitasjon: kode }), 'en brukt lenke slipper ikke til flere');
  db.sql(`update public.personer set bruker_id = null where id = '${p}';`);
  assert.equal(db.sql(`select brukt is not null from public.invitasjoner where kode = '${kode}'`), 't');
  nei(hendelse('per@eksempel.no', { invitasjon: kode }), 'heller ikke om karakteren blir ledig igjen');
});

test('rare og tomme spørsmål får alltid et tydelig nei, aldri et tomt svar', () => {
  const rare = ['{}', '{"user":null}', '{"user":{}}', '{"user":{"email":null}}', '{"user":{"email":"   "}}', '{"user":{"email":{"a":1}}}', '{"user":"tekst"}',
    '[]', '"tekst"', '12', 'null', '{"user":{"email":"fremmed@eksempel.no","user_metadata":"tekst"}}', '{"user":{"email":"fremmed@eksempel.no","user_metadata":[1]}}'];
  for (const j of rare) assert.deepEqual(JSON.parse(sporSql(json(j))), NEI, j);
  // Et tomt svar (NULL) ville innloggingstjenesten lest som ja
  assert.deepEqual(JSON.parse(sporSql('null::jsonb')), NEI, 'NULL inn');
  for (const j of [...rare, null]) assert.equal(db.sql(`select public.bare_inviterte(${j === null ? 'null' : json(j)}) is null`), 'f', String(j));
});

test('bare innloggingstjenesten får spørre, og den får bare ja eller nei', () => {
  const kan = (rolle, hva = 'public.bare_inviterte(jsonb)') => db.sql(`select has_function_privilege('${rolle}', '${hva}', 'execute')`);
  for (const rolle of ['public', 'anon', 'authenticated', 'service_role']) assert.equal(kan(rolle), 'f', rolle);
  assert.equal(kan('supabase_auth_admin'), 't');
  for (const uid of [null, admin]) assert.throws(() => db.som(uid, `select public.bare_inviterte('{}'::jsonb)`), /permission denied/);
  // Tjenesten leser ikke tabellene selv: funksjonen slår opp for den, med fast søkesti, og endrer ingenting
  for (const t of ['invitasjoner', 'personer', 'medlemmer']) assert.throws(() => db.sql(`begin; set local role supabase_auth_admin; select count(*) from public.${t}; commit;`), /permission denied/, t);
  assert.equal(db.sql(`select prosecdef::text || ' ' || provolatile::text || ' ' || array_to_string(proconfig, ',') from pg_proc where oid = 'public.bare_inviterte(jsonb)'::regprocedure`), 'true s search_path=""');
});

test('huset: den som venter på tilgang til huset, får også lage bruker – ingen andre', () => {
  nei(hendelse('gjest@eksempel.no'), 'før huset er satt opp');
  db.fil(HUS); db.fil(OPPSETT); // skal tåle å kjøres om igjen, i hvilken som helst rekkefølge
  nei(hendelse('gjest@eksempel.no'), 'huset er satt opp, men gjesten står ikke på lista');

  const eier = db.nyBruker('eier@eksempel.no');
  db.sql(`insert into public.hus_medlemmer (bruker_id, epost, rolle) values ('${eier}', 'eier@eksempel.no', 'eier');`);
  assert.equal(db.som(eier, `select public.hus_sett_tilgang('Gjest@Eksempel.no', 'leser')`), 'venter');
  ja(hendelse('gjest@eksempel.no'));
  ja(hendelse('GJEST@eksempel.no'));
  nei(hendelse('gjest2@eksempel.no'));

  assert.equal(db.som(eier, `select public.hus_sett_tilgang('venn@eksempel.no', 'medlem')`), 'venter');
  ja(hendelse('venn@eksempel.no'));
  db.som(eier, `select public.hus_fjern_tilgang('venn@eksempel.no')`);
  nei(hendelse('venn@eksempel.no'), 'tilgangen ble tatt bort igjen');

  const gjest = db.nyBruker('gjest@eksempel.no');
  assert.equal(JSON.parse(db.som(gjest, 'select public.hus_start()')).rolle, 'leser', 'første innlogging virker som før');
  nei(hendelse('gjest@eksempel.no'), 'tilgangen er tatt i bruk');

  // Husets liste kan bare sperren spørre om, ikke brukere og ikke innloggingstjenesten direkte
  for (const uid of [null, gjest, eier]) assert.throws(() => db.som(uid, `select public.hus_er_invitert('venn@eksempel.no')`), /permission denied/);
  assert.throws(() => db.sql(`begin; set local role supabase_auth_admin; select public.hus_er_invitert('venn@eksempel.no'); commit;`), /permission denied/);
  assert.throws(() => db.sql(`begin; set local role supabase_auth_admin; select count(*) from public.hus_invitasjoner; commit;`), /permission denied/);
});

test('sperren tåler at husets funksjon forsvinner igjen, også midt i en økt', () => {
  const h = json(hendelse('sist@eksempel.no'));
  assert.equal(db.sql(`begin;
    insert into public.hus_invitasjoner (epost, rolle) values ('sist@eksempel.no', 'leser');
    select public.bare_inviterte(${h}) = '{}'::jsonb;
    drop function public.hus_er_invitert(text);
    select public.bare_inviterte(${h}) -> 'error' ->> 'http_code';
    rollback;`), 't\n403');
  assert.equal(db.sql(`select to_regprocedure('public.hus_er_invitert(text)') is not null`), 't', 'ingenting ble igjen av prøven');
});
