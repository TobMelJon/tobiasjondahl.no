// Hva et vanlig medlem får endre (slektstre/supabase/oppsett.sql), prøvd på en lokal, tom Postgres med en oppdiktet familie.
// Kjører aldri mot den ekte databasen. node --test slektstre/test/rettigheter-db.test.mjs
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { startPostgres, ROT } from '../../hus/test/pg.mjs';

const db = startPostgres();
after(() => db.stopp());
const OPPSETT = join(ROT, 'slektstre/supabase/oppsett.sql');
db.fil(OPPSETT); db.fil(OPPSETT); // skal tåle å kjøres flere ganger

// ----- Brukere -----
const bruker = Object.fromEntries(['admin', 'kari', 'ola', 'erik', 'siri', 'fremmed', 'utmeldt'].map((n) => [n, db.nyBruker(`${n}@eksempel.no`)]));
const { admin, kari, ola, erik, siri, fremmed, utmeldt } = bruker;
db.sql(`insert into public.medlemmer (bruker_id, rolle) values ('${admin}', 'admin'), ('${kari}', 'medlem'), ('${ola}', 'medlem'), ('${erik}', 'medlem'), ('${siri}', 'medlem'), ('${utmeldt}', 'medlem');`);

// ----- Familien (alt lagt inn av admin) -----
// Bestefar og Bestemor har Far og Onkel. Far og Mor har Kari og Ola (begge med egen bruker). Kari er gift med Erik
// (egen bruker), som har faren sin i en annen slekt. Onkel er gift med Tante, som har foreldrene sine i en annen slekt.
// Onkel og Tante har Fetter. Onkel har også Kusine med en som ikke står som partneren hans (Eks): henne ser ikke Kari.
// Siri hører til en helt annen slekt. Alene står for seg selv.
const ny = (fornavn, av = admin, eier = null) => db.sql(`insert into public.personer (fornavn, etternavn, opprettet_av, bruker_id) values ('${fornavn}', 'Eksempel', '${av}', ${eier ? `'${eier}'` : 'null'}) returning id;`);
const P = {};
for (const n of ['Bestefar', 'Bestemor', 'Far', 'Mor', 'Onkel', 'Tante', 'Tantefar', 'Tantemor', 'Fetter', 'Kusine', 'Eks', 'Svigerfar', 'Sirifar', 'Alene']) P[n] = ny(n);
P.Kari = ny('Kari', admin, kari); P.Ola = ny('Ola', admin, ola); P.Erik = ny('Erik', admin, erik); P.Siri = ny('Siri', admin, siri); P.Utmeldt = ny('Utmeldt', admin, utmeldt);
const kobling = (type, fra, til, variant) => db.sql(`insert into public.relasjoner (type, fra_id, til_id, variant, opprettet_av) values ('${type}', '${P[fra]}', '${P[til]}', '${variant}', '${admin}') returning id;`);
const K = {};
for (const [fra, til] of [['Bestefar', 'Far'], ['Bestemor', 'Far'], ['Bestefar', 'Onkel'], ['Bestemor', 'Onkel'], ['Far', 'Kari'], ['Mor', 'Kari'], ['Far', 'Ola'], ['Mor', 'Ola'],
  ['Onkel', 'Fetter'], ['Tante', 'Fetter'], ['Tantefar', 'Tante'], ['Tantemor', 'Tante'], ['Onkel', 'Kusine'], ['Eks', 'Kusine'], ['Svigerfar', 'Erik'], ['Sirifar', 'Siri']]) {
  K[`${fra}>${til}`] = kobling('forelder', fra, til, 'biologisk');
}
for (const [a, b] of [['Bestefar', 'Bestemor'], ['Far', 'Mor'], ['Onkel', 'Tante'], ['Kari', 'Erik'], ['Tantefar', 'Tantemor']]) K[`${a}+${b}`] = kobling('partner', a, b, 'gift');
db.sql(`delete from public.medlemmer where bruker_id = '${utmeldt}';`);

