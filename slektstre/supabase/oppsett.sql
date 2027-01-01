-- =====================================================================
--  Slektstre: databaseoppsett for Supabase (versjon 2)
--  Lim inn hele filen i Supabase → SQL Editor → Run.
--
--  Filen kan kjøres flere ganger uten å ødelegge data. Har du kjørt den
--  første versjonen (med far_id, mor_id og partner_id på personene),
--  flyttes alt over til den nye modellen automatisk:
--    * navn deles i fornavn / mellomnavn / etternavn
--    * far, mor og partner blir koblinger i tabellen «relasjoner»
--    * datoer gjøres om til datokoder (14.03.1952 → 1952-03-14). Datoer som
--      ikke kan tolkes sikkert, blir årstall med «?», og det som sto der
--      fra før, legges i «kilder» så ingenting går tapt.
-- =====================================================================

-- ---------- Datokoder ----------
-- Samme mønster som DATOKODE i js/dato.js:
--   1987-03-14  1987-03  1987  188X (tiår)  18XX (århundre)
--   1850~ (ca.)  1850? (usikkert)  <1900 (før)  >1850 (etter)  1850..1860 (mellom)
create or replace function public.er_datokode(k text) returns boolean
language sql immutable set search_path = '' as $$
  select k ~ '^(?:[<>](?:\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?|\d{3}X|\d{2}XX)|(?:\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?|\d{3}X|\d{2}XX)\.\.(?:\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?|\d{3}X|\d{2}XX)|(?:\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?|\d{3}X|\d{2}XX)[~?]?)$';
$$;

-- Gjør en dato fra versjon 1 (fritekst) om til en datokode
create or replace function public.gammel_dato_til_kode(t text) returns text
language plpgsql immutable set search_path = '' as $$
declare
  m text[];
begin
  t := btrim(coalesce(t, ''));
  if t = '' then return null; end if;
  if public.er_datokode(t) then return t; end if;
  m := regexp_match(t, '^(\d{1,2})\.(\d{1,2})\.(\d{4})$');
  if m is not null then
    begin
      return to_char(make_date(m[3]::int, m[2]::int, m[1]::int), 'YYYY-MM-DD');
    exception when others then
      null; -- f.eks. 31.02.1990: faller tilbake til årstallet
    end;
  end if;
  m := regexp_match(t, '(\d{4})');
  if m is not null then return m[1] || '?'; end if;
  return null;
end $$;

-- ---------- Tabeller ----------

-- Hvem som har tilgang til treet, og hvem som er admin
create table if not exists public.medlemmer (
  bruker_id  uuid primary key references auth.users on delete cascade,
  rolle      text not null default 'medlem' check (rolle in ('admin', 'medlem')),
  opprettet  timestamptz not null default now()
);
-- Admin kan la et medlem se hele treet. Ellers ser medlemmer bare sin egen slekt (se synlige_ider).
alter table public.medlemmer add column if not exists ser_alt boolean not null default false;

-- Personene ("karakterene") i treet: nodene i grafen
create table if not exists public.personer (
  id            uuid primary key default gen_random_uuid(),
  bruker_id     uuid unique references auth.users on delete set null,
  opprettet_av  uuid default auth.uid() references auth.users on delete set null,
  opprettet     timestamptz not null default now(),
  endret        timestamptz not null default now()
);

alter table public.personer
  add column if not exists fornavn      text,
  add column if not exists mellomnavn   text,
  add column if not exists etternavn    text,
  add column if not exists fodenavn     text,   -- etternavn ved fødsel (pikenavn)
  add column if not exists andre_navn   text,   -- kallenavn, andre stavemåter
  add column if not exists kjonn        text,   -- m, k, a (annet) eller tomt
  add column if not exists fodt         text,   -- datokode
  add column if not exists dod          text,   -- datokode
  add column if not exists er_dod       boolean not null default false,
  add column if not exists fodested     text,
  add column if not exists dodssted     text,
  add column if not exists bosted       text,
  add column if not exists yrke         text,
  add column if not exists hobbyer      text,
  add column if not exists historie     text,
  add column if not exists kilder       text,
  add column if not exists bilde_sti    text,
  add column if not exists slettet      timestamptz,  -- i papirkurven
  add column if not exists slettet_av   uuid references auth.users on delete set null,
  add column if not exists slatt_inn_i  uuid references public.personer on delete set null,
  add column if not exists endret_av    uuid references auth.users on delete set null;

-- Koblingene mellom personene: kantene i grafen.
--   forelder: fra = forelderen, til = barnet (biologisk, adoptiv, ste eller foster)
--   partner:  fra og til i vilkårlig rekkefølge (gift, forlovet, samboer, kjærester eller ukjent form)
create table if not exists public.relasjoner (
  id            uuid primary key default gen_random_uuid(),
  type          text not null check (type in ('forelder', 'partner')),
  fra_id        uuid not null references public.personer on delete cascade,
  til_id        uuid not null references public.personer on delete cascade,
  variant       text not null,
  sikkerhet     text not null default 'sikker' check (sikkerhet in ('sikker', 'usikker')),
  start_dato    text check (public.er_datokode(start_dato)),
  slutt_dato    text check (public.er_datokode(slutt_dato)),
  avsluttet     text check (avsluttet in ('skilt', 'separert', 'brudd')),
  kilde         text,
  merknad       text,
  opprettet_av  uuid default auth.uid() references auth.users on delete set null,
  opprettet     timestamptz not null default now(),
  endret        timestamptz not null default now(),
  constraint relasjoner_ikke_seg_selv check (fra_id <> til_id),
  constraint relasjoner_gyldig_variant check (
    (type = 'forelder' and variant in ('biologisk', 'adoptiv', 'ste', 'foster') and avsluttet is null)
    or (type = 'partner' and variant in ('gift', 'forlovet', 'samboer', 'kjaerester', 'partner')))
);
-- «Forlovet» kom til senere: gir databaser som fantes fra før, den samme regelen
alter table public.relasjoner drop constraint if exists relasjoner_gyldig_variant;
alter table public.relasjoner add constraint relasjoner_gyldig_variant check (
  (type = 'forelder' and variant in ('biologisk', 'adoptiv', 'ste', 'foster') and avsluttet is null)
  or (type = 'partner' and variant in ('gift', 'forlovet', 'samboer', 'kjaerester', 'partner')));

-- Én foreldrekobling per par, og ett partnerskap per par (uansett rekkefølge)
create unique index if not exists relasjoner_forelder_unik on public.relasjoner (fra_id, til_id) where type = 'forelder';
create unique index if not exists relasjoner_partner_unik on public.relasjoner (least(fra_id, til_id), greatest(fra_id, til_id)) where type = 'partner';
create index if not exists relasjoner_fra_idx on public.relasjoner (fra_id);
create index if not exists relasjoner_til_idx on public.relasjoner (til_id);

-- Bildegalleri per person
create table if not exists public.person_bilder (
  id            uuid primary key default gen_random_uuid(),
  person_id     uuid not null references public.personer on delete cascade,
  sti           text not null,
  tekst         text,
  opprettet_av  uuid default auth.uid() references auth.users on delete set null,
  opprettet     timestamptz not null default now()
);
create index if not exists person_bilder_person_idx on public.person_bilder (person_id);

-- Vedlegg: bilder, avisutklipp og dokumenter (bilde eller PDF), med dato, kilde og lenke.
-- Et vedlegg kan være bare en lenke (uten fil), og kan gjelde flere personer (ogsa).
alter table public.person_bilder
  add column if not exists type   text not null default 'bilde',
  add column if not exists dato   text,
  add column if not exists kilde  text,
  add column if not exists lenke  text,
  add column if not exists ogsa   uuid[] not null default '{}';
