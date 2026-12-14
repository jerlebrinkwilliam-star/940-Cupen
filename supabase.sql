-- 940-cupen: databas för hela sajten (del 1–5)
-- Klistra in allt i Supabase → SQL Editor → New query → Run.
-- BYT UT 'BYT-MIG' längst ner mot er hemliga arrangörskod innan du kör.

-- ========== Tabeller ==========
create table if not exists grenar(
  id uuid primary key default gen_random_uuid(),
  namn text not null check (length(namn) between 1 and 40),
  besk text check (length(besk) <= 160),
  sort int not null default 0);

create table if not exists regler(
  id uuid primary key default gen_random_uuid(),
  text text not null check (length(text) between 1 and 100),
  sort int not null default 0);

create table if not exists snurr(
  id bigint generated always as identity primary key,
  gren text not null check (length(gren) <= 40),
  regel text check (length(regel) <= 100),
  skapad timestamptz not null default now());

create table if not exists folk(
  id uuid primary key default gen_random_uuid(),
  typ text not null default 'forare' check (typ in ('forare','askadare')),
  namn text not null check (length(namn) between 1 and 40),
  smek text, bil text, ar text, meriter text, bild text,
  vinkel int, rost int, mod int,
  sort int not null default 0);

create table if not exists deltavlingar(
  id uuid primary key default gen_random_uuid(),
  namn text not null,
  datum date,
  status text not null default 'oppen' check (status in ('oppen','pagar','klar')),
  sort int not null default 0);

create table if not exists ak(
  id uuid primary key default gen_random_uuid(),
  deltavling_id uuid not null references deltavlingar on delete cascade,
  forare_id uuid not null references folk on delete cascade,
  start_at timestamptz, stop_at timestamptz,
  pinnar int not null default 0,
  sort int not null default 0);

create table if not exists roster(
  ak_id uuid not null references ak on delete cascade,
  voter text not null,
  kategori text not null check (kategori in ('stil','stuk','plym','ljud')),
  poang int not null check (poang between 1 and 10),
  primary key (ak_id, voter, kategori));

create table if not exists tips(
  deltavling_id uuid not null references deltavlingar on delete cascade,
  voter text not null,
  namn text not null check (length(namn) between 1 and 40),
  vinnare uuid references folk on delete set null,
  fastkorare uuid references folk on delete set null,
  skapad timestamptz not null default now(),
  primary key (deltavling_id, voter));

create table if not exists shame(
  id uuid primary key default gen_random_uuid(),
  bild text not null,
  text text check (length(text) <= 140),
  namn text check (length(namn) <= 40),
  skapad timestamptz not null default now());

create table if not exists shame_roster(
  shame_id uuid not null references shame on delete cascade,
  voter text not null,
  primary key (shame_id, voter));

create table if not exists installningar(
  id int primary key default 1 check (id = 1),
  pinnpoang int not null default 2,
  sort int not null default 0);

create table if not exists hemlig(kod_hash text not null);

-- Del 4: vem körde fast först (tillagd i efterhand)
alter table deltavlingar add column if not exists fast_forst uuid references folk on delete set null;
-- Erfarenhet på förarkorten (tillagd i efterhand)
alter table folk add column if not exists erf int default 50;

-- ========== Läsrätt för alla, skrivrätt via funktioner ==========
do $$ declare t text; begin
  foreach t in array array['grenar','regler','snurr','folk','deltavlingar','ak','roster','tips','shame','shame_roster','installningar','hemlig'] loop
    execute format('alter table %I enable row level security', t);
    if t <> 'hemlig' then
      execute format('drop policy if exists las on %I', t);
      execute format('create policy las on %I for select using (true)', t);
      execute format('grant select on %I to anon, authenticated', t);
    end if;
  end loop;
end $$;
revoke all on hemlig from anon, authenticated;

-- Alla får snurra hjulet och ladda upp i Hall of Shame
drop policy if exists ny on snurr;
create policy ny on snurr for insert with check (true);
grant insert on snurr to anon, authenticated;
drop policy if exists ny on shame;
create policy ny on shame for insert with check (bild like 'https://%');
grant insert on shame to anon, authenticated;

-- ========== Arrangörskoden ==========
create or replace function admin_ok(kod text) returns boolean
language sql security definer set search_path = public stable as $$
  select exists(select 1 from hemlig where kod_hash = encode(sha256(convert_to(coalesce(kod,''),'UTF8')),'hex'));
$$;
revoke execute on function admin_ok(text) from public, anon, authenticated;

create or replace function admin_check(kod text) returns boolean
language plpgsql security definer set search_path = public as $$
begin
  if admin_ok(kod) then return true; end if;
  perform pg_sleep(1);
  return false;
end $$;