// ----- Hjelpere -----
const navn = (ider) => Object.entries(P).filter(([, id]) => ider.includes(id)).map(([n]) => n).sort().join(',');
const ser = (uid) => navn(db.som(uid, 'select id from public.personer').split('\n'));
/** Prøver å endre bosted. Gir true når raden faktisk ble endret. */
const endrer = (uid, hvem, verdi = `Sted ${Math.random()}`) => db.som(uid, `update public.personer set bosted = '${verdi}' where id = '${P[hvem]}' returning id`) === P[hvem];
const kan = (uid, hvem) => db.som(uid, `select public.kan_redigere('${P[hvem]}')`) === 't';
const nektet = (fn, m = /row-level security/) => assert.throws(fn, m);
const fil = (sti) => db.sql(`select count(*) from storage.objects where bucket_id = 'bilder' and name = '${sti}'`);
const serFil = (uid, sti) => db.som(uid, `select count(*) from storage.objects where bucket_id = 'bilder' and name = '${sti}'`);
const lastOpp = (uid, sti) => db.som(uid, `insert into storage.objects (bucket_id, name) values ('bilder', '${sti}')`);
const slettFil = (uid, sti) => db.som(uid, `delete from storage.objects where bucket_id = 'bilder' and name = '${sti}'`);
const koble = (uid, type, fra, til, variant = type === 'partner' ? 'gift' : 'biologisk') => db.som(uid, `insert into public.relasjoner (type, fra_id, til_id, variant) values ('${type}', '${fra}', '${til}', '${variant}') returning id`);
const nyPerson = (uid, fornavn) => db.som(uid, `insert into public.personer (fornavn, etternavn) values ('${fornavn}', 'Eksempel') returning id`);

test('synligheten er som før: Kari ser sin egen slekt og partnerne, ikke familien til de inngiftede', () => {
  assert.equal(ser(kari), 'Bestefar,Bestemor,Erik,Far,Fetter,Kari,Kusine,Mor,Ola,Onkel,Tante');
  assert.equal(ser(siri), 'Siri,Sirifar');
  assert.equal(ser(fremmed), '');
  assert.equal(ser(admin).split(',').length, Object.keys(P).length);
});

test('et medlem kan endre alle i sin egen slekt, også inngiftede, og det loggføres', () => {
  for (const hvem of ['Kari', 'Bestefar', 'Bestemor', 'Far', 'Mor', 'Onkel', 'Tante', 'Fetter', 'Kusine']) {
    assert.equal(kan(kari, hvem), true, hvem);
    assert.equal(endrer(kari, hvem), true, hvem);
  }
  db.som(kari, `update public.personer set fornavn = 'Bestefar', fodt = '1900', historie = 'Han var fisker.' where id = '${P.Bestefar}'`);
  assert.equal(db.sql(`select fodt || ' ' || historie || ' ' || (endret_av = '${kari}') from public.personer where id = '${P.Bestefar}'`), '1900 Han var fisker. true');
  assert.equal(db.sql(`select (gammel ->> 'fodt') is null and ny ->> 'fodt' = '1900' from public.endringer where bruker_id = '${kari}' and rad_id = '${P.Bestefar}' order by id desc limit 1`), 't', 'loggen har verdiene før og etter');
  // Broren ser den samme slekta, og kan det samme
  assert.equal(endrer(ola, 'Bestemor'), true);
});

test('siden til en som har egen bruker, endrer bare personen selv og admin', () => {
  for (const [uid, hvem] of [[kari, 'Ola'], [kari, 'Erik'], [ola, 'Kari'], [erik, 'Kari']]) {
    assert.equal(kan(uid, hvem), false, hvem);
    assert.equal(endrer(uid, hvem, 'Feil'), false, hvem);
  }
  assert.equal(db.sql(`select count(*) from public.personer where bosted = 'Feil'`), '0');
  assert.equal(endrer(ola, 'Ola') && endrer(admin, 'Ola') && endrer(admin, 'Erik'), true);
});

test('ingen kan endre utenfor sin egen slekt', () => {
  for (const hvem of ['Tantefar', 'Tantemor', 'Eks', 'Svigerfar', 'Sirifar', 'Siri', 'Alene']) {
    assert.equal(kan(kari, hvem), false, hvem);
    assert.equal(endrer(kari, hvem, 'Feil'), false, hvem);
  }
  // Erik er gift inn i Karis slekt: han ser Kari og faren sin, og kan ikke endre slekta hennes
  assert.equal(ser(erik), 'Erik,Kari,Svigerfar');
  assert.equal(endrer(erik, 'Svigerfar'), true);
  for (const hvem of ['Far', 'Bestefar', 'Tante']) assert.equal(endrer(erik, hvem, 'Feil'), false, hvem);
  assert.equal(db.sql(`select count(*) from public.personer where bosted = 'Feil'`), '0');
});

