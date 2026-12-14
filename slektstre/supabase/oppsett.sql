-- =====================================================================
--  Slektstre: databaseoppsett for Supabase
--  Lim inn hele filen i Supabase → SQL Editor → Run.
--  Filen kan kjøres flere ganger uten å ødelegge data.
-- =====================================================================

-- ---------- Tabeller ----------

-- Hvem som har tilgang til treet, og hvem som er admin
create table if not exists public.medlemmer (
  bruker_id  uuid primary key references auth.users on delete cascade,
  rolle      text not null default 'medlem' check (rolle in ('admin', 'medlem')),
  opprettet  timestamptz not null default now()
);

-- Personene ("karakterene") i treet
create table if not exists public.personer (
  id            uuid primary key default gen_random_uuid(),
  navn          text not null check (char_length(navn) between 1 and 200),
  kjonn         text check (kjonn in ('m', 'k')),
  fodt          text,
  dod           text,
  fodested      text,
  bosted        text,
  yrke          text,
  hobbyer       text,
  historie      text,
  bilde_sti     text,
  far_id        uuid references public.personer on delete set null,
  mor_id        uuid references public.personer on delete set null,
  partner_id    uuid references public.personer on delete set null,
  bruker_id     uuid unique references auth.users on delete set null,
  opprettet_av  uuid default auth.uid() references auth.users on delete set null,
  opprettet     timestamptz not null default now(),
  endret        timestamptz not null default now()
);

-- Bildegalleri per person
create table if not exists public.person_bilder (
  id            uuid primary key default gen_random_uuid(),
  person_id     uuid not null references public.personer on delete cascade,
  sti           text not null,
  tekst         text,
  opprettet_av  uuid default auth.uid() references auth.users on delete set null,
  opprettet     timestamptz not null default now()
);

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

create index if not exists personer_far_idx on public.personer (far_id);
create index if not exists personer_mor_idx on public.personer (mor_id);
create index if not exists person_bilder_person_idx on public.person_bilder (person_id);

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
  select id from personer where bruker_id = auth.uid();
$$;

