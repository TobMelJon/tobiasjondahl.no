// Tester hus/supabase/hus.sql på en lokal, tom Postgres: node hus/test/db.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { startPostgres, ROT } from './pg.mjs';

const db = startPostgres();
after(() => db.stopp());

const hent = (uid, siden = 0) => JSON.parse(db.som(uid, `select public.hus_hent(${siden})`));
const lit = (o) => `'${JSON.stringify(o).replace(/'/g, "''")}'`;
const skriv = (uid, ops, gruppe) => JSON.parse(db.som(uid, `select public.hus_skriv(${lit(ops)}::jsonb${gruppe ? `, '${gruppe}'` : ''})`));
const logg = (uid) => JSON.parse(db.som(uid, 'select public.hus_logg(100)'));
const angre = (uid, g) => JSON.parse(db.som(uid, `select public.hus_angre('${g}')`));
const rad = (uid, samling, id) => hent(uid).rader.find((r) => r.samling === samling && r.id === id);
const nektet = (fn, m = /Ingen tilgang|permission denied|row-level security/) => assert.throws(fn, m);

/* Alt som hører til slektstreet: tabeller, regler, funksjoner, rettigheter og innhold */
const slektAvtrykk = () => db.sql(`
  select 'tabell', table_name, column_name, data_type from information_schema.columns where table_schema='public' and table_name not like 'hus\\_%' order by 1,2,3;
  select 'regel', tablename, policyname, cmd, qual, with_check from pg_policies where policyname not like 'hus:%' order by 1,2,3;
  select 'funksjon', proname, md5(prosrc), proacl::text from pg_proc where pronamespace='public'::regnamespace and proname not like 'hus\\_%' order by 2;
  select 'rett', relname, relacl::text, relrowsecurity from pg_class where relnamespace='public'::regnamespace and relname not like 'hus\\_%' order by 2;
  select 'utloser', tgname, tgrelid::regclass from pg_trigger where not tgisinternal and tgrelid::regclass::text not like 'hus\\_%' and tgrelid::regclass::text not like 'public.hus\\_%' order by 2;
  select 'botte', id, public from storage.buckets where id <> 'hus';
  select 'medlem', bruker_id, rolle from public.medlemmer order by 2; select 'person', id, fornavn from public.personer order by 2;`);

db.fil(join(ROT, 'slektstre/supabase/oppsett.sql'));
const eier = db.nyBruker('eier@eksempel.no'), kari = db.nyBruker('kari@eksempel.no'), leser = db.nyBruker('leser@eksempel.no');
const slektMedlem = db.nyBruker('slekt@eksempel.no'), slektAdmin = db.nyBruker('slektadmin@eksempel.no');
db.sql(`insert into public.medlemmer (bruker_id, rolle) values ('${slektMedlem}','medlem'), ('${slektAdmin}','admin');
  insert into public.personer (fornavn, etternavn) values ('Ola','Eksempel');
  insert into storage.objects (bucket_id, name) values ('bilder', 'x/y.jpg');`);
const forHus = slektAvtrykk();
db.fil(join(ROT, 'hus/supabase/hus.sql'));
db.sql(`insert into public.hus_invitasjoner (epost, rolle) values ('eier@eksempel.no', 'eier');`);

test('eieren får tilgang ved første innlogging, og kan slippe inn andre', () => {
  assert.equal(JSON.parse(db.som(eier, 'select public.hus_start()')).rolle, 'eier');
  assert.equal(db.som(eier, `select public.hus_sett_tilgang('Kari@Eksempel.no', 'medlem')`), 'koblet');
  assert.equal(db.som(eier, `select public.hus_sett_tilgang('leser@eksempel.no', 'leser')`), 'koblet');
  assert.equal(db.som(eier, `select public.hus_sett_tilgang('ny@eksempel.no', 'medlem')`), 'venter');
  const ny = db.nyBruker('ny@eksempel.no', false);
  assert.equal(JSON.parse(db.som(ny, 'select public.hus_start()')).rolle, null, 'ubekreftet e-post slipper ikke inn');
  db.sql(`update auth.users set email_confirmed_at = now() where id = '${ny}'`);
  assert.equal(JSON.parse(db.som(ny, 'select public.hus_start()')).rolle, 'medlem');
  db.som(eier, `select public.hus_fjern_tilgang('ny@eksempel.no')`);
  assert.equal(JSON.parse(db.som(ny, 'select public.hus_start()')).rolle, null, 'fjernet er fjernet');
});