test('den som ikke er medlem (lenger), kan ingenting', () => {
  for (const uid of [fremmed, utmeldt, null]) {
    if (uid) assert.equal(kan(uid, 'Utmeldt') || kan(uid, 'Bestefar'), false);
    else nektet(() => db.som(null, `select public.kan_redigere('${P.Bestefar}')`), /permission denied/);
    if (uid) assert.equal(endrer(uid, 'Utmeldt', 'Feil') || endrer(uid, 'Bestefar', 'Feil'), false);
  }
  nektet(() => nyPerson(fremmed, 'Inntrenger'));
  nektet(() => nyPerson(utmeldt, 'Inntrenger'));
  assert.equal(db.som(utmeldt, `select public.kan_styre_vedlegg('${P.Utmeldt}', '${utmeldt}')`), 'f');
});

test('et medlem kan legge inn seg selv og dem rundt seg: barn, partner og koblinger i slekta', () => {
  const barn = nyPerson(kari, 'Barn');
  koble(kari, 'forelder', P.Kari, barn);
  // Ektefellen har egen bruker, men kan legges til som forelder til Karis egne barn (som før)
  koble(kari, 'forelder', P.Erik, barn);
  const kjaereste = nyPerson(kari, 'Kjæreste');
  const k = koble(kari, 'partner', P.Fetter, kjaereste, 'samboer');
  assert.equal(db.som(kari, `update public.relasjoner set variant = 'gift', start_dato = '1999' where id = '${k}' returning variant`), 'gift');
  assert.equal(db.som(kari, `update public.relasjoner set kilde = 'Kirkeboka' where id = '${K['Bestefar>Far']}' returning kilde`), 'Kirkeboka', 'koblinger mellom to i slekta');
  assert.equal(db.som(kari, `delete from public.relasjoner where id = '${k}' returning id`), k);
  assert.equal(db.sql(`select count(*) from public.endringer where bruker_id = '${kari}' and tabell = 'relasjoner' and rad_id = '${k}'`), '3', 'lagt til, endret og fjernet står i loggen');
  assert.equal(ser(kari).includes('Kari'), true);
  assert.equal(db.som(kari, `select count(*) from public.personer where id in ('${barn}', '${kjaereste}')`), '2');
});

test('koblinger til en som har egen bruker, eller til noen utenfor slekta, kan et medlem ikke lage eller endre', () => {
  const x = nyPerson(kari, 'Ekstra');
  for (const [type, fra] of [['forelder', P.Ola], ['partner', P.Ola], ['partner', P.Alene], ['forelder', P.Tantefar]]) nektet(() => koble(kari, type, fra, x), /ikke lov til å lage denne koblingen/);
  // Svaret røper ikke navn på noen hun ikke ser: «Tantefar er allerede forelder til Tante» får bare den som har lov
  nektet(() => koble(kari, 'forelder', P.Tantefar, P.Tante), /foreldre i en annen slekt/);
  nektet(() => koble(kari, 'partner', P.Tantefar, P.Tantemor), /ikke lov til å lage denne koblingen/);
  assert.throws(() => koble(admin, 'partner', P.Tantefar, P.Tantemor), /Tantefar Eksempel og Tantemor Eksempel er allerede registrert som partnere/);
  assert.equal(db.som(kari, `update public.relasjoner set kilde = 'Feil' where id = '${K['Far>Ola']}' returning id`), '');
  assert.equal(db.som(kari, `delete from public.relasjoner where id = '${K['Far>Ola']}' returning id`), '');
  assert.equal(db.sql(`select count(*) from public.relasjoner where kilde = 'Feil'`), '0');
});