alter table public.person_bilder alter column sti drop not null;
alter table public.person_bilder drop constraint if exists person_bilder_type_check;
alter table public.person_bilder add constraint person_bilder_type_check check (type in ('bilde', 'avis', 'dokument'));
alter table public.person_bilder drop constraint if exists person_bilder_dato_check;
alter table public.person_bilder add constraint person_bilder_dato_check check (public.er_datokode(dato));
alter table public.person_bilder drop constraint if exists person_bilder_lenke_check;
alter table public.person_bilder add constraint person_bilder_lenke_check check (lenke is null or lenke ~* '^https?://');
alter table public.person_bilder drop constraint if exists person_bilder_fil_eller_lenke;
alter table public.person_bilder add constraint person_bilder_fil_eller_lenke check (sti is not null or lenke is not null);
create index if not exists person_bilder_ogsa_idx on public.person_bilder using gin (ogsa);
-- «Bare for meg»: vedlegg som bare admin ser
alter table public.person_bilder add column if not exists privat boolean not null default false;

-- Invitasjonslenker: én lenke gir én bruker tilgang og kobler den til en karakter
create table if not exists public.invitasjoner (
  kode          text primary key default replace(gen_random_uuid()::text, '-', ''),
  person_id     uuid not null references public.personer on delete cascade,
  opprettet_av  uuid default auth.uid() references auth.users on delete set null,
  opprettet     timestamptz not null default now(),
  utloper       timestamptz not null default now() + interval '30 days',
  brukt_av      uuid references auth.users on delete set null,
  brukt         timestamptz
);
-- En invitasjon kan også gå til en e-post (Koble e-post i Admin). Den brukes av seg selv
-- første gang den e-posten logger inn, uansett nettleser.
alter table public.invitasjoner add column if not exists epost text;
create index if not exists invitasjoner_epost_idx on public.invitasjoner (lower(epost)) where epost is not null;

-- Endringslogg: hvem endret hva og når, med verdiene før og etter
create table if not exists public.endringer (
  id           bigint generated always as identity primary key,
  tid          timestamptz not null default now(),
  bruker_id    uuid,
  tabell       text not null,
  rad_id       uuid,
  person_ider  uuid[] not null default '{}',
  handling     text not null check (handling in ('insert', 'update', 'delete')),
  gammel       jsonb,
  ny           jsonb
);
create index if not exists endringer_tid_idx on public.endringer (tid desc);
create index if not exists endringer_personer_idx on public.endringer using gin (person_ider);

-- «Ikke samme person»: par fra «Kanskje samme person» i Admin som er sjekket og ikke er
-- samme person. De kommer ikke opp i lista igjen. Rekkefølgen i paret spiller ingen rolle.
create table if not exists public.ikke_samme (
  id          uuid primary key default gen_random_uuid(),
  person_a    uuid not null references public.personer on delete cascade,
  person_b    uuid not null references public.personer on delete cascade,
  avgjort_av  uuid default auth.uid() references auth.users on delete set null,
  avgjort     timestamptz not null default now(),
  constraint ikke_samme_to_personer check (person_a <> person_b)
);
create unique index if not exists ikke_samme_par on public.ikke_samme (least(person_a, person_b), greatest(person_a, person_b));

-- Private notater: tekst og kilder om en person som bare admin ser. De ligger i en egen tabell,
-- så de aldri kommer med når andre henter personer, søker eller ser i loggen.
create table if not exists public.person_privat (
  person_id  uuid primary key references public.personer on delete cascade,
  tekst      text,
  kilder     text,
  endret_av  uuid default auth.uid() references auth.users on delete set null,
  endret     timestamptz not null default now()
);

-- Flere slekter for et medlem: admin kan la et medlem se slekta til en annen person også
-- (forfedrene hennes, alle som stammer fra dem, og partnerne deres), i tillegg til sin egen.
-- Velger du en person langt oppe, får medlemmet bare den grenen; velger du en person nede, alle linjene hennes.
create table if not exists public.ekstra_slekt (
  bruker_id  uuid not null references public.medlemmer (bruker_id) on delete cascade,
  person_id  uuid not null references public.personer on delete cascade,
  gitt_av    uuid default auth.uid() references auth.users on delete set null,
  opprettet  timestamptz not null default now(),
  primary key (bruker_id, person_id)
);

-- Fortellinger på tvers av personene (kapitlene på #/fortellinger). `personer` er alle som er med, og styrer
-- hvem som får lese: et medlem ser bare fortellinger der alle er i deres del av slekta.
create table if not exists public.fortellinger (
  id          text primary key check (id ~ '^[a-z0-9-]+$'),  -- står i adressen: #/fortellinger/<id>
  nr          int,                                            -- rekkefølgen
  tittel      text not null,
  ingress     text,
  tekst       text not null,                                  -- samme skrivemåte som historiene på personsidene
  bilde_id    uuid references public.person_bilder on delete set null,
  bildefokus  text check (bildefokus in ('topp', 'midt', 'bunn')),
  steder      text[] not null default '{}',
  fra         int,
  til         int,
  personer    uuid[] not null default '{}',
  klar        boolean not null default false,                 -- av: bare admin ser den
  endret      timestamptz not null default now()
);

-- ---------- Flytt over fra versjon 1 ----------

-- Triggere og regler legges på igjen lenger ned
drop trigger if exists vern_personer on public.personer;
drop function if exists public.vern_personer();
drop trigger if exists sjekk_relasjon on public.relasjoner;
drop trigger if exists logg_personer on public.personer;
drop trigger if exists logg_relasjoner on public.relasjoner;
drop policy if exists "legg til personer" on public.personer;
drop policy if exists "endre personer" on public.personer;
drop policy if exists "slette personer" on public.personer;
drop policy if exists "medlemmer ser personer" on public.personer;

do $$
declare
  rad record;
  ny_fodt text;
  ny_dod text;
  merk text;
begin
  -- Navn: «Tobias Mellum Jondahl» → fornavn Tobias, mellomnavn Mellum, etternavn Jondahl
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'personer'
               and column_name = 'navn' and is_generated = 'NEVER') then
    execute $q$
      update public.personer p set
        fornavn    = nullif(d.ord[1], ''),
        mellomnavn = case when cardinality(d.ord) > 2 then array_to_string(d.ord[2:cardinality(d.ord) - 1], ' ') end,
        etternavn  = case when cardinality(d.ord) > 1 then d.ord[cardinality(d.ord)] end
      from (select id, regexp_split_to_array(btrim(navn), '\s+') as ord from public.personer) d
      where d.id = p.id and p.fornavn is null and p.mellomnavn is null and p.etternavn is null
    $q$;
    execute 'alter table public.personer drop column navn';
  end if;

  -- Far, mor og partner blir koblinger
  if exists (select 1 from information_schema.columns
             where table_schema = 'public' and table_name = 'personer' and column_name = 'far_id') then
    execute $q$
      insert into public.relasjoner (type, fra_id, til_id, variant, opprettet_av, opprettet)
      select 'forelder', far_id, id, 'biologisk', opprettet_av, opprettet
      from public.personer where far_id is not null and far_id <> id
      on conflict do nothing
    $q$;
    execute $q$
      insert into public.relasjoner (type, fra_id, til_id, variant, opprettet_av, opprettet)
      select 'forelder', mor_id, id, 'biologisk', opprettet_av, opprettet
      from public.personer where mor_id is not null and mor_id <> id
      on conflict do nothing
    $q$;
    execute $q$
      insert into public.relasjoner (type, fra_id, til_id, variant)
      select distinct 'partner', least(id, partner_id), greatest(id, partner_id), 'partner'
      from public.personer where partner_id is not null and partner_id <> id
      on conflict do nothing
    $q$;
    execute 'alter table public.personer drop column if exists far_id, drop column if exists mor_id, drop column if exists partner_id';
  end if;

  -- Har noen en dødsdato, er de døde
  update public.personer set er_dod = true where dod is not null and btrim(dod) <> '' and not er_dod;

  -- Datoer som ikke er datokoder ennå
  for rad in
    select id, fodt, dod from public.personer
    where (fodt is not null and not public.er_datokode(fodt))
       or (dod is not null and not public.er_datokode(dod))
  loop
    merk := null;
    ny_fodt := rad.fodt;
    ny_dod := rad.dod;
    if rad.fodt is not null and not public.er_datokode(rad.fodt) then
      ny_fodt := public.gammel_dato_til_kode(rad.fodt);
      if btrim(rad.fodt) <> '' and (ny_fodt is null or ny_fodt like '%?') then
        merk := concat_ws(E'\n', merk, 'Født (slik det sto før): ' || btrim(rad.fodt));
      end if;
    end if;
    if rad.dod is not null and not public.er_datokode(rad.dod) then
      ny_dod := public.gammel_dato_til_kode(rad.dod);
      if btrim(rad.dod) <> '' and (ny_dod is null or ny_dod like '%?') then
        merk := concat_ws(E'\n', merk, 'Død (slik det sto før): ' || btrim(rad.dod));
      end if;
    end if;
    update public.personer
    set fodt = ny_fodt, dod = ny_dod, kilder = concat_ws(E'\n', kilder, merk)
    where id = rad.id;
  end loop;