test('lagre, hente og hente bare det nye', () => {
  const s = skriv(eier, [{ samling: 'rom', id: 'stue', data: { navn: 'Stue' }, versjon: 0 }, { samling: 'meta', id: 'hus', data: { navn: 'Eksempelhuset' }, versjon: 0 }]);
  assert.equal(s.ok, true);
  const alt = hent(kari); assert.equal(alt.rader.length, 2); assert.equal(rad(kari, 'rom', 'stue').av, eier);
  assert.deepEqual(hent(kari, alt.siste), { siste: alt.siste, rader: [], slettet: [] });
  const v = rad(kari, 'rom', 'stue').versjon;
  skriv(kari, [{ samling: 'rom', id: 'stue', data: { navn: 'Stua' }, versjon: v }]);
  assert.deepEqual(hent(eier, alt.siste).rader.map((r) => r.data.navn), ['Stua']);
});

test('medlem og administrator av bare slektstreet, og uinnlogget, ser ingenting', () => {
  db.sql(`insert into storage.objects (bucket_id, name) values ('hus', 'a.pdf') on conflict do nothing;`);
  for (const [navn, uid] of [['medlem', slektMedlem], ['admin', slektAdmin]]) {
    assert.equal(JSON.parse(db.som(uid, 'select public.hus_start()')).rolle, null, navn);
    assert.deepEqual(hent(uid), { siste: 0, rader: [], slettet: [] }, navn);
    assert.deepEqual(logg(uid), []);
    for (const t of ['hus_rader', 'hus_endringer', 'hus_medlemmer', 'hus_invitasjoner']) assert.equal(db.som(uid, `select count(*) from public.${t}`), '0', `${navn} ${t}`);
    assert.equal(db.som(uid, `select count(*) from storage.objects where bucket_id = 'hus'`), '0');
    assert.equal(db.som(uid, `select count(*) from storage.buckets where id = 'hus'`), '0');
    nektet(() => skriv(uid, [{ samling: 'rom', id: 'x', data: {}, versjon: 0 }]));
    nektet(() => skriv(uid, [{ samling: 'rom', id: 'stue', data: {}, versjon: 0 }]), /Ingen tilgang/);
    nektet(() => angre(uid, '00000000-0000-0000-0000-000000000000'));
    nektet(() => db.som(uid, `select public.hus_sett_tilgang('slekt@eksempel.no','eier')`));
    nektet(() => db.som(uid, `select public.hus_fjern_tilgang('eier@eksempel.no')`));
    nektet(() => db.som(uid, `insert into public.hus_medlemmer (bruker_id, epost, rolle) values ('${uid}', 'x@y.no', 'eier')`));
    nektet(() => db.som(uid, `insert into storage.objects (bucket_id, name) values ('hus', 'b.pdf')`));
    assert.equal(db.som(uid, `with d as (delete from storage.objects where bucket_id = 'hus' returning 1) select count(*) from d`), '0');
    nektet(() => db.som(uid, `select nextval('public.hus_teller')`));
  }
  assert.equal(db.som(slektAdmin, `select count(*) from public.personer`), '1', 'slektstreet virker som før');
  for (const q of ['select public.hus_start()', 'select public.hus_rolle()', 'select public.hus_hent(0)', 'select public.hus_logg()', `select public.hus_skriv('[]')`, 'select * from public.hus_rader', 'select * from public.hus_medlemmer', 'select * from public.hus_endringer', 'select * from public.hus_invitasjoner'])
    nektet(() => db.som(null, q), /permission denied/);
  assert.equal(db.som(null, `select count(*) from storage.objects where bucket_id = 'hus'`), '0');
});

