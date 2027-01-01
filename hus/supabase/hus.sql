-- =====================================================================
--  Huset: databaseoppsett for Supabase
--  Lim inn hele filen i Supabase → SQL Editor → Run.
--
--  Bor i samme prosjekt som slektstreet, men deler bare innloggingen
--  (auth.users) med det. Alt her heter hus_…, og ingenting i skriptet
--  leser eller endrer noe som hører til slektstreet.
--
--  Kan kjøres flere ganger uten å ødelegge data.
--
--  Tilgang:
--    * Bare de som står i hus_medlemmer ser noe. Å være medlem eller
--      administrator i slektstreet gir ingenting her.
--    * eier  – alt, og styrer hvem som har tilgang
--      medlem – leser og skriver
--      leser  – bare leser
--    * Alle skriver gjennom hus_skriv(), som krever at du kjenner den
--      nyeste utgaven av raden. Slik kan ingen overskrive noe de ikke
--      har sett.
--    * Hver endring havner i hus_endringer, og kan angres.
--
--  Første eier legges til helt til slutt (se nederst).
-- =====================================================================

-- ---------- Tabeller ----------

create table if not exists public.hus_medlemmer (
  bruker_id uuid primary key references auth.users (id) on delete cascade,
  epost     text not null,
  rolle     text not null default 'medlem',
  lagt_til  timestamptz not null default now()
);
alter table public.hus_medlemmer drop constraint if exists hus_medlemmer_rolle_check;
alter table public.hus_medlemmer add constraint hus_medlemmer_rolle_check check (rolle in ('eier', 'medlem', 'leser'));

-- E-poster som får tilgang ved første innlogging
create table if not exists public.hus_invitasjoner (
  epost    text primary key,
  rolle    text not null default 'medlem',
  lagt_til timestamptz not null default now()
);
alter table public.hus_invitasjoner drop constraint if exists hus_invitasjoner_rolle_check;
alter table public.hus_invitasjoner add constraint hus_invitasjoner_rolle_check check (rolle in ('eier', 'medlem', 'leser'));
alter table public.hus_invitasjoner drop constraint if exists hus_invitasjoner_epost_check;
alter table public.hus_invitasjoner add constraint hus_invitasjoner_epost_check check (epost = lower(epost) and epost like '%_@_%');

-- Felles teller: nummeret på en endring er også versjonen av raden. Et nummer brukes aldri om igjen.
create sequence if not exists public.hus_teller;

-- Alt om huset. Samlingene og feltene er beskrevet i hus/DATAMODELL.md.
create table if not exists public.hus_rader (
  samling   text   not null,
  id        text   not null,
  data      jsonb  not null,
  versjon   bigint not null,
  endret    timestamptz not null default now(),
  endret_av uuid,
  primary key (samling, id)
);
alter table public.hus_rader drop constraint if exists hus_rader_samling_check;
alter table public.hus_rader add constraint hus_rader_samling_check check (samling in (
  'meta', 'skap', 'kurser', 'rom', 'punkter', 'apninger', 'uteplasser', 'saker', 'vedlikehold', 'plan', 'nett', 'nettmal', 'dokumenter'));
alter table public.hus_rader drop constraint if exists hus_rader_id_check;
alter table public.hus_rader add constraint hus_rader_id_check check (length(id) between 1 and 200 and id not like '%/%');
alter table public.hus_rader drop constraint if exists hus_rader_data_check;
alter table public.hus_rader add constraint hus_rader_data_check check (jsonb_typeof(data) = 'object' and octet_length(data::text) <= 500000);
create index if not exists hus_rader_versjon_idx on public.hus_rader (versjon);

-- Endringslogg. Det som gjøres i ett trykk, deler «gruppe» og angres samlet.
create table if not exists public.hus_endringer (
  id        bigint primary key,
  tid       timestamptz not null default now(),
  bruker_id uuid,
  gruppe    uuid not null,
  angrer    uuid,
  samling   text not null,
  rad_id    text not null,
  handling  text not null check (handling in ('ny', 'endret', 'slettet')),
  gammel    jsonb,
  ny        jsonb
);
create index if not exists hus_endringer_rad_idx on public.hus_endringer (samling, rad_id, id desc);
create index if not exists hus_endringer_gruppe_idx on public.hus_endringer (gruppe);

-- ---------- Hvem er du? ----------

/* Rollen til den som er logget inn, eller null. Alt annet bygger på denne. */
create or replace function public.hus_rolle() returns text
language sql stable security definer set search_path = '' as $$
  select m.rolle from public.hus_medlemmer m where m.bruker_id = (select auth.uid());
$$;

