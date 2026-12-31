// Hvem som slipper til hva i databasen (slektstre/supabase/oppsett.sql), prøvd på en lokal, tom Postgres.
// Kjører aldri mot den ekte databasen. node --test slektstre/test/tilgang-db.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { startPostgres, ROT } from '../../hus/test/pg.mjs';

const db = startPostgres();
after(() => db.stopp());
const OPPSETT = join(ROT, 'slektstre/supabase/oppsett.sql');
db.fil(OPPSETT); db.fil(join(ROT, 'hus/supabase/hus.sql')); db.fil(OPPSETT); // skal tåle å kjøres flere ganger

const admin = db.nyBruker('admin@eksempel.no'), kari = db.nyBruker('kari@eksempel.no'), fremmed = db.nyBruker('fremmed@eksempel.no');
const person = (fornavn, mer = '') => db.sql(`insert into public.personer (fornavn, etternavn${mer ? ', ' + mer.split('=')[0] : ''}) values ('${fornavn}', 'Eksempel'${mer ? ', ' + mer.split('=')[1] : ''}) returning id;`);
db.sql(`insert into public.medlemmer (bruker_id, rolle) values ('${admin}', 'admin'), ('${kari}', 'medlem');`);
const A = person('Admin', `bruker_id='${admin}'`), K = person('Kari', `bruker_id='${kari}'`), B = person('Bestefar', `opprettet_av='${admin}'`), barn = person('Barn', `opprettet_av='${kari}'`);
// Tre filer: én hos en person Kari ikke ser, ett vedlegg på Karis side som er «Bare for meg» (admin), og Karis eget
const hemmelig = `${B}/hemmelig.jpg`, privat = `${K}/privat.jpg`, egen = `${K}/egen.jpg`;
db.sql(`insert into storage.objects (bucket_id, name) values ('bilder', '${hemmelig}'), ('bilder', '${privat}'), ('bilder', '${egen}');
  insert into public.person_bilder (person_id, sti, tekst) values ('${B}', '${hemmelig}', 'Hos bestefar');
  insert into public.person_bilder (person_id, sti, tekst, privat) values ('${K}', '${privat}', 'Bare for admin', true);`);
const vedleggK = db.sql(`insert into public.person_bilder (person_id, sti, tekst) values ('${K}', '${egen}', 'Karis eget') returning id;`);

const en = (sporring) => db.sql(`select coalesce(string_agg(x, ',' order by x), '') from (${sporring}) t(x)`);
const ser = (uid, sti) => db.som(uid, `select count(*) from storage.objects where bucket_id = 'bilder' and name = '${sti}'`);
const nektet = (fn, m = /Du kan bare bruke filer/) => assert.throws(fn, m);
const TABELLER = `select c.oid, c.relname::text from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'r'`;

test('uten innlogging: ingen tabeller, og bare de to funksjonene innloggingen trenger', () => {
  assert.equal(en(`select proname::text from pg_proc where pronamespace = 'public'::regnamespace and has_function_privilege('anon', oid, 'execute')`), 'epost_er_invitert,les_invitasjon');
  assert.equal(en(`select relname from (${TABELLER}) t where has_table_privilege('anon', oid, 'select, insert, update, delete, truncate, references, trigger') or has_any_column_privilege('anon', oid, 'select, insert, update, references')`), '');
  assert.equal(en(`select relname from (select c.oid, c.relname::text from pg_class c where c.relnamespace = 'public'::regnamespace and c.relkind = 'S' offset 0) s where has_sequence_privilege('anon', oid, 'usage, select, update')`), '');
  assert.equal(db.som(null, `select gyldig from public.les_invitasjon('finnes-ikke')`), '', 'innloggingssiden får fortsatt spørre');
  assert.equal(db.som(null, `select public.epost_er_invitert('ingen@eksempel.no')`), 'f');
  for (const f of ['er_admin()', 'er_medlem()', 'min_person()', 'synlige_ider()', `kan_redigere('${K}')`, `er_datokode('1900')`]) assert.throws(() => db.som(null, `select public.${f}`), /permission denied/, f);
});

test('innloggede kan ikke tømme tabeller, og alle funksjoner har fast søkesti', () => {
  assert.equal(en(`select relname from (${TABELLER}) t where has_table_privilege('authenticated', oid, 'truncate, references, trigger')`), '');
  assert.equal(en(`select proname::text from pg_proc where pronamespace = 'public'::regnamespace and coalesce(array_to_string(proconfig, ','), '') not like '%search_path=%'`), '');
  // Utløserfunksjonene trenger ingen: databasen kaller dem selv
  assert.equal(en(`select proname::text from pg_proc where pronamespace = 'public'::regnamespace and prorettype = 'trigger'::regtype and has_function_privilege('authenticated', oid, 'execute')`), '');
});