test('foreldrene til en som har foreldre i en annen slekt, kan bare admin endre', () => {
  assert.equal(navn(db.som(kari, 'select unnest(public.foreldre_utenfor())').split('\n')), 'Erik,Kusine,Tante');
  assert.equal(navn(db.som(siri, 'select unnest(public.foreldre_utenfor())').split('\n')), '');
  assert.equal(db.som(fremmed, 'select cardinality(public.foreldre_utenfor())'), '0');
  const x = nyPerson(kari, 'Dobbel');
  // Tante ser ut til å mangle foreldre, men de står i en annen slekt: de skal ikke legges inn en gang til
  nektet(() => koble(kari, 'forelder', x, P.Tante), /foreldre i en annen slekt/);
  nektet(() => koble(kari, 'forelder', x, P.Tante, 'adoptiv'), /foreldre i en annen slekt/);
  // Kusine har én forelder Kari ser, og én hun ikke ser
  nektet(() => koble(kari, 'forelder', x, P.Kusine), /foreldre i en annen slekt/);
  assert.equal(db.som(kari, `update public.relasjoner set variant = 'adoptiv' where id = '${K['Onkel>Kusine']}' returning id`), '');
  assert.equal(db.som(kari, `delete from public.relasjoner where id = '${K['Onkel>Kusine']}' returning id`), '');
  // Alt annet om dem kan hun endre: opplysninger, partner og barn
  assert.equal(endrer(kari, 'Kusine') && endrer(kari, 'Tante'), true);
  koble(kari, 'forelder', P.Kusine, x);
  // Admin kan
  const y = db.som(admin, `insert into public.personer (fornavn) values ('Stefar') returning id`);
  koble(admin, 'forelder', y, P.Tante, 'ste');
});

test('slette personer: bare dem medlemmet selv har lagt inn', () => {
  for (const hvem of ['Bestefar', 'Tante', 'Ola', 'Kari']) nektet(() => db.som(kari, `select public.slett_person('${P[hvem]}')`), /ikke lov til å slette/);
  assert.equal(db.som(kari, `delete from public.personer where id = '${P.Bestefar}' returning id`), '');
  const x = nyPerson(kari, 'Feilført');
  db.som(kari, `select public.slett_person('${x}')`);
  assert.equal(db.sql(`select slettet is not null from public.personer where id = '${x}'`), 't');
  assert.equal(db.sql(`select count(*) from public.personer where id = '${P.Bestefar}' and slettet is null`), '1');
});

test('bilder: et medlem kan legge til hos alle i slekta, og endre og slette det hun selv har lagt inn', () => {
  const adminsFil = `${P.Bestefar}/admin.jpg`, karisFil = `${P.Bestefar}/kari.jpg`;
  lastOpp(admin, adminsFil);
  const adminsVedlegg = db.som(admin, `insert into public.person_bilder (person_id, sti, tekst) values ('${P.Bestefar}', '${adminsFil}', 'Fra admin') returning id`);
  lastOpp(kari, karisFil);
  const karisVedlegg = db.som(kari, `insert into public.person_bilder (person_id, sti, tekst) values ('${P.Bestefar}', '${karisFil}', 'Fra Kari') returning id`);
  assert.equal(db.sql(`select opprettet_av = '${kari}' from public.person_bilder where id = '${karisVedlegg}'`), 't');
  assert.equal(serFil(kari, adminsFil) + serFil(kari, karisFil), '11', 'hun ser begge bildene');
  // Sitt eget kan hun endre, også bytte fil
  const nyFil = `${P.Bestefar}/kari2.jpg`;
  lastOpp(kari, nyFil);
  assert.equal(db.som(kari, `update public.person_bilder set tekst = 'Rettet', sti = '${nyFil}' where id = '${karisVedlegg}' returning tekst`), 'Rettet');
  slettFil(kari, karisFil);
  assert.equal(fil(karisFil), '0', 'den gamle fila hennes er slettet');
  // Det admin har lagt inn, kan hun verken endre, slette eller ta fila til
  assert.equal(db.som(kari, `update public.person_bilder set tekst = 'Feil' where id = '${adminsVedlegg}' returning id`), '');
  assert.equal(db.som(kari, `delete from public.person_bilder where id = '${adminsVedlegg}' returning id`), '');
  slettFil(kari, adminsFil);
  assert.equal(fil(adminsFil) + db.sql(`select tekst from public.person_bilder where id = '${adminsVedlegg}'`), '1Fra admin');
  // Broren kan heller ikke røre det Kari la inn
  assert.equal(db.som(ola, `delete from public.person_bilder where id = '${karisVedlegg}' returning id`), '');
  slettFil(ola, nyFil);
  assert.equal(fil(nyFil), '1');
  // Hun kan ikke late som om en annen la det inn
  lastOpp(kari, `${P.Bestefar}/kari3.jpg`);
  nektet(() => db.som(kari, `insert into public.person_bilder (person_id, sti, opprettet_av) values ('${P.Bestefar}', '${P.Bestefar}/kari3.jpg', '${admin}')`));
  // Til slutt sletter hun sitt eget, med fila
  assert.equal(db.som(kari, `delete from public.person_bilder where id = '${karisVedlegg}' returning id`), karisVedlegg);
  assert.equal(serFil(kari, nyFil), '1', 'fila hennes kan hun fortsatt se, så hun kan rydde den bort');
  slettFil(kari, nyFil);
  assert.equal(fil(nyFil), '0');
  // Admin kan alt
  assert.equal(db.som(admin, `delete from public.person_bilder where id = '${adminsVedlegg}' returning id`), adminsVedlegg);
  slettFil(admin, adminsFil);
  assert.equal(fil(adminsFil), '0');
});