/* Kalles rett etter innlogging. Venter det en tilgang på e-posten din, tas den i bruk. */
create or replace function public.hus_start() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  v_epost text;
  inv public.hus_invitasjoner;
begin
  if uid is null then return jsonb_build_object('rolle', null); end if;
  if not exists (select 1 from public.hus_medlemmer m where m.bruker_id = uid) then
    -- E-posten hentes fra brukeren selv, og må være bekreftet
    select lower(u.email) into v_epost from auth.users u where u.id = uid and u.email_confirmed_at is not null;
    delete from public.hus_invitasjoner i where i.epost = v_epost returning * into inv;
    if inv.epost is not null then
      insert into public.hus_medlemmer (bruker_id, epost, rolle) values (uid, inv.epost, inv.rolle)
        on conflict (bruker_id) do nothing;
    end if;
  end if;
  return jsonb_build_object('rolle', public.hus_rolle());
end $$;

/* Venter det en tilgang på denne e-posten? Bare sperren i innloggingen spør (public.bare_inviterte i
   slektstre/supabase/oppsett.sql), så den som står på lista her, får lage bruker. Ingen andre får kalle den. */
create or replace function public.hus_er_invitert(p_epost text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.hus_invitasjoner i where i.epost = lower(trim(p_epost)));
$$;

-- ---------- Versjon og endringslogg ----------

create or replace function public.hus_stemple() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Én skriver om gangen. Da kommer numrene i samme rekkefølge som endringene blir synlige,
  -- og den som spør etter «alt etter nummer X», går ikke glipp av noe.
  perform pg_advisory_xact_lock(hashtext('hus_rader'));
  if tg_op = 'DELETE' then return old; end if;
  new.versjon := nextval('public.hus_teller');
  new.endret := now();
  new.endret_av := auth.uid();
  return new;
end $$;

create or replace function public.hus_loggfor() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_gruppe uuid := coalesce(nullif(current_setting('hus.gruppe', true), '')::uuid, gen_random_uuid());
  v_angrer uuid := nullif(current_setting('hus.angrer', true), '')::uuid;
begin
  if tg_op = 'DELETE' then
    insert into public.hus_endringer (id, bruker_id, gruppe, angrer, samling, rad_id, handling, gammel, ny)
      values (nextval('public.hus_teller'), auth.uid(), v_gruppe, v_angrer, old.samling, old.id, 'slettet', old.data, null);
  elsif tg_op = 'INSERT' then
    insert into public.hus_endringer (id, bruker_id, gruppe, angrer, samling, rad_id, handling, gammel, ny)
      values (new.versjon, auth.uid(), v_gruppe, v_angrer, new.samling, new.id, 'ny', null, new.data);
  else
    insert into public.hus_endringer (id, bruker_id, gruppe, angrer, samling, rad_id, handling, gammel, ny)
      values (new.versjon, auth.uid(), v_gruppe, v_angrer, new.samling, new.id, 'endret', old.data, new.data);
  end if;
  return null;
end $$;

drop trigger if exists hus_stemple on public.hus_rader;
create trigger hus_stemple before insert or update or delete on public.hus_rader
  for each row execute function public.hus_stemple();
drop trigger if exists hus_loggfor on public.hus_rader;
create trigger hus_loggfor after insert or update or delete on public.hus_rader
  for each row execute function public.hus_loggfor();

-- ---------- Tilgangsregler ----------

alter table public.hus_medlemmer    enable row level security;
alter table public.hus_invitasjoner enable row level security;
alter table public.hus_rader        enable row level security;
alter table public.hus_endringer    enable row level security;

-- Supabase gir nye tabeller åpne rettigheter som standard. Ta bort alt, og gi bare lesing tilbake.
revoke all on public.hus_medlemmer, public.hus_invitasjoner, public.hus_rader, public.hus_endringer
  from public, anon, authenticated;
revoke all on sequence public.hus_teller from public, anon, authenticated;
grant select on public.hus_medlemmer, public.hus_invitasjoner, public.hus_rader, public.hus_endringer to authenticated;

drop policy if exists "hus: medlemmer ser medlemmer" on public.hus_medlemmer;
create policy "hus: medlemmer ser medlemmer" on public.hus_medlemmer
  for select to authenticated using ((select public.hus_rolle()) is not null);

drop policy if exists "hus: eier ser invitasjoner" on public.hus_invitasjoner;
create policy "hus: eier ser invitasjoner" on public.hus_invitasjoner
  for select to authenticated using ((select public.hus_rolle()) = 'eier');