test('medlem av bare huset ser ingenting i slektstreet', () => {
  assert.equal(db.som(kari, 'select count(*) from public.personer'), '0');
  assert.equal(db.som(eier, 'select count(*) from public.medlemmer'), '0');
  assert.equal(db.som(eier, `select count(*) from storage.objects where bucket_id = 'bilder'`), '0');
});

test('rollene holder: leser kan ikke skrive, medlem kan ikke styre tilgang, ingen skriver utenom', () => {
  assert.equal(hent(leser).rader.length, 2);
  nektet(() => skriv(leser, [{ samling: 'rom', id: 'x', data: {}, versjon: 0 }]));
  nektet(() => db.som(leser, `insert into storage.objects (bucket_id, name) values ('hus', 'c.pdf')`));
  nektet(() => db.som(kari, `select public.hus_sett_tilgang('kari@eksempel.no', 'eier')`));
  for (const uid of [kari, eier]) {
    nektet(() => db.som(uid, `update public.hus_rader set data = '{}'`));
    nektet(() => db.som(uid, `delete from public.hus_endringer`));
    nektet(() => db.som(uid, `update public.hus_medlemmer set rolle = 'eier'`));
  }
  db.som(kari, `insert into storage.objects (bucket_id, name) values ('hus', 'd.pdf')`);
  assert.equal(db.som(leser, `select count(*) from storage.objects`), '2');
  assert.equal(db.som(kari, 'select count(*) from public.hus_invitasjoner'), '0');
  assert.throws(() => db.som(eier, `select public.hus_fjern_tilgang('eier@eksempel.no')`), /minst én eier/);
  assert.throws(() => db.som(eier, `select public.hus_sett_tilgang('eier@eksempel.no', 'leser')`), /minst én eier/);
});

test('en gammel utgave overskriver ikke en nyere, og alt i samme lagring står eller faller samlet', () => {
  const v = rad(eier, 'rom', 'stue').versjon;
  assert.equal(skriv(eier, [{ samling: 'rom', id: 'stue', data: { navn: 'Stue', notat: 'fra eier' }, versjon: v }]).ok, true);
  const k = skriv(kari, [{ samling: 'rom', id: 'nytt', data: { navn: 'Nytt' }, versjon: 0 }, { samling: 'rom', id: 'stue', data: { navn: 'Karis' }, versjon: v }]);
  assert.equal(k.ok, false);
  assert.deepEqual(k.konflikter.map((x) => [x.id, x.data.notat, x.av]), [['stue', 'fra eier', eier]]);
  assert.equal(rad(eier, 'rom', 'nytt'), undefined);
  assert.equal(skriv(kari, [{ samling: 'rom', id: 'stue', data: null, versjon: v }]).ok, false, 'heller ikke sletting');
  // slettet av en, lagret av en annen
  const v2 = rad(eier, 'rom', 'stue').versjon;
  skriv(eier, [{ samling: 'rom', id: 'stue', data: null, versjon: v2 }]);
  const k2 = skriv(kari, [{ samling: 'rom', id: 'stue', data: { navn: 'Karis' }, versjon: v2 }]);
  assert.equal(k2.ok, false); assert.equal(k2.konflikter[0].data, null); assert.ok(k2.konflikter[0].versjon > v2);
  assert.deepEqual(hent(kari, v2).slettet.map((x) => x.id), ['stue']);
  angre(eier, logg(eier)[0].gruppe);
  assert.equal(rad(kari, 'rom', 'stue').data.notat, 'fra eier');
  assert.ok(rad(kari, 'rom', 'stue').versjon > v2, 'versjonsnummer brukes aldri om igjen');
});