end $$;

-- Navnet settes sammen av delene. Tomt navn betyr ukjent person.
alter table public.personer add column if not exists navn text generated always as (
  nullif(btrim(regexp_replace(
    coalesce(fornavn, '') || ' ' || coalesce(mellomnavn, '') || ' ' || coalesce(etternavn, ''),
    '\s+', ' ', 'g')), '')
) stored;

alter table public.personer drop constraint if exists personer_kjonn_check;
alter table public.personer add constraint personer_kjonn_check check (kjonn in ('m', 'k', 'a'));
alter table public.personer drop constraint if exists personer_fodt_check;
alter table public.personer add constraint personer_fodt_check check (public.er_datokode(fodt));
alter table public.personer drop constraint if exists personer_dod_check;
alter table public.personer add constraint personer_dod_check check (public.er_datokode(dod));

-- ---------- Hjelpefunksjoner ----------

create or replace function public.er_medlem() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from medlemmer where bruker_id = auth.uid());
$$;

create or replace function public.er_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from medlemmer where bruker_id = auth.uid() and rolle = 'admin');
$$;

-- Karakteren til innlogget bruker
create or replace function public.min_person() returns uuid
language sql stable security definer set search_path = public as $$
  select id from personer where bruker_id = auth.uid() and slettet is null;
$$;

-- ---------- Hvem ser hvem ----------
-- Admin, og medlemmer admin har gitt «Ser hele treet», ser alle. Andre medlemmer ser sin egen
-- slekt: forfedrene sine (gjennom biologiske og adopterte foreldre), alle som stammer fra dem,
-- partnerne til alle disse, og personer de selv har lagt inn. Partnernes familie (svigerforeldre,
-- svogere og svigerinner og slekta deres) ser de ikke. Admin kan gi et medlem flere slekter
-- (ekstra_slekt): da regnes slekta til de valgte personene med på samme måte.
-- Samme regel som synligeIder i js/regler.js.
create or replace function public.ser_alt() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from medlemmer where bruker_id = auth.uid() and (rolle = 'admin' or ser_alt));
$$;

create or replace function public.synlige_ider() returns uuid[]
language sql stable security definer set search_path = public as $$
  with recursive
  forfedre(id) as (
    -- Medlemmets egen karakter, og personene admin har gitt det slekta til (ekstra_slekt)
    select id from personer
    where slettet is null
      and (bruker_id = auth.uid() or id in (select person_id from ekstra_slekt where bruker_id = auth.uid()))
    union
    select r.fra_id from relasjoner r join forfedre f on r.til_id = f.id
    where r.type = 'forelder' and r.variant in ('biologisk', 'adoptiv')
  ),
  slekt(id) as (
    select id from forfedre
    union
    select r.til_id from relasjoner r join slekt s on r.fra_id = s.id
    where r.type = 'forelder' and r.variant in ('biologisk', 'adoptiv')
  )
  select coalesce(array_agg(distinct x.id), '{}') from (
    select id from slekt
    union
    select r.til_id from relasjoner r join slekt s on r.fra_id = s.id where r.type = 'partner'
    union
    select r.fra_id from relasjoner r join slekt s on r.til_id = s.id where r.type = 'partner'
    union
    select id from personer where opprettet_av = auth.uid()
  ) x;
$$;

-- Er fila et vedlegg merket «Bare for meg»? (Brukes av lagringsreglene nederst.)
create or replace function public.fil_er_privat(p_sti text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from person_bilder where sti = p_sti and privat);
$$;

create or replace function public.navn_paa(p uuid) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select navn from personer where id = p), 'Ukjent person');
$$;

-- Bare til feilmeldinger inne i databasen. Stengt utenfra, så ingen kan slå opp
-- et navn ut fra en id (id-en står i adressen til personsidene).
revoke execute on function public.navn_paa(uuid) from public, anon, authenticated;