test('profilbilde: medlemmet kan bytte det hos en slektning, og det gamle bildet blir liggende', () => {
  const gammel = `${P.Bestemor}/gammel.jpg`, nytt = `${P.Bestemor}/nytt.jpg`;
  db.sql(`insert into storage.objects (bucket_id, name) values ('bilder', '${gammel}'); update public.personer set bilde_sti = '${gammel}' where id = '${P.Bestemor}';`);
  lastOpp(kari, nytt);
  assert.equal(db.som(kari, `update public.personer set bilde_sti = '${nytt}' where id = '${P.Bestemor}' returning bilde_sti`), nytt);
  slettFil(kari, gammel);
  assert.equal(fil(gammel), '1', 'så admin kan hente det tilbake');
  assert.equal(db.sql(`select gammel ->> 'bilde_sti' from public.endringer where rad_id = '${P.Bestemor}' and bruker_id = '${kari}' order by id desc limit 1`), gammel, 'og loggen sier hvilket det var');
});

test('på sin egen side råder medlemmet som før, også over det admin har lagt der', () => {
  const sti = `${P.Kari}/fra-admin.jpg`;
  lastOpp(admin, sti);
  const v = db.som(admin, `insert into public.person_bilder (person_id, sti, tekst) values ('${P.Kari}', '${sti}', 'Kari som barn') returning id`);
  assert.equal(db.som(kari, `update public.person_bilder set tekst = 'Meg' where id = '${v}' returning tekst`), 'Meg');
  assert.equal(db.som(kari, `delete from public.person_bilder where id = '${v}' returning id`), v);
  slettFil(kari, sti);
  assert.equal(fil(sti), '0');
});

test('filer hun ikke skal se, får hun verken lese, bruke eller slette', () => {
  // En fil uten vedlegg hos en slektning (f.eks. et gammelt utklipp), en privat fil, og en fil i en annen slekt
  const loes = `${P.Bestefar}/loes.jpg`, privat = `${P.Bestefar}/privat.jpg`, annen = `${P.Tantefar}/annen.jpg`;
  db.sql(`insert into storage.objects (bucket_id, name, owner_id) values ('bilder', '${loes}', null), ('bilder', '${privat}', null), ('bilder', '${annen}', null);
    insert into public.person_bilder (person_id, sti, privat, opprettet_av) values ('${P.Bestefar}', '${privat}', true, '${admin}'), ('${P.Tantefar}', '${annen}', false, '${admin}');`);
  for (const sti of [loes, privat, annen]) {
    assert.equal(serFil(kari, sti), '0', 'ser den ikke');
    nektet(() => db.som(kari, `insert into public.person_bilder (person_id, sti) values ('${P.Bestefar}', '${sti}')`), /Du kan bare bruke filer/);
    nektet(() => db.som(kari, `update public.personer set bilde_sti = '${sti}' where id = '${P.Bestefar}'`), /Du kan bare bruke filer/);
    nektet(() => db.som(kari, `update public.personer set bilde_sti = '${sti}' where id = '${P.Kari}'`), /Du kan bare bruke filer/);
    slettFil(kari, sti);
    assert.equal(fil(sti) + serFil(kari, sti), '10', 'og den ligger der fortsatt');
  }
  // Hun kan ikke laste opp hos en med egen bruker, eller utenfor slekta
  for (const hvem of ['Ola', 'Tantefar', 'Alene']) nektet(() => lastOpp(kari, `${P[hvem]}/x.jpg`));
  assert.equal(serFil(admin, loes) + serFil(admin, privat) + serFil(admin, annen), '111');
});