create or replace function admin_spara(kod text, tabell text, rad jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare sets text;
begin
  if not admin_ok(kod) then raise exception 'Fel arrangörskod'; end if;
  if tabell not in ('grenar','regler','folk','deltavlingar','ak','installningar') then raise exception 'Ogiltig tabell'; end if;
  select string_agg(format('%I = excluded.%I', column_name, column_name), ', ')
    into sets from information_schema.columns
    where table_schema = 'public' and table_name = tabell and column_name <> 'id';
  execute format('insert into public.%1$I select * from jsonb_populate_record(null::public.%1$I, $1) on conflict (id) do update set %2$s', tabell, sets) using rad;
end $$;

create or replace function admin_radera(kod text, tabell text, rad_id text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not admin_ok(kod) then raise exception 'Fel arrangörskod'; end if;
  if tabell not in ('grenar','regler','folk','deltavlingar','ak','shame','tips') then raise exception 'Ogiltig tabell'; end if;
  execute format('delete from public.%I where id::text = $1', tabell) using rad_id;
end $$;

-- ========== Röster, tips och skamröster ==========
create or replace function rosta(ak_id uuid, voter text, kategori text, poang int) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists(select 1 from ak a join deltavlingar d on d.id = a.deltavling_id
                where a.id = rosta.ak_id and a.stop_at is not null and d.status <> 'klar')
    then raise exception 'Det går inte att rösta på det här åket just nu'; end if;
  insert into roster values (rosta.ak_id, rosta.voter, rosta.kategori, rosta.poang)
    on conflict on constraint roster_pkey do update set poang = excluded.poang;
end $$;

create or replace function tippa(deltavling_id uuid, voter text, namn text, vinnare uuid, fastkorare uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not exists(select 1 from deltavlingar d where d.id = tippa.deltavling_id and d.status = 'oppen')
    then raise exception 'Tippningen är låst, tävlingen har startat'; end if;
  insert into tips(deltavling_id, voter, namn, vinnare, fastkorare)
    values (tippa.deltavling_id, tippa.voter, tippa.namn, tippa.vinnare, tippa.fastkorare)
    on conflict on constraint tips_pkey do update set namn = excluded.namn, vinnare = excluded.vinnare, fastkorare = excluded.fastkorare, skapad = now();
end $$;

create or replace function shame_rosta(shame_id uuid, voter text) returns void
language sql security definer set search_path = public as $$
  insert into shame_roster values (shame_rosta.shame_id, shame_rosta.voter) on conflict do nothing;
$$;

grant execute on function admin_check(text), admin_spara(text,text,jsonb), admin_radera(text,text,text),
  rosta(uuid,text,text,int), tippa(uuid,text,text,uuid,uuid), shame_rosta(uuid,text) to anon, authenticated;

-- ========== Bildlagring ==========
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
  values ('bilder', 'bilder', true, 5242880, array['image/jpeg','image/png','image/webp'])
  on conflict (id) do nothing;
drop policy if exists "940 ladda upp" on storage.objects;
create policy "940 ladda upp" on storage.objects for insert to anon, authenticated
  with check (bucket_id = 'bilder');

-- ========== Liveuppdatering ==========
do $$ declare t text; begin
  foreach t in array array['grenar','regler','snurr','folk','deltavlingar','ak','roster','tips','shame','shame_roster','installningar'] loop
    begin execute format('alter publication supabase_realtime add table %I', t);
    exception when duplicate_object then null; end;
  end loop;
end $$;

-- ========== Startdata (påhittade exempel) ==========
insert into installningar(id) values (1) on conflict do nothing;

insert into grenar(namn, besk, sort)
select * from (values
  ('Kaffekoppen','Mugg vatten på huven. Mest kvar och snyggast körning vinner.',1),
  ('Perfekta cirkeln','Rita den rundaste ringen i snön runt en plogpinne.',2),
  ('Fickparkeringen','Sladda in mellan två plogpinnar. Närmast mitten vinner.',3),
  ('Stoppa på strecket','Bromsa så nära ett streck i snön som möjligt, utan att passera.',4),
  ('Åttan','Kör en åtta runt två plogpinnar. Rena linjer ger höga poäng.',5),
  ('Vändningen','Handbromsvändning in i en ruta av snövallar. Snyggast och rakast vinner.',6),
  ('Mysteriegrenen','Dagens arrangör hittar på något. Ingen får veta i förväg.',7)) v
where not exists (select 1 from grenar);

insert into regler(text, sort)
select * from (values
  ('Kör med vantar',1),('Föraren får bara prata skånska',2),('Radion på max, valfri dansband',3),
  ('Föraren bär tomteluva',4),('Tuta vid varje plogpinne',5),('Passageraren kommenterar som sportreferent',6),
  ('Ingen extraregel, ni kom undan',7),('Defrostern på full, oavsett väder',8)) v
where not exists (select 1 from regler);

insert into folk(typ, namn, smek, bil, ar, meriter, vinkel, rost, mod, sort)
select * from (values
  ('forare','Kalle Berg','Kardanen','Blå Bettan','1994','Vann Kaffekoppen 2025 med en centiliter kvar.',78,64,91,1),
  ('forare','Sanna Ek','Snöplogen','Rostfria Rut','1996','Har aldrig kört fast. Påstår hon själv.',85,22,70,2),
  ('forare','Jocke Lind','Handbromsen','Gamle Gösta','1991','Fick ner tre plogpinnar på ett och samma åk.',92,88,99,3),
  ('forare','Mia Holm','Turbo-Mia','Gröna Faran','1995','Snyggaste stuken vintern 2025.',70,45,83,4),
  ('askadare','Olle Sjö','Dimljuset',null,null,'Har sett varenda åk sedan 2019.',null,null,100,5),
  ('askadare','Lisa Nord','Grillmästarn',null,null,'Korven är klar innan första åket.',null,null,95,6)) v
where not exists (select 1 from folk);

insert into deltavlingar(namn, status, sort)
select 'Deltävling 1', 'oppen', 1 where not exists (select 1 from deltavlingar);

-- ========== Er arrangörskod (byt BYT-MIG!) ==========
delete from hemlig;
insert into hemlig values (encode(sha256(convert_to('BYT-MIG','UTF8')),'hex'));