drop policy if exists "hus: medlemmer ser huset" on public.hus_rader;
create policy "hus: medlemmer ser huset" on public.hus_rader
  for select to authenticated using ((select public.hus_rolle()) is not null);

drop policy if exists "hus: medlemmer ser endringer" on public.hus_endringer;
create policy "hus: medlemmer ser endringer" on public.hus_endringer
  for select to authenticated using ((select public.hus_rolle()) is not null);

-- ---------- Lesing ----------

/* Alt om huset, eller bare det som er endret etter nummer p_siden.
   Kjører med dine egne rettigheter, så det er reglene over som avgjør hva du får. */
create or replace function public.hus_hent(p_siden bigint default 0) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'siste', coalesce((select max(e.id) from public.hus_endringer e), 0),
    'rader', coalesce((
      select jsonb_agg(jsonb_build_object('samling', r.samling, 'id', r.id, 'data', r.data, 'versjon', r.versjon, 'av', r.endret_av))
      from public.hus_rader r where r.versjon > coalesce(p_siden, 0)), '[]'::jsonb),
    'slettet', case when coalesce(p_siden, 0) = 0 then '[]'::jsonb else coalesce((
      select jsonb_agg(jsonb_build_object('samling', e.samling, 'id', e.rad_id, 'versjon', e.id))
      from public.hus_endringer e
      where e.id > p_siden and e.handling = 'slettet'
        and not exists (select 1 from public.hus_rader r where r.samling = e.samling and r.id = e.rad_id)), '[]'::jsonb) end);
$$;

/* Endringsloggen, én linje per gruppe, nyeste først. p_for: hent dem som er eldre enn dette nummeret. */
create or replace function public.hus_logg(p_antall int default 30, p_for bigint default null) returns jsonb
language sql stable security invoker set search_path = '' as $$
  with g as (
    select e.gruppe, max(e.id) as sist, max(e.tid) as tid, count(*) as antall,
           (array_agg(e.bruker_id))[1] as bruker_id, (array_agg(e.angrer))[1] as angrer
    from public.hus_endringer e
    group by e.gruppe
    having p_for is null or max(e.id) < p_for
    order by max(e.id) desc
    limit least(greatest(coalesce(p_antall, 30), 1), 100)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'gruppe', g.gruppe, 'nr', g.sist, 'tid', g.tid, 'antall', g.antall, 'bruker', g.bruker_id,
    'angrer', g.angrer,
    'angret', exists (select 1 from public.hus_endringer a where a.angrer = g.gruppe),
    'rader', (select jsonb_agg(jsonb_build_object('samling', x.samling, 'id', x.rad_id, 'handling', x.handling, 'gammel', x.gammel, 'ny', x.ny) order by x.id)
              from (select * from public.hus_endringer e where e.gruppe = g.gruppe order by e.id limit 12) x)
  ) order by g.sist desc), '[]'::jsonb)
  from g;
$$;
create index if not exists hus_endringer_angrer_idx on public.hus_endringer (angrer) where angrer is not null;

-- ---------- Skriving ----------

/* Lagrer én eller flere rader samlet: alt eller ingenting.
   p_ops: [{ samling, id, data (null = slett), versjon (den du bygger på, 0 = raden finnes ikke) }]
   Er noe endret av andre i mellomtiden, lagres ingenting, og du får de nyeste radene tilbake:
     { ok: false, konflikter: [{ samling, id, data, versjon, av }] }
   Ellers: { ok: true, rader: [{ samling, id, versjon }] } */