test('«Ser hele treet» gir bare innsyn, og en ekstra slekt gir også lov til å endre der', () => {
  db.sql(`update public.medlemmer set ser_alt = true where bruker_id = '${siri}';`);
  assert.equal(db.som(siri, 'select count(*) from public.personer'), db.sql('select count(*) from public.personer where slettet is null'), 'hun ser alle');
  assert.equal(navn(db.som(siri, 'select unnest(public.synlige_ider())').split('\n')), 'Siri,Sirifar', 'sin egen slekt er fortsatt bare to');
  assert.equal(endrer(siri, 'Sirifar'), true);
  for (const hvem of ['Bestefar', 'Tante', 'Alene', 'Kari']) assert.equal(endrer(siri, hvem, 'Feil'), false, hvem);
  nektet(() => lastOpp(siri, `${P.Bestefar}/siri.jpg`));
  db.sql(`update public.medlemmer set ser_alt = false where bruker_id = '${siri}'; insert into public.ekstra_slekt (bruker_id, person_id, gitt_av) values ('${siri}', '${P.Far}', '${admin}');`);
  assert.equal(endrer(siri, 'Bestefar') && endrer(siri, 'Far') && endrer(siri, 'Onkel'), true);
  for (const hvem of ['Kari', 'Ola', 'Tantefar', 'Alene']) assert.equal(endrer(siri, hvem, 'Feil'), false, hvem);
  assert.equal(db.sql(`select count(*) from public.personer where bosted = 'Feil'`), '0');
});

test('admin og databasens eier er ikke berørt', () => {
  for (const hvem of ['Ola', 'Tantefar', 'Alene', 'Bestefar']) assert.equal(endrer(admin, hvem), true, hvem);
  // Importene mine kjører som eieren av databasen, uten innlogget bruker
  const x = db.sql(`insert into public.personer (fornavn) values ('Importert') returning id;`);
  db.sql(`insert into public.relasjoner (type, fra_id, til_id, variant) values ('forelder', '${x}', '${P.Kusine}', 'ste');
    insert into public.person_bilder (person_id, sti, tekst) values ('${P.Tante}', '${P.Tante}/import.jpg', 'Lagt inn uten fil i lageret');
    update public.personer set bilde_sti = '${P.Tante}/import.jpg' where id = '${P.Tante}';`);
  assert.equal(db.sql(`select count(*) from public.person_bilder where sti = '${P.Tante}/import.jpg'`), '1');
});

test('de nye funksjonene er stengt for uinnloggede, og de to indre hjelperne for alle', () => {
  const navnene = `'kan_redigere','er_min','har_foreldre_utenfor','foreldre_utenfor','kan_styre_vedlegg','kan_styre_fil','kan_endre_relasjon','kan_redigere_sti'`;
  const kanKalle = (rolle) => db.sql(`select coalesce(string_agg(proname, ',' order by proname), '') from pg_proc where pronamespace = 'public'::regnamespace and proname in (${navnene}) and has_function_privilege('${rolle}', oid, 'execute')`);
  assert.equal(kanKalle('anon'), '');
  assert.equal(kanKalle('authenticated'), 'foreldre_utenfor,kan_endre_relasjon,kan_redigere,kan_redigere_sti,kan_styre_fil,kan_styre_vedlegg');
  assert.equal(db.sql(`select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname in (${navnene}) and coalesce(array_to_string(proconfig, ','), '') not like '%search_path=%'`), '0');
  // Ellers kunne et medlem spurt om en person utenfor slekta har foreldre
  nektet(() => db.som(kari, `select public.har_foreldre_utenfor('${P.Tantefar}')`), /permission denied/);
  nektet(() => db.som(kari, `select public.er_min('${P.Kari}')`), /permission denied/);
});