test('innlogget uten å være medlem: ser ingenting', () => {
  for (const t of db.sql(`select relname from (${TABELLER}) t order by 1`).split('\n')) assert.equal(db.som(fremmed, `select count(*) from public.${t}`), '0', t);
  assert.equal(db.som(fremmed, `select count(*) from storage.objects`), '0');
  assert.throws(() => db.som(fremmed, `insert into public.personer (fornavn) values ('Inntrenger')`), /row-level security/);
  assert.throws(() => db.som(fremmed, `insert into public.medlemmer (bruker_id, rolle) values ('${fremmed}', 'admin')`), /row-level security/);
});

test('et medlem får ikke lese en fil ved å peke vedlegget eller profilbildet sitt på den', () => {
  for (const sti of [hemmelig, privat]) {
    assert.equal(ser(kari, sti), '0', 'ser den ikke fra før');
    nektet(() => db.som(kari, `insert into public.person_bilder (person_id, sti) values ('${K}', '${sti}')`));
    nektet(() => db.som(kari, `update public.person_bilder set sti = '${sti}' where id = '${vedleggK}'`));
    nektet(() => db.som(kari, `update public.personer set bilde_sti = '${sti}' where id = '${K}'`));
    nektet(() => db.som(kari, `insert into public.personer (fornavn, bilde_sti) values ('Ny', '${sti}')`));
    assert.equal(ser(kari, sti), '0', 'og ikke etterpå');
  }
  nektet(() => db.som(kari, `update public.personer set bilde_sti = 'ikke-en-person/x.jpg' where id = '${K}'`));
  assert.equal(ser(admin, hemmelig) + ser(admin, privat), '11', 'admin ser begge');
});

test('det vanlige virker som før: egne bilder, egne barn, datoer, koblinger og admin', () => {
  // Kari laster opp hos seg selv og hos barnet hun la inn, og bruker filene
  db.som(kari, `insert into storage.objects (bucket_id, name) values ('bilder', '${K}/ny.jpg'), ('bilder', '${barn}/ny.jpg');
    insert into public.person_bilder (person_id, sti, tekst) values ('${K}', '${K}/ny.jpg', 'Nytt'), ('${barn}', '${barn}/ny.jpg', 'Barnet');
    update public.personer set bilde_sti = '${K}/ny.jpg', bosted = 'Bergen', fodt = '1990-05-01' where id = '${K}';
    update public.personer set bilde_sti = '${barn}/ny.jpg' where id = '${barn}';
    update public.person_bilder set tekst = 'Endret', sti = sti where id = '${vedleggK}';
    insert into public.relasjoner (type, fra_id, til_id, variant) values ('forelder', '${K}', '${barn}', 'biologisk');`);
  assert.equal(db.sql(`select bilde_sti || ' ' || bosted || ' ' || fodt || ' ' || (endret_av = '${kari}') from public.personer where id = '${K}'`), `${K}/ny.jpg Bergen 1990-05-01 true`);
  assert.equal(ser(kari, `${K}/ny.jpg`) + ser(kari, egen), '11');
  assert.throws(() => db.som(kari, `update public.personer set fodt = 'i fjor' where id = '${K}'`), /personer_fodt_check/, 'datoene sjekkes fortsatt');
  assert.equal(db.sql(`select count(*) from public.endringer where bruker_id = '${kari}'`) > 0, true, 'endringene loggføres');
  // Admin kan bruke en fil hos hvem som helst, og sammenslåing flytter profilbildet selv om det ligger i den andres mappe
  db.som(admin, `insert into public.person_bilder (person_id, sti) values ('${A}', '${hemmelig}')`);
  const dobbel = person('Bestefar', `bilde_sti='${B}-gammel/p.jpg'`);
  db.som(admin, `select public.slaa_sammen('${B}', '${dobbel}')`);
  assert.equal(db.sql(`select bilde_sti from public.personer where id = '${B}'`), `${B}-gammel/p.jpg`);
});

test('bildelageret tar bare JPEG og PDF, opp til 20 MB', () => {
  assert.equal(db.sql(`select public::text || ' ' || file_size_limit || ' ' || array_to_string(allowed_mime_types, ',') from storage.buckets where id = 'bilder'`), 'false 20971520 image/jpeg,application/pdf');
});