test('to som lagrer i samme øyeblikk: den ene får konflikt', async () => {
  const v = rad(eier, 'rom', 'stue').versjon;
  const kjor = (uid, navn, vent) => new Promise((ok) => {
    const p = db.sesjon(); let ut = ''; p.stdout.on('data', (d) => { ut += d; }); p.stderr.on('data', (d) => { ut += d; }); p.on('close', () => ok(ut));
    p.stdin.end(`begin; set local role authenticated; select set_config('request.jwt.claims', '{"sub":"${uid}"}', true) \\g /dev/null
      select public.hus_skriv(${lit([{ samling: 'rom', id: 'stue', data: { navn }, versjon: v }])}::jsonb); select 'x' from pg_sleep(${vent}); commit;`);
  });
  const svar = await Promise.all([kjor(eier, 'A', 0.7), kjor(kari, 'B', 0.7)]);
  assert.equal(svar.filter((x) => /"ok": true/.test(x)).length, 1, svar.join('|'));
  assert.equal(svar.filter((x) => /"ok": false/.test(x)).length, 1, svar.join('|'));
});

test('angre: flere rader samlet, sperres av nyere endringer, og kan selv angres', () => {
  const g = '11111111-1111-4111-8111-111111111111', v = rad(eier, 'rom', 'stue');
  skriv(eier, [{ samling: 'punkter', id: 'p1', data: { navn: 'Stikk', romId: 'stue' }, versjon: 0 }]);
  const p = rad(eier, 'punkter', 'p1');
  skriv(eier, [{ samling: 'punkter', id: 'p1', data: null, versjon: p.versjon }, { samling: 'rom', id: 'stue', data: null, versjon: v.versjon }, { samling: 'rom', id: 'gang', data: { navn: 'Gang' }, versjon: 0 }], g);
  nektet(() => angre(leser, g));
  const a = angre(kari, g); assert.equal(a.ok, true);
  assert.deepEqual(rad(kari, 'rom', 'stue').data, v.data); assert.ok(rad(kari, 'punkter', 'p1')); assert.equal(rad(kari, 'rom', 'gang'), undefined);
  assert.equal(logg(kari).find((x) => x.gruppe === g).angret, true);
  assert.equal(angre(kari, a.gruppe).ok, true); assert.equal(rad(kari, 'rom', 'stue'), undefined);
  assert.equal(angre(kari, logg(kari)[0].gruppe).ok, true);
  const s = angre(kari, g); assert.equal(s.ok, false); assert.equal(s.stoppet.length, 3);
});

test('ugyldig innhold avvises', () => {
  for (const o of [{ samling: 'tull', id: 'x', data: {}, versjon: 0 }, { samling: 'rom', id: '', data: {}, versjon: 0 }, { samling: 'rom', id: 'a/b', data: {}, versjon: 0 }, { samling: 'rom', id: 'x', data: [], versjon: 0 }, { samling: 'rom', id: 'x', data: {} }, { samling: 'rom', id: 'x', versjon: 0 }, { samling: 'rom', id: 'x', data: { a: 'x'.repeat(500001) }, versjon: 0 }])
    assert.throws(() => skriv(eier, [o]));
  assert.throws(() => db.som(eier, `select public.hus_skriv('{}')`));
});

test('skriptene kan kjøres om igjen, og slektstreet er urørt', () => {
  const alt = hent(eier), l = logg(eier).length;
  db.fil(join(ROT, 'hus/supabase/hus.sql'));
  assert.deepEqual(hent(eier), alt); assert.equal(logg(eier).length, l);
  assert.equal(slektAvtrykk(), forHus);
  db.fil(join(ROT, 'slektstre/supabase/oppsett.sql'));
  assert.deepEqual(hent(eier), alt); assert.deepEqual(hent(slektAdmin).rader, []);
  db.sql(`delete from auth.users where id = '${eier}'`);
  assert.equal(hent(kari).rader.length, alt.rader.length, 'dataene står igjen når en bruker slettes');
});