create or replace function public.hus_skriv(p_ops jsonb, p_gruppe uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  op jsonb;
  v_samling text;
  v_id text;
  v_data jsonb;
  v_ny bigint;
  r public.hus_rader;
  konflikter jsonb := '[]'::jsonb;
  rader jsonb := '[]'::jsonb;
begin
  if coalesce(public.hus_rolle(), '') not in ('eier', 'medlem') then
    raise exception 'Ingen tilgang' using errcode = '42501';
  end if;
  if p_ops is null or jsonb_typeof(p_ops) <> 'array' then
    raise exception 'Ugyldig lagring' using errcode = '22023';
  end if;
  if jsonb_array_length(p_ops) > 5000 then
    raise exception 'For mange rader på en gang' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtext('hus_rader'));
  perform set_config('hus.gruppe', coalesce(p_gruppe, gen_random_uuid())::text, true);
  perform set_config('hus.angrer', '', true);

  for op in select value from jsonb_array_elements(p_ops) loop
    v_samling := op ->> 'samling'; v_id := op ->> 'id'; v_data := op -> 'data';
    if v_samling is null or v_id is null or jsonb_typeof(op -> 'versjon') is distinct from 'number'
       or v_data is null or jsonb_typeof(v_data) not in ('object', 'null') then
      raise exception 'Ugyldig rad' using errcode = '22023';
    end if;
    select * into r from public.hus_rader h where h.samling = v_samling and h.id = v_id;
    if coalesce(r.versjon, 0) <> (op ->> 'versjon')::bigint then
      konflikter := konflikter || jsonb_build_object('samling', v_samling, 'id', v_id, 'data', r.data, 'av', r.endret_av,
        'versjon', coalesce(r.versjon, (select max(e.id) from public.hus_endringer e where e.samling = v_samling and e.rad_id = v_id), 0));
    end if;
  end loop;
  if jsonb_array_length(konflikter) > 0 then
    return jsonb_build_object('ok', false, 'konflikter', konflikter);
  end if;

  for op in select value from jsonb_array_elements(p_ops) loop
    v_samling := op ->> 'samling'; v_id := op ->> 'id'; v_data := op -> 'data'; v_ny := null;
    select * into r from public.hus_rader h where h.samling = v_samling and h.id = v_id;
    if jsonb_typeof(v_data) = 'null' then
      delete from public.hus_rader h where h.samling = v_samling and h.id = v_id;
      select max(e.id) into v_ny from public.hus_endringer e where e.samling = v_samling and e.rad_id = v_id;
    elsif r.id is null then
      insert into public.hus_rader (samling, id, data, versjon) values (v_samling, v_id, v_data, 0) returning versjon into v_ny;
    elsif r.data = v_data then
      v_ny := r.versjon;
    else
      update public.hus_rader h set data = v_data where h.samling = v_samling and h.id = v_id returning versjon into v_ny;
    end if;
    rader := rader || jsonb_build_object('samling', v_samling, 'id', v_id, 'versjon', coalesce(v_ny, 0));
  end loop;
  return jsonb_build_object('ok', true, 'rader', rader);
end $$;

/* Setter alt i en gruppe tilbake til slik det var før. Selve angringen logges også, og kan angres.
   Er noe endret etterpå, gjøres ingenting, og du får vite hvilke rader det gjelder. */
create or replace function public.hus_angre(p_gruppe uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  x record;
  stoppet jsonb;
  ny_gruppe uuid := gen_random_uuid();
begin
  if coalesce(public.hus_rolle(), '') not in ('eier', 'medlem') then
    raise exception 'Ingen tilgang' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('hus_rader'));
  if not exists (select 1 from public.hus_endringer e where e.gruppe = p_gruppe) then
    raise exception 'Fant ikke endringen' using errcode = '22023';
  end if;

  select jsonb_agg(jsonb_build_object('samling', s.samling, 'id', s.rad_id, 'data', s.data)) into stoppet
  from (
    select distinct e.samling, e.rad_id, coalesce(e.ny, e.gammel) as data
    from public.hus_endringer e
    where e.gruppe = p_gruppe
      and e.id = (select max(e2.id) from public.hus_endringer e2 where e2.gruppe = p_gruppe and e2.samling = e.samling and e2.rad_id = e.rad_id)
      and exists (select 1 from public.hus_endringer n where n.samling = e.samling and n.rad_id = e.rad_id and n.id > e.id)
  ) s;
  if stoppet is not null then
    return jsonb_build_object('ok', false, 'stoppet', stoppet);
  end if;

  perform set_config('hus.gruppe', ny_gruppe::text, true);
  perform set_config('hus.angrer', p_gruppe::text, true);
  for x in
    select distinct on (e.samling, e.rad_id) e.samling, e.rad_id, e.gammel
    from public.hus_endringer e where e.gruppe = p_gruppe order by e.samling, e.rad_id, e.id
  loop
    if x.gammel is null then
      delete from public.hus_rader h where h.samling = x.samling and h.id = x.rad_id;
    else
      update public.hus_rader h set data = x.gammel where h.samling = x.samling and h.id = x.rad_id;
      if not found then
        insert into public.hus_rader (samling, id, data, versjon) values (x.samling, x.rad_id, x.gammel, 0);
      end if;
    end if;
  end loop;
  perform set_config('hus.angrer', '', true);
  return jsonb_build_object('ok', true, 'gruppe', ny_gruppe);
end $$;

-- ---------- Hvem som har tilgang (bare eier) ----------