-- Admin kan endre alt. Andre kan endre sin egen karakter,
-- og personer de selv har lagt til (f.eks. egne barn) så lenge disse ikke har egen bruker.
create or replace function public.kan_redigere(p uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.er_admin() or exists (
    select 1 from personer
    where id = p
      and (bruker_id = auth.uid() or (bruker_id is null and opprettet_av = auth.uid()))
  );
$$;

-- Bilder lagres som "<person-id>/<fil>.jpg"
create or replace function public.kan_redigere_sti(sti text) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  return public.kan_redigere(split_part(sti, '/', 1)::uuid);
exception when others then
  return false;
end $$;

-- Vern: bare admin kan endre foreldrene til en eksisterende person
create or replace function public.vern_personer() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.endret := now();
  if auth.uid() is not null and not public.er_admin() then
    if new.far_id is distinct from old.far_id or new.mor_id is distinct from old.mor_id then
      raise exception 'Bare admin kan endre hvem som er foreldre';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists vern_personer on public.personer;
create trigger vern_personer before update on public.personer
  for each row execute function public.vern_personer();

-- ---------- Tilgang (Row Level Security) ----------

alter table public.medlemmer     enable row level security;
alter table public.personer      enable row level security;
alter table public.person_bilder enable row level security;
alter table public.invitasjoner  enable row level security;

revoke all on public.medlemmer, public.personer, public.person_bilder, public.invitasjoner from anon;

-- Brukere kan ikke selv sette bruker_id / opprettet_av; det skjer via invitasjoner
revoke insert, update on public.personer from authenticated;
grant select, delete on public.personer to authenticated;
grant insert (navn, kjonn, fodt, dod, fodested, bosted, yrke, hobbyer, historie, bilde_sti, far_id, mor_id, partner_id)
  on public.personer to authenticated;
grant update (navn, kjonn, fodt, dod, fodested, bosted, yrke, hobbyer, historie, bilde_sti, far_id, mor_id, partner_id)
  on public.personer to authenticated;

drop policy if exists "medlemmer ser medlemmer" on public.medlemmer;
create policy "medlemmer ser medlemmer" on public.medlemmer
  for select to authenticated using (public.er_medlem());
drop policy if exists "admin styrer medlemmer" on public.medlemmer;
create policy "admin styrer medlemmer" on public.medlemmer
  for all to authenticated using (public.er_admin()) with check (public.er_admin());

drop policy if exists "medlemmer ser personer" on public.personer;
create policy "medlemmer ser personer" on public.personer
  for select to authenticated using (public.er_medlem());

-- Admin kan legge til hvem som helst. Andre kan legge til egne barn og egen partner.
drop policy if exists "legg til personer" on public.personer;
create policy "legg til personer" on public.personer
  for insert to authenticated with check (
    public.er_medlem() and (
      public.er_admin()
      or (public.min_person() is not null and (
            far_id = public.min_person()
         or mor_id = public.min_person()
         or partner_id = public.min_person()))
    )
  );

drop policy if exists "endre personer" on public.personer;
create policy "endre personer" on public.personer
  for update to authenticated using (public.kan_redigere(id)) with check (public.kan_redigere(id));

drop policy if exists "slette personer" on public.personer;
create policy "slette personer" on public.personer
  for delete to authenticated using (
    public.er_admin() or (bruker_id is null and opprettet_av = auth.uid())
  );

drop policy if exists "medlemmer ser bilder" on public.person_bilder;
create policy "medlemmer ser bilder" on public.person_bilder
  for select to authenticated using (public.er_medlem());
drop policy if exists "legg til bilder" on public.person_bilder;
create policy "legg til bilder" on public.person_bilder
  for insert to authenticated with check (public.kan_redigere(person_id));
drop policy if exists "slette bilder" on public.person_bilder;
create policy "slette bilder" on public.person_bilder
  for delete to authenticated using (public.kan_redigere(person_id));

drop policy if exists "admin styrer invitasjoner" on public.invitasjoner;
create policy "admin styrer invitasjoner" on public.invitasjoner
  for all to authenticated using (public.er_admin()) with check (public.er_admin());

-- ---------- Invitasjoner ----------

-- Viser bare navnet på karakteren, slik at innloggingssiden kan si hvem du er invitert som
create or replace function public.les_invitasjon(p_kode text)
returns table (navn text, gyldig boolean)
language sql stable security definer set search_path = public as $$
  select p.navn, (i.brukt is null and i.utloper > now() and p.bruker_id is null)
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
  where id = inv.person_id and bruker_id is null
  returning id into pid;
  if pid is null then
    raise exception 'Denne karakteren har allerede en bruker';
  end if;

  insert into medlemmer (bruker_id) values (auth.uid()) on conflict (bruker_id) do nothing;
  update invitasjoner set brukt = now(), brukt_av = auth.uid() where kode = p_kode;
  return pid;
end $$;

revoke execute on function public.les_invitasjon(text) from public;
revoke execute on function public.bruk_invitasjon(text) from public;
grant execute on function public.les_invitasjon(text) to anon, authenticated;
grant execute on function public.bruk_invitasjon(text) to authenticated;

-- ---------- Bildelagring ----------

insert into storage.buckets (id, name, public)
values ('bilder', 'bilder', false)
on conflict (id) do nothing;

drop policy if exists "slekt: medlemmer ser bilder" on storage.objects;
create policy "slekt: medlemmer ser bilder" on storage.objects
  for select to authenticated using (bucket_id = 'bilder' and public.er_medlem());

drop policy if exists "slekt: last opp bilder" on storage.objects;
create policy "slekt: last opp bilder" on storage.objects
  for insert to authenticated with check (bucket_id = 'bilder' and public.kan_redigere_sti(name));

drop policy if exists "slekt: slett bilder" on storage.objects;
create policy "slekt: slett bilder" on storage.objects
  for delete to authenticated using (bucket_id = 'bilder' and public.kan_redigere_sti(name));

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
--   insert into public.personer (navn, kjonn, bruker_id, opprettet_av)
--     values ('Tobias Mellum Jondahl', 'm', uid, uid)
--     on conflict (bruker_id) do nothing;
-- end $$;