-- ---------- Hvem kan endre hva ----------
-- Admin kan endre alt. Et medlem kan endre det det ser av sin egen slekt: sin egen side og alle i
-- slekta si (de samme som synlige_ider gir: forfedrene, alle som stammer fra dem, partnerne deres
-- og personer medlemmet selv har lagt inn). Unntak: siden til en som har egen bruker, endres bare av
-- personen selv og admin. «Ser hele treet» gir bare innsyn: medlemmet endrer fortsatt bare i sin
-- egen slekt. Samme regel som kanRedigere i js/regler.js.
create or replace function public.kan_redigere(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.er_admin() or (public.er_medlem() and exists (
    select 1 from personer x
    where x.id = p and x.slettet is null
      and (x.bruker_id = auth.uid()
        or (x.bruker_id is null
            -- Slekta regnes bare ut når de to enkle sjekkene over ikke holder
            and (x.opprettet_av = auth.uid() or x.id = any ((select public.synlige_ider())::uuid[]))))
  ));
$$;

-- «Mine»: min egen side, og personer jeg selv har lagt inn, så lenge de ikke har egen bruker.
-- Det som ikke kan angres (slette en person, endre eller slette andres vedlegg og filer), kan et
-- medlem bare gjøre her. Samme regel som erMin i js/regler.js.
create or replace function public.er_min(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.er_medlem() and exists (
    select 1 from personer
    where id = p and slettet is null
      and (bruker_id = auth.uid() or (bruker_id is null and opprettet_av = auth.uid()))
  );
$$;

-- Et medlem kan slette personer det selv har lagt inn. Ingen kan slette sin egen karakter
-- (kanSlette i js/regler.js).
create or replace function public.kan_slette(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from personer
    where id = p and slettet is null
      and bruker_id is distinct from auth.uid()
      and (public.er_admin() or (bruker_id is null and opprettet_av = auth.uid()))
  );
$$;

-- Har personen foreldre utenfor slekta mi? Det gjelder særlig inngiftede: foreldrene deres hører
-- til en annen slekt, og vises ikke for medlemmet. Da ser det ut som om foreldrene mangler.
create or replace function public.har_foreldre_utenfor(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from relasjoner r
    where r.type = 'forelder' and r.til_id = p
      and not (r.fra_id = any ((select public.synlige_ider())::uuid[])));
$$;

-- Alle i slekta mi som har foreldre utenfor den. Nettsiden bruker lista til å la være å tilby
-- «legg til forelder» hos dem (foreldreUtenfor i js/regler.js). Slekta regnes ut én gang.
create or replace function public.foreldre_utenfor() returns uuid[]
language sql stable security definer set search_path = public as $$
  with mine as materialized (select unnest(public.synlige_ider()) as id)
  select coalesce(array_agg(distinct r.til_id), '{}')
  from relasjoner r
  where public.er_medlem() and r.type = 'forelder'
    and exists (select 1 from mine m where m.id = r.til_id)
    and not exists (select 1 from mine m where m.id = r.fra_id);
$$;

-- Du kan koble sammen personer du kan redigere. I tillegg kan du legge til partneren din som
-- forelder til barna dine. Foreldrene til en som har foreldre utenfor slekta di, kan bare admin
-- endre: ellers kunne de samme foreldrene blitt lagt inn en gang til.
-- Samme regel som kanEndreRelasjon i js/regler.js.
create or replace function public.kan_endre_relasjon(p_type text, p_fra uuid, p_til uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.er_admin()
    or (not (p_type = 'forelder' and public.har_foreldre_utenfor(p_til))
        and ((public.kan_redigere(p_fra) and public.kan_redigere(p_til))
          or (p_type = 'forelder'
              and public.min_person() is not null
              and public.kan_redigere(p_til)
              and exists (select 1 from relasjoner
                          where type = 'partner'
                            and ((fra_id = p_fra and til_id = public.min_person())
                              or (fra_id = public.min_person() and til_id = p_fra)))
              and exists (select 1 from relasjoner
                          where type = 'forelder' and fra_id = public.min_person() and til_id = p_til))));
$$;

-- Vedlegg: alle som kan redigere personen, kan legge til. Å endre eller slette et vedlegg
-- loggføres ikke, og fila slettes for godt. Det kan derfor bare admin, den som la vedlegget inn,
-- og den som råder over siden (er_min). Samme regel som kanStyreVedlegg i js/regler.js.
create or replace function public.kan_styre_vedlegg(p_person uuid, p_lagt_inn_av uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.er_admin()
    or public.er_min(p_person)
    or (p_lagt_inn_av = auth.uid() and public.kan_redigere(p_person));
$$;

-- Bilder lagres som "<person-id>/<fil>.jpg". Er personen slått sammen med en annen,
-- gjelder rettighetene til den de ble slått inn i.
create or replace function public.kan_redigere_sti(sti text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  pid uuid;
begin
  pid := split_part(sti, '/', 1)::uuid;
  return public.kan_redigere(pid) or exists (
    select 1 from personer where id = pid and slatt_inn_i is not null and public.kan_redigere(slatt_inn_i));
exception when others then
  return false;
end $$;

-- Filer som ikke følger en rad (rett etter opplasting, eller når raden er borte): dem ser og
-- sletter bare admin, den som lastet opp fila, og den som råder over siden fila ligger hos (er_min).
-- Filene til vedlegg merket «Bare for meg» rører bare admin. `p_eier` er owner_id på fila.
create or replace function public.kan_styre_fil(p_sti text, p_eier text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare
  pid uuid;
begin
  if public.er_admin() then return true; end if;
  if public.fil_er_privat(p_sti) then return false; end if;
  pid := split_part(p_sti, '/', 1)::uuid;
  return public.er_min(pid)
    or exists (select 1 from personer where id = pid and slatt_inn_i is not null and public.er_min(slatt_inn_i))
    or (p_eier is not null and p_eier = auth.uid()::text and public.kan_redigere_sti(p_sti));
exception when others then
  return false;
end $$;

-- ---------- Regler for koblinger (samme som sjekkRelasjon i js/regler.js) ----------

create or replace function public.sjekk_relasjon() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- Den som ikke har lov til å lage koblingen, får vite det her, før reglene under svarer med navn
  -- på dem det gjelder. (Radregelen «legg til koblinger» sier det samme, men slår til etter denne
  -- funksjonen.) Gjelder innloggede som ikke er admin; databasens eier går fri.
  if tg_op = 'INSERT' and auth.uid() is not null and not public.er_admin() then
    if new.type = 'forelder' and public.kan_redigere(new.til_id) and public.har_foreldre_utenfor(new.til_id) then
      raise exception 'Denne personen har foreldre i en annen slekt, som ikke vises for deg. Bare admin kan endre foreldrene.' using errcode = '42501';
    end if;
    if not public.kan_endre_relasjon(new.type, new.fra_id, new.til_id) then
      raise exception 'Du har ikke lov til å lage denne koblingen. Du kan koble sammen personer du selv kan redigere.' using errcode = '42501';
    end if;
  end if;

  -- Én kobling av gangen, så to samtidige endringer ikke til sammen kan lage en ring
  -- eller gi noen tre biologiske foreldre
  perform pg_advisory_xact_lock(hashtext('slekt.relasjoner'));

  if new.type = 'forelder' then
    if exists (select 1 from relasjoner where id <> new.id and type = 'forelder'
               and fra_id = new.fra_id and til_id = new.til_id) then
      raise exception '% er allerede forelder til %.', navn_paa(new.fra_id), navn_paa(new.til_id);
    end if;
    if exists (select 1 from relasjoner where id <> new.id and type = 'forelder'
               and fra_id = new.til_id and til_id = new.fra_id) then
      raise exception '% er allerede forelder til %.', navn_paa(new.til_id), navn_paa(new.fra_id);
    end if;
    if exists (select 1 from relasjoner where id <> new.id and type = 'partner'
               and ((fra_id = new.fra_id and til_id = new.til_id) or (fra_id = new.til_id and til_id = new.fra_id))) then
      raise exception '% og % er partnere og kan ikke også være forelder og barn.', navn_paa(new.fra_id), navn_paa(new.til_id);
    end if;
    if new.variant = 'biologisk' and (
         select count(*) from relasjoner
         where id <> new.id and type = 'forelder' and til_id = new.til_id and variant = 'biologisk') >= 2 then
      raise exception '% har allerede to biologiske foreldre. Velg en annen type (adoptiv, ste eller foster), eller fjern en av de andre først.', navn_paa(new.til_id);
    end if;
    -- Ingen kan bli sin egen forfar: forelderen kan ikke være etterkommer av barnet
    if exists (
      with recursive ned(pid) as (
        select r.til_id from relasjoner r
        where r.type = 'forelder' and r.fra_id = new.til_id and r.id <> new.id
        union
        select r.til_id from relasjoner r join ned on r.fra_id = ned.pid
        where r.type = 'forelder' and r.id <> new.id
      )
      select 1 from ned where pid = new.fra_id
    ) then
      raise exception '% er etterkommer av %, og kan ikke også være forelderen. Da ville noen blitt sin egen forfar.', navn_paa(new.fra_id), navn_paa(new.til_id);
    end if;
  else
    if exists (select 1 from relasjoner where id <> new.id and type = 'partner'
               and ((fra_id = new.fra_id and til_id = new.til_id) or (fra_id = new.til_id and til_id = new.fra_id))) then
      raise exception '% og % er allerede registrert som partnere.', navn_paa(new.fra_id), navn_paa(new.til_id);
    end if;
    if exists (select 1 from relasjoner where id <> new.id and type = 'forelder'
               and ((fra_id = new.fra_id and til_id = new.til_id) or (fra_id = new.til_id and til_id = new.fra_id))) then
      raise exception '% og % er forelder og barn, og kan ikke også være partnere.', navn_paa(new.fra_id), navn_paa(new.til_id);
    end if;
  end if;
  return new;
end $$;

create trigger sjekk_relasjon before insert or update on public.relasjoner
  for each row execute function public.sjekk_relasjon();

-- ---------- Tidsstempel og endringslogg ----------

create or replace function public.stemple() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.endret := now();
  if tg_table_name in ('personer', 'person_privat') then
    new.endret_av := auth.uid();
  end if;
  return new;
end $$;

-- Et vedlegg eller et profilbilde kan bare peke på en fil som ligger hos en person man kan redigere, og som man
-- har lov til å se fra før: en fil man nettopp har lastet opp, eller en som alt står i et vedlegg eller et
-- profilbilde man ser. Oppslaget i lageret går gjennom reglene til brukeren selv (funksjonen kjører som brukeren).
-- Uten dette kunne et medlem som kjente adressen til en fil, pekt sitt eget vedlegg på den og dermed fått lese den,
-- fordi filene følger radene (se «Bildelagring» nederst). Gjelder dem som kommer inn via nettsiden: databasens egne
-- funksjoner (sammenslåing) og den som eier databasen, går fri.
create or replace function public.sjekk_filsti() returns trigger
language plpgsql set search_path = '' as $$
declare
  ny text;
  gammel text;
begin
  if tg_table_name = 'personer' then
    ny := new.bilde_sti;
    if tg_op = 'UPDATE' then gammel := old.bilde_sti; end if;
  else
    ny := new.sti;
    if tg_op = 'UPDATE' then gammel := old.sti; end if;
  end if;
  if ny is not null and ny is distinct from gammel
     and current_user in ('authenticated', 'anon')
     and not (public.kan_redigere_sti(ny)
              and (public.er_admin()
                   or exists (select 1 from storage.objects o where o.bucket_id = 'bilder' and o.name = ny))) then
    raise exception 'Du kan bare bruke filer du selv kan se, og som ligger hos en person du kan redigere.' using errcode = '42501';
  end if;
  return new;
end $$;

drop trigger if exists sjekk_filsti on public.personer;
create trigger sjekk_filsti before insert or update on public.personer
  for each row execute function public.sjekk_filsti();
drop trigger if exists sjekk_filsti on public.person_bilder;
create trigger sjekk_filsti before insert or update on public.person_bilder
  for each row execute function public.sjekk_filsti();

drop trigger if exists stemple_personer on public.personer;
create trigger stemple_personer before update on public.personer
  for each row execute function public.stemple();
drop trigger if exists stemple_relasjoner on public.relasjoner;
create trigger stemple_relasjoner before update on public.relasjoner
  for each row execute function public.stemple();
drop trigger if exists stemple_person_privat on public.person_privat;
create trigger stemple_person_privat before update on public.person_privat
  for each row execute function public.stemple();

create or replace function public.logg_endring() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  gammel jsonb := case when tg_op <> 'INSERT' then to_jsonb(old) end;
  ny jsonb := case when tg_op <> 'DELETE' then to_jsonb(new) end;
  rad jsonb := coalesce(ny, gammel);
begin
  -- Lagring uten faktiske endringer logges ikke
  if tg_op = 'UPDATE' and (gammel - 'endret' - 'endret_av') = (ny - 'endret' - 'endret_av') then
    return null;
  end if;
  insert into endringer (bruker_id, tabell, rad_id, person_ider, handling, gammel, ny)
  values (
    auth.uid(), tg_table_name, (rad ->> 'id')::uuid,
    case when tg_table_name = 'relasjoner'
      then array[(rad ->> 'fra_id')::uuid, (rad ->> 'til_id')::uuid]
      else array[(rad ->> 'id')::uuid] end,
    lower(tg_op), gammel, ny);
  return null;
end $$;

create trigger logg_personer after insert or update or delete on public.personer
  for each row execute function public.logg_endring();
create trigger logg_relasjoner after insert or update or delete on public.relasjoner
  for each row execute function public.logg_endring();

-- Slettes en person for godt, blir vedlegg som også gjelder andre, liggende hos den første av dem
create or replace function public.behold_delte_vedlegg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  update person_bilder set person_id = ogsa[1], ogsa = ogsa[2:]
  where person_id = old.id and cardinality(ogsa) > 0;
  update person_bilder set ogsa = array_remove(ogsa, old.id) where old.id = any(ogsa);
  return old;
end $$;
revoke execute on function public.behold_delte_vedlegg() from public, anon, authenticated;
drop trigger if exists behold_delte_vedlegg on public.personer;
create trigger behold_delte_vedlegg before delete on public.personer
  for each row execute function public.behold_delte_vedlegg();

-- Alle teksten lenker til, er med i `personer`, også når noen har glemt å føre dem opp
create or replace function public.fyll_fortelling() returns trigger
language plpgsql set search_path = public as $$
begin
  new.personer := array(
    select distinct x from (
      select unnest(new.personer) as x
      union
      select m[1]::uuid from regexp_matches(new.tekst, '#/person/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})', 'g') as m
    ) alle where x is not null order by x);
  new.endret := now();
  return new;
end $$;
revoke execute on function public.fyll_fortelling() from public, anon, authenticated;
drop trigger if exists fyll_fortelling on public.fortellinger;
create trigger fyll_fortelling before insert or update on public.fortellinger
  for each row execute function public.fyll_fortelling();

-- ---------- Tilgang (Row Level Security) ----------

alter table public.medlemmer     enable row level security;
alter table public.personer      enable row level security;
alter table public.relasjoner    enable row level security;
alter table public.person_bilder enable row level security;
alter table public.invitasjoner  enable row level security;
alter table public.endringer     enable row level security;
alter table public.ikke_samme    enable row level security;
alter table public.person_privat enable row level security;
alter table public.ekstra_slekt  enable row level security;
alter table public.fortellinger  enable row level security;

revoke all on public.medlemmer, public.personer, public.relasjoner, public.person_bilder,
  public.invitasjoner, public.endringer, public.ikke_samme, public.person_privat, public.ekstra_slekt,
  public.fortellinger from anon;

-- Nye Supabase-prosjekter gir ikke lenger tabeller tilgang automatisk, så det gjøres her.
-- Hvem som faktisk ser og endrer hva, styres av reglene (policies) lenger ned.
grant usage on schema public to anon, authenticated;
-- Ta bort alt først: standardrettighetene har også med TRUNCATE (tøm hele tabellen), og den stoppes ikke av radreglene.
revoke all on public.medlemmer, public.person_bilder, public.invitasjoner from authenticated;
grant select, insert, update, delete on public.medlemmer, public.person_bilder, public.invitasjoner
  to authenticated;

-- Brukere kan ikke selv sette bruker_id, opprettet_av eller slettet:
-- det skjer via invitasjoner og funksjonene lenger ned
revoke all on public.personer from authenticated;
grant select, delete on public.personer to authenticated;
grant insert (fornavn, mellomnavn, etternavn, fodenavn, andre_navn, kjonn, fodt, dod, er_dod,
              fodested, dodssted, bosted, yrke, hobbyer, historie, kilder, bilde_sti)
  on public.personer to authenticated;
grant update (fornavn, mellomnavn, etternavn, fodenavn, andre_navn, kjonn, fodt, dod, er_dod,
              fodested, dodssted, bosted, yrke, hobbyer, historie, kilder, bilde_sti)
  on public.personer to authenticated;

-- Hvem som er koblet, og hvordan, kan ikke endres etterpå (fjern og lag en ny)
revoke all on public.relasjoner from authenticated;
grant select, delete on public.relasjoner to authenticated;
grant insert (type, fra_id, til_id, variant, sikkerhet, start_dato, slutt_dato, avsluttet, kilde, merknad)
  on public.relasjoner to authenticated;
grant update (variant, sikkerhet, start_dato, slutt_dato, avsluttet, kilde, merknad)
  on public.relasjoner to authenticated;

-- Loggen skrives bare av databasen selv
revoke all on public.endringer from authenticated;
grant select on public.endringer to authenticated;
revoke all on sequence public.endringer_id_seq from public, anon, authenticated;

-- Hvem som avgjorde og når, settes av databasen
revoke all on public.ikke_samme from authenticated;
grant select, delete on public.ikke_samme to authenticated;
grant insert (person_a, person_b) on public.ikke_samme to authenticated;

revoke all on public.person_privat from authenticated;
grant select, delete on public.person_privat to authenticated;
grant insert (person_id, tekst, kilder) on public.person_privat to authenticated;
grant update (person_id, tekst, kilder) on public.person_privat to authenticated;

-- Hvem som ga tilgangen og når, settes av databasen
revoke all on public.ekstra_slekt from authenticated;
grant select, delete on public.ekstra_slekt to authenticated;
grant insert (bruker_id, person_id) on public.ekstra_slekt to authenticated;

-- Bare admin får skrive (se reglene under)
revoke all on public.fortellinger from authenticated;
grant select, insert, update, delete on public.fortellinger to authenticated;

drop policy if exists "medlemmer ser medlemmer" on public.medlemmer;
create policy "medlemmer ser medlemmer" on public.medlemmer
  for select to authenticated using (public.er_medlem());
drop policy if exists "admin styrer medlemmer" on public.medlemmer;
create policy "admin styrer medlemmer" on public.medlemmer
  for all to authenticated using (public.er_admin()) with check (public.er_admin());

-- Det som ligger i papirkurven, ser bare admin. Andre medlemmer ser sin egen slekt (synlige_ider).
-- Egne personer sjekkes også direkte, så en ny person kan vises med en gang den er lagt inn.
create policy "medlemmer ser personer" on public.personer
  for select to authenticated using (public.er_medlem() and (slettet is null or public.er_admin())
    and ((select public.ser_alt()) or opprettet_av = (select auth.uid()) or id = any ((select public.synlige_ider())::uuid[])));
create policy "legg til personer" on public.personer
  for insert to authenticated with check (public.er_medlem());
create policy "endre personer" on public.personer
  for update to authenticated using (public.kan_redigere(id)) with check (public.kan_redigere(id));
-- Slette for godt: bare admin, og bare det som allerede ligger i papirkurven
create policy "slette personer" on public.personer
  for delete to authenticated using (public.er_admin() and slettet is not null);

drop policy if exists "medlemmer ser koblinger" on public.relasjoner;
create policy "medlemmer ser koblinger" on public.relasjoner
  for select to authenticated using (public.er_medlem() and ((select public.ser_alt())
    or (fra_id = any ((select public.synlige_ider())::uuid[]) and til_id = any ((select public.synlige_ider())::uuid[]))));
drop policy if exists "legg til koblinger" on public.relasjoner;
create policy "legg til koblinger" on public.relasjoner
  for insert to authenticated with check (public.er_medlem() and public.kan_endre_relasjon(type, fra_id, til_id));
drop policy if exists "endre koblinger" on public.relasjoner;
create policy "endre koblinger" on public.relasjoner
  for update to authenticated
  using (public.kan_endre_relasjon(type, fra_id, til_id))
  with check (public.kan_endre_relasjon(type, fra_id, til_id));
drop policy if exists "fjerne koblinger" on public.relasjoner;
create policy "fjerne koblinger" on public.relasjoner
  for delete to authenticated using (public.kan_endre_relasjon(type, fra_id, til_id));

drop policy if exists "medlemmer ser bilder" on public.person_bilder;
create policy "medlemmer ser bilder" on public.person_bilder
  for select to authenticated using (public.er_medlem() and (not privat or public.er_admin())
    and ((select public.ser_alt()) or person_id = any ((select public.synlige_ider())::uuid[]) or ogsa && (select public.synlige_ider())));
-- Legge til: alle som kan redigere personen, og vedlegget står på den som la det inn.
-- Endre og slette: se kan_styre_vedlegg.
drop policy if exists "legg til bilder" on public.person_bilder;
create policy "legg til bilder" on public.person_bilder
  for insert to authenticated with check (public.kan_redigere(person_id) and (not privat or public.er_admin())
    and (opprettet_av = (select auth.uid()) or public.er_admin()));
drop policy if exists "slette bilder" on public.person_bilder;
create policy "slette bilder" on public.person_bilder
  for delete to authenticated using (public.kan_styre_vedlegg(person_id, opprettet_av) and (not privat or public.er_admin()));
drop policy if exists "endre bilder" on public.person_bilder;
create policy "endre bilder" on public.person_bilder
  for update to authenticated using (public.kan_styre_vedlegg(person_id, opprettet_av) and (not privat or public.er_admin()))
  with check (public.kan_styre_vedlegg(person_id, opprettet_av) and (not privat or public.er_admin()));

drop policy if exists "admin styrer invitasjoner" on public.invitasjoner;
create policy "admin styrer invitasjoner" on public.invitasjoner
  for all to authenticated using (public.er_admin()) with check (public.er_admin());

drop policy if exists "admin ser endringer" on public.endringer;
create policy "admin ser endringer" on public.endringer
  for select to authenticated using (public.er_admin());

drop policy if exists "admin styrer ikke samme" on public.ikke_samme;
create policy "admin styrer ikke samme" on public.ikke_samme
  for all to authenticated using (public.er_admin()) with check (public.er_admin());

drop policy if exists "bare admin ser private notater" on public.person_privat;
create policy "bare admin ser private notater" on public.person_privat
  for all to authenticated using (public.er_admin()) with check (public.er_admin());

drop policy if exists "admin styrer ekstra slekter" on public.ekstra_slekt;
create policy "admin styrer ekstra slekter" on public.ekstra_slekt
  for all to authenticated using (public.er_admin()) with check (public.er_admin());

-- En fortelling er løpende tekst, så navn kan ikke skjules inne i den. Den vises derfor bare for dem som kan se alle i den.
drop policy if exists "medlemmer ser fortellinger" on public.fortellinger;
create policy "medlemmer ser fortellinger" on public.fortellinger
  for select to authenticated using (public.er_medlem() and klar
    and ((select public.ser_alt()) or (cardinality(personer) > 0 and personer <@ (select public.synlige_ider()))));
drop policy if exists "admin styrer fortellinger" on public.fortellinger;
create policy "admin styrer fortellinger" on public.fortellinger
  for all to authenticated using (public.er_admin()) with check (public.er_admin());

-- ---------- Papirkurv og sammenslåing ----------

-- Sletting legger personen i papirkurven. Koblingene blir liggende, så alt kommer tilbake ved angre.
create or replace function public.slett_person(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.kan_slette(p_id) then
    raise exception 'Du har ikke lov til å slette denne personen.';
  end if;
  update personer set slettet = now(), slettet_av = auth.uid() where id = p_id;
end $$;

create or replace function public.gjenopprett_person(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update personer set slettet = null, slettet_av = null, slatt_inn_i = null
  where id = p_id and slettet is not null
    and public.er_medlem() and (public.er_admin() or slettet_av = auth.uid());
  if not found then
    raise exception 'Du har ikke lov til å gjenopprette denne personen.';
  end if;
end $$;

-- Når samme person er lagt inn to ganger: koblingene, bildene og brukeren til
-- p_fjern flyttes over til p_behold. Tomme felt fylles ut, historie og kilder
-- legges sammen, og p_fjern havner i papirkurven. Alt eller ingenting.
create or replace function public.slaa_sammen(p_behold uuid, p_fjern uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  b personer;
  f personer;
  r relasjoner;
  ny_fra uuid;
  ny_til uuid;
begin
  if not public.er_admin() then
    raise exception 'Bare admin kan slå sammen personer.';
  end if;
  select * into b from personer where id = p_behold and slettet is null for update;
  select * into f from personer where id = p_fjern and slettet is null for update;
  if b.id is null or f.id is null or p_behold = p_fjern then
    raise exception 'Velg to forskjellige personer.';
  end if;
  if b.bruker_id is not null and f.bruker_id is not null then
    raise exception 'Begge har egen bruker, og kan ikke slås sammen.';
  end if;

  for r in select * from relasjoner where fra_id = p_fjern or til_id = p_fjern order by opprettet loop
    ny_fra := case when r.fra_id = p_fjern then p_behold else r.fra_id end;
    ny_til := case when r.til_id = p_fjern then p_behold else r.til_id end;
    -- En kobling mellom de to, eller en som finnes fra før, faller bort
    if ny_fra = ny_til or exists (
         select 1 from relasjoner x
         where x.id <> r.id
           and ((x.fra_id = ny_fra and x.til_id = ny_til) or (x.fra_id = ny_til and x.til_id = ny_fra))) then
      delete from relasjoner where id = r.id;
    else
      begin
        update relasjoner set fra_id = ny_fra, til_id = ny_til where id = r.id;
      exception when others then
        raise exception 'Kan ikke slå sammen: %', sqlerrm;
      end;
    end if;
  end loop;

  update personer set
    fornavn    = coalesce(b.fornavn, f.fornavn),
    mellomnavn = coalesce(b.mellomnavn, f.mellomnavn),
    etternavn  = coalesce(b.etternavn, f.etternavn),
    fodenavn   = coalesce(b.fodenavn, f.fodenavn),
    andre_navn = coalesce(b.andre_navn, f.andre_navn),
    kjonn      = coalesce(b.kjonn, f.kjonn),
    fodt       = coalesce(b.fodt, f.fodt),
    dod        = coalesce(b.dod, f.dod),
    er_dod     = b.er_dod or f.er_dod,
    fodested   = coalesce(b.fodested, f.fodested),
    dodssted   = coalesce(b.dodssted, f.dodssted),
    bosted     = coalesce(b.bosted, f.bosted),
    yrke       = coalesce(b.yrke, f.yrke),
    hobbyer    = coalesce(b.hobbyer, f.hobbyer),
    bilde_sti  = coalesce(b.bilde_sti, f.bilde_sti),
    historie   = case when f.historie is null or f.historie = b.historie then b.historie
                      when b.historie is null then f.historie
                      else b.historie || E'\n\n' || f.historie end,
    kilder     = case when f.kilder is null or f.kilder = b.kilder then b.kilder
                      when b.kilder is null then f.kilder
                      else b.kilder || E'\n\n' || f.kilder end
  where id = p_behold;

  if b.bruker_id is null and f.bruker_id is not null then
    update personer set bruker_id = null where id = p_fjern;
    update personer set bruker_id = f.bruker_id where id = p_behold;
  end if;
  update person_bilder set person_id = p_behold where person_id = p_fjern;
  -- Private notater legges sammen som historie og kilder
  insert into person_privat (person_id, tekst, kilder)
    select p_behold, tekst, kilder from person_privat where person_id = p_fjern
  on conflict (person_id) do update set
    tekst  = case when excluded.tekst is null or excluded.tekst = person_privat.tekst then person_privat.tekst
                  when person_privat.tekst is null then excluded.tekst
                  else person_privat.tekst || E'\n\n' || excluded.tekst end,
    kilder = case when excluded.kilder is null or excluded.kilder = person_privat.kilder then person_privat.kilder
                  when person_privat.kilder is null then excluded.kilder
                  else person_privat.kilder || E'\n\n' || excluded.kilder end;
  -- Tilgang til slekta til den som slås inn, gjelder nå den som beholdes
  insert into ekstra_slekt (bruker_id, person_id, gitt_av, opprettet)
    select bruker_id, p_behold, gitt_av, opprettet from ekstra_slekt where person_id = p_fjern
  on conflict (bruker_id, person_id) do nothing;
  delete from ekstra_slekt where person_id = p_fjern;
  -- Vedlegg som også gjaldt den som slås inn, gjelder nå den som beholdes (og aldri eieren selv)
  update person_bilder set ogsa = array(select distinct x from unnest(array_replace(ogsa, p_fjern, p_behold)) x where x <> person_id)
  where p_fjern = any(ogsa) or person_id = any(ogsa);
  delete from invitasjoner where person_id = p_fjern and brukt is null;
  update personer set
    slettet = now(), slettet_av = auth.uid(), slatt_inn_i = p_behold,
    -- Profilbildet ble flyttet over: da hører det ikke lenger til den som slås inn
    bilde_sti = case when b.bilde_sti is null then null else bilde_sti end
  where id = p_fjern;
end $$;

revoke execute on function public.slett_person(uuid), public.gjenopprett_person(uuid),
  public.slaa_sammen(uuid, uuid) from public, anon;
grant execute on function public.slett_person(uuid), public.gjenopprett_person(uuid),
  public.slaa_sammen(uuid, uuid) to authenticated;

-- ---------- Invitasjoner ----------

-- Viser bare navnet på karakteren, slik at innloggingssiden kan si hvem du er invitert som
create or replace function public.les_invitasjon(p_kode text)
returns table (navn text, gyldig boolean)
language sql stable security definer set search_path = public as $$
  select coalesce(p.navn, 'Ukjent'),
         (i.brukt is null and i.utloper > now() and p.bruker_id is null and p.slettet is null)
  from invitasjoner i
  join personer p on p.id = i.person_id
  where i.kode = p_kode;
$$;

create or replace function public.bruk_invitasjon(p_kode text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  inv invitasjoner;
  pid uuid;
begin
  if auth.uid() is null then
    raise exception 'Du må være logget inn';
  end if;

  select * into inv from invitasjoner where kode = p_kode for update;
  if not found then
    raise exception 'Ugyldig invitasjon';
  end if;
  if inv.brukt is not null then
    if inv.brukt_av = auth.uid() then
      return inv.person_id;
    end if;
    raise exception 'Invitasjonen er allerede brukt';
  end if;
  if inv.utloper < now() then
    raise exception 'Invitasjonen har utløpt';
  end if;
  if exists (select 1 from personer where bruker_id = auth.uid()) then
    raise exception 'Du har allerede en karakter i treet';
  end if;

  update personer set bruker_id = auth.uid()
  where id = inv.person_id and bruker_id is null and slettet is null
  returning id into pid;
  if pid is null then
    raise exception 'Denne karakteren har allerede en bruker';
  end if;

  insert into medlemmer (bruker_id) values (auth.uid()) on conflict (bruker_id) do nothing;
  update invitasjoner set brukt = now(), brukt_av = auth.uid() where kode = p_kode;
  return pid;
end $$;

-- Admin kobler en e-post til en karakter. Har e-posten logget inn før, kobles den med en gang.
-- Ellers venter koblingen (i ett år) til første gang den e-posten logger inn.
create or replace function public.koble_epost(p_person uuid, p_epost text) returns text
language plpgsql security definer set search_path = public as $$
declare
  e text := lower(trim(p_epost));
  p personer;
  uid uuid;
  annen uuid;
begin
  if not er_admin() then
    raise exception 'Bare admin kan koble e-post.';
  end if;
  if e is null or e !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'Skriv en gyldig e-postadresse.';
  end if;
  select * into p from personer where id = p_person and slettet is null for update;
  if not found then
    raise exception 'Fant ikke personen.';
  end if;

  select id into uid from auth.users where lower(email) = e;
  if uid is not null and p.bruker_id = uid then
    return 'koblet';
  end if;
  if p.bruker_id is not null then
    raise exception '% er allerede koblet til en annen e-post.', navn_paa(p_person);
  end if;

  if uid is not null then
    select id into annen from personer where bruker_id = uid;
    if annen is not null then
      raise exception 'E-posten % er allerede koblet til %.', e, navn_paa(annen);
    end if;
    update personer set bruker_id = uid where id = p_person;
    insert into medlemmer (bruker_id) values (uid) on conflict (bruker_id) do nothing;
    update invitasjoner set brukt = now(), brukt_av = uid where person_id = p_person and brukt is null;
    return 'koblet';
  end if;

  select person_id into annen from invitasjoner
  where lower(epost) = e and brukt is null and utloper > now() and person_id <> p_person
  limit 1;
  if annen is not null then
    raise exception 'E-posten % venter allerede på å bli koblet til %.', e, navn_paa(annen);
  end if;
  delete from invitasjoner where person_id = p_person and epost is not null and brukt is null;
  insert into invitasjoner (person_id, epost, utloper) values (p_person, e, now() + interval '1 year');
  return 'venter';
end $$;

-- Kalles etter innlogging: venter det en kobling til e-posten du logget inn med, brukes den
create or replace function public.bruk_epost_invitasjon() returns uuid
language plpgsql security definer set search_path = public as $$
declare
  e text;
  k text;
begin
  if auth.uid() is null then
    return null;
  end if;
  select lower(email) into e from auth.users where id = auth.uid();
  select kode into k from invitasjoner
  where e is not null and lower(epost) = e and brukt is null and utloper > now()
  order by opprettet desc limit 1;
  if k is null then
    return null;
  end if;
  return bruk_invitasjon(k);
end $$;

-- Innloggingssiden spør om en ny e-post er ventet, så den får lov til å lage brukeren
create or replace function public.epost_er_invitert(p_epost text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from invitasjoner
                 where lower(epost) = lower(trim(p_epost)) and brukt is null and utloper > now());
$$;

revoke execute on function public.les_invitasjon(text) from public;
revoke execute on function public.bruk_invitasjon(text) from public, anon;
revoke execute on function public.koble_epost(uuid, text), public.bruk_epost_invitasjon() from public, anon;
revoke execute on function public.epost_er_invitert(text) from public;
grant execute on function public.les_invitasjon(text), public.epost_er_invitert(text) to anon, authenticated;
grant execute on function public.bruk_invitasjon(text), public.koble_epost(uuid, text),
  public.bruk_epost_invitasjon() to authenticated;

-- ---------- Bare inviterte får lage bruker ----------
-- Supabase spør denne funksjonen rett før en ny bruker lages, når den er slått på under
-- Authentication → Hooks → Before User Created (se README). Den sier ja til en e-post som er invitert:
--   * admin har koblet e-posten til noen i treet (Koble e-post), eller
--   * personen kommer fra en gyldig invitasjonslenke (siden sender koden fra lenken med), eller
--   * e-posten står på tilgangslista til huset, når huset er satt opp i samme prosjekt (hus/supabase/hus.sql).
-- Alle andre får nei. Da lages det ingen bruker og sendes ingen e-post, og siden viser teksten under
-- (den samme som IKKE_TILGANG i js/api-supabase.js). De som har bruker fra før, spørres det aldri om.
-- Går noe galt i funksjonen, lages det heller ingen bruker. Den må aldri svare NULL: det leses som ja.
create or replace function public.bare_inviterte(event jsonb) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  e text := lower(trim(coalesce(event -> 'user' ->> 'email', '')));
  k text := event -> 'user' -> 'user_metadata' ->> 'invitasjon';
  i_huset boolean;
begin
  if e <> '' then
    -- Gyldig invitasjon som i les_invitasjon: ikke brukt, ikke utløpt, og karakteren er ledig
    if exists (select 1 from public.invitasjoner i join public.personer p on p.id = i.person_id
               where (lower(i.epost) = e or i.kode = k)
                 and i.brukt is null and i.utloper > now() and p.bruker_id is null and p.slettet is null) then
      return '{}'::jsonb;
    end if;
    -- Huset har sin egen liste. Funksjonen finnes bare når hus.sql er kjørt, derfor slås den opp her og nå.
    if to_regprocedure('public.hus_er_invitert(text)') is not null then
      execute 'select public.hus_er_invitert($1)' into i_huset using e;
      if i_huset then
        return '{}'::jsonb;
      end if;
    end if;
  end if;
  return jsonb_build_object('error', jsonb_build_object(
    'http_code', 403, 'message', 'Den e-posten har ikke tilgang ennå. Hør med Tobias.'));
end $$;

-- Bare innloggingstjenesten (supabase_auth_admin) får kalle den. Ingen andre trenger svaret.
revoke execute on function public.bare_inviterte(jsonb) from public, anon, authenticated, service_role;
grant execute on function public.bare_inviterte(jsonb) to supabase_auth_admin;

-- ---------- Hvem får kalle funksjonene ----------
-- Postgres lar alle, også de som ikke er logget inn, kalle nye funksjoner. Her får hver funksjon bare dem som trenger den.
-- Hjelpefunksjonene brukes av radreglene og trengs derfor av innloggede. Utløserfunksjonene kalles av databasen selv.
-- er_min og har_foreldre_utenfor kalles bare av de andre funksjonene her (som kjører som eieren av databasen), og
-- er derfor stengt for alle: har_foreldre_utenfor ville ellers svart på om en person utenfor slekta har foreldre.
-- (les_invitasjon og epost_er_invitert er de eneste som er åpne for uinnloggede, se «Invitasjoner» over.)
revoke execute on function
  public.er_medlem(), public.er_admin(), public.min_person(), public.ser_alt(), public.synlige_ider(),
  public.fil_er_privat(text), public.kan_redigere(uuid), public.er_min(uuid), public.kan_slette(uuid),
  public.har_foreldre_utenfor(uuid), public.foreldre_utenfor(),
  public.kan_endre_relasjon(text, uuid, uuid), public.kan_styre_vedlegg(uuid, uuid),
  public.kan_redigere_sti(text), public.kan_styre_fil(text, text),
  public.er_datokode(text), public.gammel_dato_til_kode(text),
  public.sjekk_relasjon(), public.stemple(), public.logg_endring(), public.sjekk_filsti()
  from public, anon, authenticated;
grant execute on function
  public.er_medlem(), public.er_admin(), public.min_person(), public.ser_alt(), public.synlige_ider(),
  public.fil_er_privat(text), public.kan_redigere(uuid), public.kan_slette(uuid), public.foreldre_utenfor(),
  public.kan_endre_relasjon(text, uuid, uuid), public.kan_styre_vedlegg(uuid, uuid),
  public.kan_redigere_sti(text), public.kan_styre_fil(text, text), public.er_datokode(text)
  to authenticated, service_role;

-- ---------- Bildelagring ----------

insert into storage.buckets (id, name, public)
values ('bilder', 'bilder', false)
on conflict (id) do nothing;
-- Nettsiden laster bare opp JPEG og PDF. Grensene stopper alt annet, og filer som er urimelig store.
update storage.buckets set file_size_limit = 20971520, allowed_mime_types = array['image/jpeg', 'application/pdf']
where id = 'bilder';

-- En fil kan ses av den som ser vedlegget (person_bilder) eller personen som har den som
-- profilbilde. Oppslagene går gjennom radreglene til brukeren selv, så filene følger nøyaktig
-- samme regler som radene, og slekta regnes ut én gang per spørring i stedet for per fil.
-- Filer uten rad (rett etter opplasting, eller når raden er borte) ser bare den som lastet dem opp,
-- den som råder over siden, og admin (kan_styre_fil). Det samme gjelder sletting, som ikke kan angres:
-- et medlem kan legge til bilder hos alle i slekta si, men ikke slette filer andre har lagt inn der.
drop policy if exists "slekt: medlemmer ser bilder" on storage.objects;
create policy "slekt: medlemmer ser bilder" on storage.objects
  for select to authenticated using (bucket_id = 'bilder' and (
    exists (select 1 from public.person_bilder b where b.sti = objects.name)
    or exists (select 1 from public.personer p where p.bilde_sti = objects.name)
    or public.kan_styre_fil(objects.name, objects.owner_id)));

drop policy if exists "slekt: last opp bilder" on storage.objects;
create policy "slekt: last opp bilder" on storage.objects
  for insert to authenticated with check (bucket_id = 'bilder' and public.kan_redigere_sti(name));

drop policy if exists "slekt: slett bilder" on storage.objects;
create policy "slekt: slett bilder" on storage.objects
  for delete to authenticated using (bucket_id = 'bilder' and public.kan_styre_fil(name, owner_id));

-- =====================================================================
--  Gjør deg selv til admin (kjøres én gang, etter at du har laget
--  brukeren din under Authentication → Users). Bytt ut e-post og navn.
-- =====================================================================
--
-- do $$
-- declare uid uuid;
-- begin
--   select id into uid from auth.users where email = 'din@epost.no';
--   if uid is null then raise exception 'Fant ingen bruker med den e-posten'; end if;
--   insert into public.medlemmer (bruker_id, rolle) values (uid, 'admin')
--     on conflict (bruker_id) do update set rolle = 'admin';
--   insert into public.personer (fornavn, mellomnavn, etternavn, kjonn, bruker_id, opprettet_av)
--     values ('Tobias', 'Mellum', 'Jondahl', 'm', uid, uid)
--     on conflict (bruker_id) do nothing;
-- end $$;