/* Gir en e-post tilgang, eller bytter rolle. Svarer 'koblet' (med en gang) eller 'venter' (til første innlogging). */
create or replace function public.hus_sett_tilgang(p_epost text, p_rolle text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_epost text := lower(trim(coalesce(p_epost, '')));
  v_bruker uuid;
begin
  if public.hus_rolle() is distinct from 'eier' then raise exception 'Ingen tilgang' using errcode = '42501'; end if;
  if v_epost !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then raise exception 'Ugyldig e-post' using errcode = '22023'; end if;
  if p_rolle is null or p_rolle not in ('eier', 'medlem', 'leser') then raise exception 'Ugyldig rolle' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('hus_medlemmer'));

  select m.bruker_id into v_bruker from public.hus_medlemmer m where lower(m.epost) = v_epost;
  if v_bruker is not null then
    if p_rolle <> 'eier' and not exists (select 1 from public.hus_medlemmer m where m.rolle = 'eier' and m.bruker_id <> v_bruker) then
      raise exception 'Huset må ha minst én eier' using errcode = '22023';
    end if;
    update public.hus_medlemmer m set rolle = p_rolle where m.bruker_id = v_bruker;
    return 'koblet';
  end if;

  select u.id into v_bruker from auth.users u where lower(u.email) = v_epost and u.email_confirmed_at is not null limit 1;
  if v_bruker is not null then
    insert into public.hus_medlemmer (bruker_id, epost, rolle) values (v_bruker, v_epost, p_rolle)
      on conflict (bruker_id) do update set epost = excluded.epost, rolle = excluded.rolle;
    delete from public.hus_invitasjoner i where i.epost = v_epost;
    return 'koblet';
  end if;
  insert into public.hus_invitasjoner (epost, rolle) values (v_epost, p_rolle)
    on conflict (epost) do update set rolle = excluded.rolle;
  return 'venter';
end $$;

create or replace function public.hus_fjern_tilgang(p_epost text) returns void
language plpgsql security definer set search_path = '' as $$
declare v_epost text := lower(trim(coalesce(p_epost, '')));
begin
  if public.hus_rolle() is distinct from 'eier' then raise exception 'Ingen tilgang' using errcode = '42501'; end if;
  perform pg_advisory_xact_lock(hashtext('hus_medlemmer'));
  if not exists (select 1 from public.hus_medlemmer m where m.rolle = 'eier' and lower(m.epost) <> v_epost) then
    raise exception 'Huset må ha minst én eier' using errcode = '22023';
  end if;
  delete from public.hus_invitasjoner i where i.epost = v_epost;
  delete from public.hus_medlemmer m where lower(m.epost) = v_epost;
end $$;

-- ---------- Hvem får kalle funksjonene ----------

revoke execute on function
  public.hus_rolle(), public.hus_start(), public.hus_er_invitert(text), public.hus_stemple(), public.hus_loggfor(),
  public.hus_hent(bigint), public.hus_logg(int, bigint), public.hus_skriv(jsonb, uuid), public.hus_angre(uuid),
  public.hus_sett_tilgang(text, text), public.hus_fjern_tilgang(text)
  from public, anon, authenticated;
grant execute on function
  public.hus_rolle(), public.hus_start(),
  public.hus_hent(bigint), public.hus_logg(int, bigint), public.hus_skriv(jsonb, uuid), public.hus_angre(uuid),
  public.hus_sett_tilgang(text, text), public.hus_fjern_tilgang(text)
  to authenticated;

-- ---------- Filer: egen, privat bøtte ----------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('hus', 'hus', false, 33554432, array[
  'image/png', 'image/jpeg', 'image/gif', 'image/webp', 'application/pdf',
  'video/mp4', 'video/webm', 'text/csv', 'text/markdown', 'text/plain', 'application/json'])
on conflict (id) do update set public = false,
  file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "hus: medlemmer ser filer" on storage.objects;
create policy "hus: medlemmer ser filer" on storage.objects
  for select to authenticated using (bucket_id = 'hus' and (select public.hus_rolle()) is not null);

drop policy if exists "hus: last opp filer" on storage.objects;
create policy "hus: last opp filer" on storage.objects
  for insert to authenticated with check (bucket_id = 'hus' and (select public.hus_rolle()) in ('eier', 'medlem'));

drop policy if exists "hus: slett filer" on storage.objects;
create policy "hus: slett filer" on storage.objects
  for delete to authenticated using (bucket_id = 'hus' and (select public.hus_rolle()) in ('eier', 'medlem'));

notify pgrst, 'reload schema';

-- =====================================================================
--  Første eier (kjøres én gang). Bytt ut e-posten. Har den allerede en
--  bruker i slektstreet, får den tilgang neste gang husappen åpnes.
-- =====================================================================
--
-- insert into public.hus_invitasjoner (epost, rolle) values (lower('din@epost.no'), 'eier')
--   on conflict (epost) do update set rolle = 'eier';
