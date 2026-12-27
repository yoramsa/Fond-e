-- Priorité 1 : le répertoire du cabinet. Clients, sociétés, notes, échéances, bibliothèque de
-- documents et historique lisible par le cabinet.
--
-- Rien n'est retiré : un dossier garde le nom et l'e-mail saisis à son ouverture. Il désigne
-- en plus une fiche client et, quand elle est connue, une fiche société.
-- Ces fiches appartiennent au cabinet : ni l'équipe Légalgo, ni l'administration ne les lisent.

-- 1. Comparer des noms sans tenir compte des accents, de la casse et de l'ordre des mots.
create function public.simplifier(p_texte text)
returns text
language sql
immutable
parallel safe
set search_path = ''
as $$
  select lower(translate(p_texte,
    'ÀÁÂÃÄÅàáâãäåÇçÈÉÊËèéêëÌÍÎÏìíîïÑñÒÓÔÕÖòóôõöÙÚÛÜùúûüÝýÿ’',
    'AAAAAAaaaaaaCcEEEEeeeeIIIIiiiiNnOOOOOoooooUUUUuuuuYyy'''));
$$;
revoke execute on function public.simplifier(text) from public, anon;
grant execute on function public.simplifier(text) to authenticated;

create function public.cle_personne(p_nom text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(string_agg(mot, ' ' order by mot), '')
  from regexp_split_to_table(regexp_replace(public.simplifier(p_nom), '[^a-z0-9]+', ' ', 'g'), ' ') mot where mot <> '';
$$;

revoke execute on function public.cle_personne(text) from public, anon;
grant execute on function public.cle_personne(text) to authenticated;

create function interne.cle_societe(p_nom text)
returns text
language sql
immutable
set search_path = ''
as $$
  select coalesce(nullif(trim(regexp_replace(
    ' ' || regexp_replace(public.simplifier(p_nom), '[^a-z0-9]+', ' ', 'g') || ' ',
    ' (sasu|sas|sarl|eurl|sci|sa|snc|selarl|selas) ', ' ', 'g')), ''), public.simplifier(p_nom));
$$;

-- 2. Les fiches.
create table public.clients (
  id uuid primary key,
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  nature text not null default 'personne' check (nature in ('personne', 'morale')),
  nom text not null check (char_length(trim(nom)) between 1 and 200),
  -- La personne à qui parler, quand le client est une société ou une association.
  interlocuteur text check (char_length(interlocuteur) <= 200),
  email text check (char_length(email) <= 254 and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  telephone text check (char_length(telephone) <= 40),
  adresse text check (char_length(adresse) <= 400),
  cle text not null generated always as (public.cle_personne(nom)) stored,
  recherche text not null generated always as (
    public.simplifier(nom || ' ' || coalesce(interlocuteur, '') || ' ' || coalesce(email, '') || ' ' || coalesce(telephone, ''))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, cabinet_id)
);
create index clients_cabinet_nom_idx on public.clients (cabinet_id, nom);
create index clients_cabinet_cle_idx on public.clients (cabinet_id, cle);
create index clients_cabinet_email_idx on public.clients (cabinet_id, lower(email));

create table public.societes (
  id uuid primary key,
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  denomination text not null check (char_length(trim(denomination)) between 1 and 200),
  forme text check (char_length(forme) <= 80),
  siren text check (siren ~ '^[0-9]{9}$'),
  siege text check (char_length(siege) <= 400),
  capital text check (char_length(capital) <= 60),
  cle text not null generated always as (interne.cle_societe(denomination)) stored,
  recherche text not null generated always as (
    public.simplifier(denomination || ' ' || coalesce(forme, '') || ' ' || coalesce(siren, ''))
  ) stored,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, cabinet_id)
);
create index societes_cabinet_denomination_idx on public.societes (cabinet_id, denomination);
create index societes_cabinet_cle_idx on public.societes (cabinet_id, cle);
-- Un numéro SIREN désigne une seule société.
create unique index societes_cabinet_siren_idx on public.societes (cabinet_id, siren) where siren is not null;

-- Un client peut avoir plusieurs sociétés, une société plusieurs personnes. Les clés à deux
-- colonnes interdisent, dans la base, tout lien entre deux cabinets.
create table public.clients_societes (
  client_id uuid not null,
  societe_id uuid not null,
  cabinet_id uuid not null,
  qualite text check (char_length(qualite) <= 80),
  created_at timestamptz not null default now(),
  primary key (client_id, societe_id),
  foreign key (client_id, cabinet_id) references public.clients (id, cabinet_id) on delete cascade,
  foreign key (societe_id, cabinet_id) references public.societes (id, cabinet_id) on delete cascade
);
create index clients_societes_societe_idx on public.clients_societes (societe_id, cabinet_id);
create index clients_societes_client_idx on public.clients_societes (client_id, cabinet_id);

alter table public.dossiers
  add column client_id uuid,
  add column societe_id uuid,
  add constraint dossiers_client_fkey foreign key (client_id, cabinet_id)
    references public.clients (id, cabinet_id) on delete set null (client_id),
  add constraint dossiers_societe_fkey foreign key (societe_id, cabinet_id)
    references public.societes (id, cabinet_id) on delete set null (societe_id);
create index dossiers_client_idx on public.dossiers (client_id, cabinet_id);
create index dossiers_societe_idx on public.dossiers (societe_id, cabinet_id);
grant insert (client_id) on public.dossiers to authenticated;

-- Deux fiches qui se ressemblent mais que le cabinet a déclarées différentes.
create table public.fiches_distinctes (
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  a uuid not null,
  b uuid not null,
  primary key (cabinet_id, a, b),
  check (a < b)
);

-- Notes privées du cabinet : une note porte sur une seule fiche.
create table public.notes_cabinet (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  client_id uuid,
  societe_id uuid,
  dossier_id uuid references public.dossiers (id) on delete cascade,
  texte text not null check (char_length(trim(texte)) between 1 and 4000),
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  check (num_nonnulls(client_id, societe_id, dossier_id) = 1),
  foreign key (client_id, cabinet_id) references public.clients (id, cabinet_id) on delete cascade,
  foreign key (societe_id, cabinet_id) references public.societes (id, cabinet_id) on delete cascade
);
create index notes_cabinet_cabinet_idx on public.notes_cabinet (cabinet_id);
create index notes_cabinet_client_idx on public.notes_cabinet (client_id, cabinet_id);
create index notes_cabinet_societe_idx on public.notes_cabinet (societe_id, cabinet_id);
create index notes_cabinet_dossier_idx on public.notes_cabinet (dossier_id);
create index notes_cabinet_created_by_idx on public.notes_cabinet (created_by);

-- Échéances notées par le cabinet. Légalgo n'en déduit aucune d'une règle de droit.
create table public.echeances (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  societe_id uuid not null,
  libelle text not null check (char_length(trim(libelle)) between 1 and 200),
  le date not null,
  faite_le timestamptz,
  created_by uuid default auth.uid() references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (societe_id, cabinet_id) references public.societes (id, cabinet_id) on delete cascade
);
create index echeances_a_venir_idx on public.echeances (cabinet_id, le) where faite_le is null;
create index echeances_societe_idx on public.echeances (societe_id, cabinet_id);
create index echeances_created_by_idx on public.echeances (created_by);

-- 3. Droits. Le cabinet lit et écrit chez lui, personne d'autre.
do $$
declare
  t text;
begin
  foreach t in array array['clients', 'societes', 'clients_societes', 'fiches_distinctes', 'notes_cabinet', 'echeances'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy %I on public.%I for select to authenticated using (cabinet_id = (select public.current_cabinet_id()))',
      t || '_select', t);
  end loop;
end;
$$;
grant insert (cabinet_id, client_id, societe_id, dossier_id, texte), delete on public.notes_cabinet to authenticated;
create policy notes_cabinet_insert on public.notes_cabinet for insert to authenticated
  with check (
    cabinet_id = (select public.current_cabinet_id())
    and (dossier_id is null or exists (
      select 1 from public.dossiers d where d.id = notes_cabinet.dossier_id and d.cabinet_id = notes_cabinet.cabinet_id
    ))
  );
create policy notes_cabinet_delete on public.notes_cabinet for delete to authenticated
  using (cabinet_id = (select public.current_cabinet_id()));

grant insert (cabinet_id, societe_id, libelle, le), update (faite_le), delete on public.echeances to authenticated;
create policy echeances_insert on public.echeances for insert to authenticated
  with check (cabinet_id = (select public.current_cabinet_id()));
create policy echeances_update on public.echeances for update to authenticated
  using (cabinet_id = (select public.current_cabinet_id()))
  with check (cabinet_id = (select public.current_cabinet_id()));
create policy echeances_delete on public.echeances for delete to authenticated
  using (cabinet_id = (select public.current_cabinet_id()));

grant insert (client_id, societe_id, cabinet_id, qualite), update (qualite), delete on public.clients_societes to authenticated;
create policy clients_societes_insert on public.clients_societes for insert to authenticated
  with check (cabinet_id = (select public.current_cabinet_id()));
create policy clients_societes_update on public.clients_societes for update to authenticated
  using (cabinet_id = (select public.current_cabinet_id()))
  with check (cabinet_id = (select public.current_cabinet_id()));
create policy clients_societes_delete on public.clients_societes for delete to authenticated
  using (cabinet_id = (select public.current_cabinet_id()));

-- 4. Chaque dossier trouve sa fiche. Une fiche n'est reprise que si l'identité est certaine :
--    le cabinet l'a choisie, ou le nom et l'e-mail sont exactement les mêmes. Dans le doute, une
--    nouvelle fiche est créée et signalée comme doublon possible.
create function interne.rattacher(p_dossier public.dossiers, out client uuid, out societe uuid)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_societe text := nullif(trim(p_dossier.company_name), '');
begin
  -- Deux ouvertures simultanées pour la même personne ne créent pas deux fiches.
  perform pg_advisory_xact_lock(hashtextextended('fiches:' || p_dossier.cabinet_id, 0));
  client := p_dossier.client_id;
  if client is null then
    select c.id into client from public.clients c
    where c.cabinet_id = p_dossier.cabinet_id and c.cle = public.cle_personne(p_dossier.client_full_name)
      and lower(c.email) = lower(p_dossier.client_email)
    order by c.created_at limit 1;
  end if;
  if client is null then
    client := gen_random_uuid();
    insert into public.clients (id, cabinet_id, nom, email, created_at)
    values (client, p_dossier.cabinet_id, trim(left(p_dossier.client_full_name, 200)), p_dossier.client_email, p_dossier.created_at);
  else
    update public.clients set email = p_dossier.client_email, updated_at = clock_timestamp() where id = client and email is null;
  end if;

  societe := p_dossier.societe_id;
  if societe is null and v_societe is not null then
    select s.id into societe from public.societes s
    join public.clients_societes l on l.societe_id = s.id and l.client_id = rattacher.client
    where s.cabinet_id = p_dossier.cabinet_id and s.cle = interne.cle_societe(v_societe)
    order by s.created_at limit 1;
    if societe is null then
      societe := gen_random_uuid();
      insert into public.societes (id, cabinet_id, denomination, created_at)
      values (societe, p_dossier.cabinet_id, left(v_societe, 200), p_dossier.created_at);
    end if;
  end if;
  if societe is not null then
    insert into public.clients_societes (client_id, societe_id, cabinet_id)
    values (client, societe, p_dossier.cabinet_id) on conflict do nothing;
  end if;
end;
$$;

create function interne.rattacher_dossier()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- Un cabinet ne range que chez lui ; la règle d'accès de la table le vérifie aussi, ensuite.
  if auth.uid() is not null and new.cabinet_id is distinct from public.current_cabinet_id() then
    return new;
  end if;
  if new.client_id is not null
    and not exists (select 1 from public.clients where id = new.client_id and cabinet_id = new.cabinet_id) then
    raise exception 'Client introuvable.' using errcode = 'LG404';
  end if;
  select r.client, r.societe into new.client_id, new.societe_id from interne.rattacher(new) r;
  return new;
end;
$$;
create trigger dossiers_rattacher before insert on public.dossiers
  for each row execute function interne.rattacher_dossier();

-- Les dossiers déjà ouverts.
do $$
declare
  d public.dossiers;
  v record;
begin
  for d in select * from public.dossiers order by created_at, id loop
    select * into v from interne.rattacher(d);
    update public.dossiers set client_id = v.client, societe_id = v.societe where id = d.id;
  end loop;
end;
$$;

-- 5. Tenir les fiches. `p_version` : la date de la fiche que la personne avait sous les yeux.
create function interne.exiger_cabinet()
returns uuid
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v uuid := public.current_cabinet_id();
begin
  if v is null then
    raise exception 'Réservé à un cabinet.' using errcode = '42501';
  end if;
  return v;
end;
$$;

create function public.enregistrer_client(p_id uuid, p_fiche jsonb, p_version timestamptz default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cabinet uuid := interne.exiger_cabinet();
  v public.clients;
  f record;
begin
  select * into f from jsonb_to_record(p_fiche) as x(nature text, nom text, interlocuteur text, email text, telephone text, adresse text);
  select * into v from public.clients where id = p_id for update;
  if not found then
    if p_version is not null then
      raise exception 'Client introuvable.' using errcode = 'LG404';
    end if;
    insert into public.clients (id, cabinet_id, nature, nom, interlocuteur, email, telephone, adresse)
    values (p_id, v_cabinet, f.nature, trim(f.nom), nullif(trim(f.interlocuteur), ''), nullif(trim(f.email), ''),
      nullif(trim(f.telephone), ''), nullif(trim(f.adresse), ''));
    perform interne.journaliser(v_cabinet, null, 'utilisateur', 'metier', 'client_cree',
      'Fiche client créée par le cabinet.', jsonb_build_object('client_id', p_id));
    return;
  end if;
  if v.cabinet_id <> v_cabinet then
    raise exception 'Client introuvable.' using errcode = 'LG404';
  end if;
  -- Un envoi répété après une coupure ne crée ni ne change rien.
  if p_version is null then
    return;
  end if;
  if v.updated_at <> p_version then
    raise exception 'Fiche modifiée entre-temps.' using errcode = 'LG409';
  end if;
  update public.clients
  set nature = f.nature, nom = trim(f.nom), interlocuteur = nullif(trim(f.interlocuteur), ''), email = nullif(trim(f.email), ''),
      telephone = nullif(trim(f.telephone), ''), adresse = nullif(trim(f.adresse), ''), updated_at = clock_timestamp()
  where id = p_id;
  perform interne.journaliser(v_cabinet, null, 'utilisateur', 'metier', 'client_modifie',
    'Fiche client modifiée par le cabinet.', jsonb_build_object('client_id', p_id));
end;
$$;

create function public.enregistrer_societe(p_id uuid, p_fiche jsonb, p_version timestamptz default null, p_client_id uuid default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cabinet uuid := interne.exiger_cabinet();
  v public.societes;
  f record;
begin
  select * into f from jsonb_to_record(p_fiche) as x(denomination text, forme text, siren text, siege text, capital text);
  select * into v from public.societes where id = p_id for update;
  if not found then
    if p_version is not null then
      raise exception 'Société introuvable.' using errcode = 'LG404';
    end if;
    insert into public.societes (id, cabinet_id, denomination, forme, siren, siege, capital)
    values (p_id, v_cabinet, trim(f.denomination), nullif(trim(f.forme), ''), nullif(regexp_replace(f.siren, '\s', '', 'g'), ''),
      nullif(trim(f.siege), ''), nullif(trim(f.capital), ''));
    if p_client_id is not null then
      insert into public.clients_societes (client_id, societe_id, cabinet_id) values (p_client_id, p_id, v_cabinet);
    end if;
    perform interne.journaliser(v_cabinet, null, 'utilisateur', 'metier', 'societe_creee',
      'Fiche société créée par le cabinet.', jsonb_build_object('societe_id', p_id));
    return;
  end if;
  if v.cabinet_id <> v_cabinet then
    raise exception 'Société introuvable.' using errcode = 'LG404';
  end if;
  if p_version is null then
    return;
  end if;
  if v.updated_at <> p_version then
    raise exception 'Fiche modifiée entre-temps.' using errcode = 'LG409';
  end if;
  update public.societes
  set denomination = trim(f.denomination), forme = nullif(trim(f.forme), ''),
      siren = nullif(regexp_replace(f.siren, '\s', '', 'g'), ''), siege = nullif(trim(f.siege), ''),
      capital = nullif(trim(f.capital), ''), updated_at = clock_timestamp()
  where id = p_id;
  perform interne.journaliser(v_cabinet, null, 'utilisateur', 'metier', 'societe_modifiee',
    'Fiche société modifiée par le cabinet.', jsonb_build_object('societe_id', p_id));
end;
$$;

-- 6. Doublons : signalés, jamais réunis sans l'accord d'une personne.
create function public.doublons_clients(p_client_id uuid default null, p_nom text default null, p_email text default null)
returns table (id uuid, nom text, email text, societes text, meme_nom boolean, meme_email boolean)
language sql
stable
security invoker
set search_path = ''
as $$
  with moi as (
    select c.cle, lower(c.email) as email from public.clients c where c.id = p_client_id
    union all
    select public.cle_personne(coalesce(p_nom, '')), lower(nullif(trim(p_email), '')) where p_client_id is null
  )
  select c.id, c.nom, c.email,
    (select string_agg(s.denomination, ', ' order by s.denomination)
     from public.clients_societes l join public.societes s on s.id = l.societe_id where l.client_id = c.id),
    c.cle = moi.cle and c.cle <> '', coalesce(lower(c.email) = moi.email, false)
  from moi join public.clients c on (c.cle = moi.cle and c.cle <> '') or lower(c.email) = moi.email
  where c.cabinet_id = (select public.current_cabinet_id()) and c.id is distinct from p_client_id
    and not exists (
      select 1 from public.fiches_distinctes f
      where f.cabinet_id = c.cabinet_id and f.a = least(c.id, p_client_id) and f.b = greatest(c.id, p_client_id)
    )
  order by 5 desc, 6 desc, c.created_at limit 5;
$$;

create function public.doublons_societes(p_societe_id uuid)
returns table (id uuid, denomination text, siren text, clients text)
language sql
stable
security invoker
set search_path = ''
as $$
  select s.id, s.denomination, s.siren,
    (select string_agg(c.nom, ', ' order by c.nom)
     from public.clients_societes l join public.clients c on c.id = l.client_id where l.societe_id = s.id)
  from public.societes moi join public.societes s on s.cabinet_id = moi.cabinet_id and s.cle = moi.cle and s.id <> moi.id
  where moi.id = p_societe_id and moi.cabinet_id = (select public.current_cabinet_id())
    -- Deux numéros SIREN : deux sociétés.
    and (s.siren is null or moi.siren is null)
    and not exists (
      select 1 from public.fiches_distinctes f
      where f.cabinet_id = s.cabinet_id and f.a = least(s.id, moi.id) and f.b = greatest(s.id, moi.id)
    )
  order by s.created_at limit 5;
$$;

create function public.declarer_distinctes(p_a uuid, p_b uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cabinet uuid := interne.exiger_cabinet();
begin
  if (select count(*) from public.clients where cabinet_id = v_cabinet and id in (p_a, p_b)) <> 2
    and (select count(*) from public.societes where cabinet_id = v_cabinet and id in (p_a, p_b)) <> 2 then
    raise exception 'Fiche introuvable.' using errcode = 'LG404';
  end if;
  insert into public.fiches_distinctes (cabinet_id, a, b) values (v_cabinet, least(p_a, p_b), greatest(p_a, p_b)) on conflict do nothing;
end;
$$;

-- Tout ce que porte la fiche retirée passe sur la fiche gardée, qui n'est jamais écrasée.
create function public.fusionner_clients(p_garder uuid, p_retirer uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cabinet uuid := interne.exiger_cabinet();
  r public.clients;
begin
  perform 1 from public.clients where cabinet_id = v_cabinet and id in (p_garder, p_retirer) order by id for update;
  select * into r from public.clients where id = p_retirer and cabinet_id = v_cabinet;
  if r.id is null or p_garder = p_retirer or not exists (select 1 from public.clients where id = p_garder and cabinet_id = v_cabinet) then
    raise exception 'Client introuvable.' using errcode = 'LG404';
  end if;
  update public.dossiers set client_id = p_garder where client_id = p_retirer and cabinet_id = v_cabinet;
  update public.notes_cabinet set client_id = p_garder where client_id = p_retirer and cabinet_id = v_cabinet;
  insert into public.clients_societes (client_id, societe_id, cabinet_id, qualite)
  select p_garder, societe_id, cabinet_id, qualite from public.clients_societes where client_id = p_retirer
  on conflict (client_id, societe_id) do update set qualite = coalesce(public.clients_societes.qualite, excluded.qualite);
  update public.clients
  set email = coalesce(email, r.email), telephone = coalesce(telephone, r.telephone), adresse = coalesce(adresse, r.adresse),
      interlocuteur = coalesce(interlocuteur, r.interlocuteur), updated_at = clock_timestamp()
  where id = p_garder;
  delete from public.clients where id = p_retirer;
  delete from public.fiches_distinctes where cabinet_id = v_cabinet and p_retirer in (a, b);
  perform interne.journaliser(v_cabinet, null, 'utilisateur', 'metier', 'clients_reunis',
    'Deux fiches du même client réunies par le cabinet.', jsonb_build_object('gardee', p_garder, 'retiree', p_retirer));
end;
$$;

create function public.fusionner_societes(p_garder uuid, p_retirer uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cabinet uuid := interne.exiger_cabinet();
  g public.societes;
  r public.societes;
begin
  perform 1 from public.societes where cabinet_id = v_cabinet and id in (p_garder, p_retirer) order by id for update;
  select * into g from public.societes where id = p_garder and cabinet_id = v_cabinet;
  select * into r from public.societes where id = p_retirer and cabinet_id = v_cabinet;
  if g.id is null or r.id is null or g.id = r.id then
    raise exception 'Société introuvable.' using errcode = 'LG404';
  end if;
  if g.siren <> r.siren then
    raise exception 'Deux numéros SIREN différents.' using errcode = 'LG409';
  end if;
  update public.dossiers set societe_id = p_garder where societe_id = p_retirer and cabinet_id = v_cabinet;
  update public.notes_cabinet set societe_id = p_garder where societe_id = p_retirer and cabinet_id = v_cabinet;
  update public.echeances set societe_id = p_garder where societe_id = p_retirer and cabinet_id = v_cabinet;
  insert into public.clients_societes (client_id, societe_id, cabinet_id, qualite)
  select client_id, p_garder, cabinet_id, qualite from public.clients_societes where societe_id = p_retirer
  on conflict (client_id, societe_id) do update set qualite = coalesce(public.clients_societes.qualite, excluded.qualite);
  -- Retirée d'abord : le numéro SIREN ne peut figurer sur deux fiches.
  delete from public.societes where id = p_retirer;
  update public.societes
  set siren = coalesce(siren, r.siren), forme = coalesce(forme, r.forme), siege = coalesce(siege, r.siege),
      capital = coalesce(capital, r.capital), updated_at = clock_timestamp()
  where id = p_garder;
  delete from public.fiches_distinctes where cabinet_id = v_cabinet and p_retirer in (a, b);
  perform interne.journaliser(v_cabinet, null, 'utilisateur', 'metier', 'societes_reunies',
    'Deux fiches de la même société réunies par le cabinet.', jsonb_build_object('gardee', p_garder, 'retiree', p_retirer));
end;
$$;

-- Une fiche sans formalité peut être supprimée, avec ses notes et ses échéances.
create function public.supprimer_fiche(p_genre text, p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cabinet uuid := interne.exiger_cabinet();
begin
  if exists (
    select 1 from public.dossiers
    where cabinet_id = v_cabinet and p_id = case p_genre when 'client' then client_id when 'societe' then societe_id end
  ) then
    raise exception 'Cette fiche porte une formalité.' using errcode = 'LG409';
  end if;
  if p_genre = 'client' then
    delete from public.clients where id = p_id and cabinet_id = v_cabinet;
  elsif p_genre = 'societe' then
    delete from public.societes where id = p_id and cabinet_id = v_cabinet;
  end if;
  if found then
    delete from public.fiches_distinctes where cabinet_id = v_cabinet and p_id in (a, b);
    perform interne.journaliser(v_cabinet, null, 'utilisateur', 'metier', 'fiche_supprimee',
      case p_genre when 'client' then 'Fiche client supprimée par le cabinet.' else 'Fiche société supprimée par le cabinet.' end,
      jsonb_build_object('genre', p_genre, 'id', p_id));
  end if;
end;
$$;

-- 7. Le résumé du moteur retient aussi ce que les pièces établissent sur la société et l'état de
--    chaque document. Il reste calculé à partir des faits, et refait dès qu'un fait change.
alter table public.suivi_dossiers
  add column identite jsonb not null default '{}',
  add column pieces jsonb not null default '{}',
  add column activite timestamptz not null default now();
update public.suivi_dossiers s
set activite = coalesce(
  (select max(e.created_at) from public.dossier_events e where e.dossier_id = s.dossier_id and e.category = 'metier'), s.depuis);

create function interne.noter_activite()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.suivi_dossiers set activite = new.created_at where dossier_id = new.dossier_id;
  return null;
end;
$$;
create trigger dossier_events_activite after insert on public.dossier_events
  for each row when (new.dossier_id is not null and new.category = 'metier')
  execute function interne.noter_activite();

create or replace function public.enregistrer_suivi(p_ordre text, p_signature text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := interne.lire_ordre(p_ordre, p_signature, 'suivi');
  l record;
begin
  update public.suivi_dossiers s
  set calculee = r.revision, version = r.version, jour = r.jour, calcule_le = now(),
      depuis = case when s.action = 'a_calculer' or s.action = r.action then s.depuis else now() end,
      attendu = r.attendu, priorite = r.priorite, action = r.action, libelle = r.libelle, nombre = r.nombre, etape = r.etape,
      demandes_cabinet = r.demandes_cabinet,
      identite = coalesce(r.identite, '{}'), pieces = coalesce(r.pieces, '{}')
  from jsonb_to_recordset(v -> 'lignes') as r(
    dossier_id uuid, revision bigint, version text, jour date, attendu text, priorite smallint,
    action text, libelle text, nombre smallint, etape text, demandes_cabinet smallint, identite jsonb, pieces jsonb)
  where s.dossier_id = r.dossier_id
    and coalesce(s.calculee, 0) <= r.revision and r.revision <= s.revision
    and (s.cabinet_id = public.current_cabinet_id() or public.est_equipe());

  -- Le Kbis accepté identifie la société sans aucun doute : sa fiche reçoit son numéro.
  for l in
    select d.id, d.cabinet_id, d.client_id, d.societe_id, s.identite #>> '{siren,valeur}' as siren, s.identite #>> '{denomination,valeur}' as nom
    from jsonb_to_recordset(v -> 'lignes') as r(dossier_id uuid)
    join public.suivi_dossiers s on s.dossier_id = r.dossier_id
    join public.dossiers d on d.id = s.dossier_id
    left join public.societes f on f.id = d.societe_id
    where s.identite #>> '{siren,valeur}' ~ '^[0-9]{9}$' and f.siren is null
      and (s.cabinet_id = public.current_cabinet_id() or public.est_equipe())
  loop
    perform pg_advisory_xact_lock(hashtextextended('fiches:' || l.cabinet_id, 0));
    if l.societe_id is not null then
      update public.societes set siren = l.siren, updated_at = clock_timestamp()
      where id = l.societe_id and siren is null
        and not exists (select 1 from public.societes where cabinet_id = l.cabinet_id and siren = l.siren);
    elsif l.nom is not null then
      select id into l.societe_id from public.societes where cabinet_id = l.cabinet_id and siren = l.siren;
      if l.societe_id is null then
        l.societe_id := gen_random_uuid();
        insert into public.societes (id, cabinet_id, denomination, siren) values (l.societe_id, l.cabinet_id, left(l.nom, 200), l.siren);
      end if;
      update public.dossiers set societe_id = l.societe_id where id = l.id and societe_id is null;
      if l.client_id is not null then
        insert into public.clients_societes (client_id, societe_id, cabinet_id)
        values (l.client_id, l.societe_id, l.cabinet_id) on conflict do nothing;
      end if;
    end if;
  end loop;
end;
$$;

-- 8. Lectures. Les droits restent ceux de la personne connectée. Colonnes ajoutées à la fin.
create or replace view public.file_de_travail with (security_invoker = true) as
select
  d.id, d.cabinet_id, d.ref, d.formality_type, d.client_full_name, d.company_name, d.created_at, d.contact_autorise,
  d.responsable, e.nom as responsable_nom, c.name as cabinet,
  s.attendu, s.priorite, s.action, s.libelle, s.nombre, s.etape, s.depuis, s.demandes_cabinet,
  lower(concat_ws(' ', d.ref, d.client_full_name, d.company_name, c.name)) as recherche,
  d.client_id, d.societe_id, s.activite, coalesce(nullif(d.company_name, ''), d.client_full_name) as nom,
  -- Une personne du dehors a la main depuis une semaine ou plus.
  s.attendu in ('client', 'cabinet') and s.depuis <= now() - interval '7 days' as sans_reponse,
  public.simplifier(concat_ws(' ', d.ref, d.client_full_name, d.company_name, d.client_email, s.identite #>> '{siren,valeur}', c.name)) as mots
from public.dossiers d
join public.suivi_dossiers s on s.dossier_id = d.id
join public.cabinets c on c.id = d.cabinet_id
left join public.equipe_legalgo e on e.user_id = d.responsable;

create view public.repertoire_clients with (security_invoker = true) as
select c.*,
  (select string_agg(s.denomination, ', ' order by s.denomination)
   from public.clients_societes l join public.societes s on s.id = l.societe_id where l.client_id = c.id) as societes,
  (select count(*) from public.dossiers d join public.suivi_dossiers s on s.dossier_id = d.id
   where d.client_id = c.id and s.attendu <> 'personne') as en_cours,
  (select count(*) from public.dossiers d join public.suivi_dossiers s on s.dossier_id = d.id
   where d.client_id = c.id and s.attendu = 'personne') as terminees,
  coalesce((select max(s.activite) from public.dossiers d join public.suivi_dossiers s on s.dossier_id = d.id
   where d.client_id = c.id), c.created_at) as activite
from public.clients c;

create view public.repertoire_societes with (security_invoker = true) as
select f.*,
  (select string_agg(c.nom, ', ' order by c.nom)
   from public.clients_societes l join public.clients c on c.id = l.client_id where l.societe_id = f.id) as clients,
  (select count(*) from public.dossiers d join public.suivi_dossiers s on s.dossier_id = d.id
   where d.societe_id = f.id and s.attendu <> 'personne') as en_cours,
  (select count(*) from public.dossiers d join public.suivi_dossiers s on s.dossier_id = d.id
   where d.societe_id = f.id and s.attendu = 'personne') as terminees,
  (select min(e.le) from public.echeances e where e.societe_id = f.id and e.faite_le is null) as echeance,
  coalesce((select max(s.activite) from public.dossiers d join public.suivi_dossiers s on s.dossier_id = d.id
   where d.societe_id = f.id), f.created_at) as activite
from public.societes f;

create view public.bibliotheque with (security_invoker = true) as
select
  doc.id, doc.cabinet_id, doc.dossier_id, doc.original_filename, doc.size_bytes, doc.origine, doc.created_at,
  d.ref, d.client_full_name, d.company_name, d.client_id, d.societe_id, coalesce(nullif(d.company_name, ''), d.client_full_name) as nom,
  p.etat, p.type, p.libelle, p.rang, p.exemplaires,
  public.simplifier(concat_ws(' ', doc.original_filename, p.libelle, d.ref, d.client_full_name, d.company_name)) as mots
from public.documents doc
join public.dossiers d on d.id = doc.dossier_id
join public.suivi_dossiers s on s.dossier_id = doc.dossier_id
cross join lateral jsonb_to_record(coalesce(s.pieces -> doc.id::text, '{"etat":"lecture"}'))
  as p(etat text, type text, libelle text, rang smallint, exemplaires smallint);

revoke all on public.repertoire_clients, public.repertoire_societes, public.bibliotheque from anon, authenticated;
grant select on public.repertoire_clients, public.repertoire_societes, public.bibliotheque to authenticated;

-- Tous les nombres du cabinet en une seule lecture. `p_mots`, `p_etape` : filtres de la liste.
create function public.compter_formalites(p_mots text[] default '{}', p_etape text default null)
returns table (toutes bigint, vous bigint, legalgo bigint, client bigint, termine bigint, sans_reponse bigint, echeances bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select count(*),
    count(*) filter (where f.demandes_cabinet > 0),
    count(*) filter (where f.demandes_cabinet = 0 and f.attendu in ('equipe', 'legalgo', 'cabinet')),
    count(*) filter (where f.demandes_cabinet = 0 and f.attendu = 'client'),
    count(*) filter (where f.demandes_cabinet = 0 and f.attendu = 'personne'),
    count(*) filter (where f.sans_reponse),
    (select count(*) from public.echeances e
     where e.cabinet_id = (select public.current_cabinet_id()) and e.faite_le is null
       and e.le <= (now() at time zone 'Europe/Paris')::date + 30)
  from public.file_de_travail f
  where f.cabinet_id = (select public.current_cabinet_id())
    and (p_etape is null or f.etape = p_etape)
    and not exists (select 1 from unnest(p_mots) mot where position(mot in f.mots) = 0);
$$;

-- 9. L'historique du cabinet. Le journal complet reste réservé à la supervision : ici, seulement les
--    faits qui concernent ses formalités, sans erreur technique ni détail du travail interne de Légalgo.
create function public.historique_cabinet(
  p_dossier_id uuid default null, p_client_id uuid default null, p_societe_id uuid default null,
  p_avant timestamptz default null, p_avant_id uuid default null, p_limite integer default 40)
returns table (
  id uuid, dossier_id uuid, le timestamptz, role text, auteur text, type text, nom text,
  document_id uuid, document text, destinataire text, elements text[], informations text[])
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.dossier_id, e.created_at, coalesce(e.actor_role, case e.actor_type when 'systeme' then 'systeme' else 'cabinet' end),
    case when e.actor_role = 'cabinet' then m.nom end,
    e.event_type, coalesce(nullif(d.company_name, ''), d.client_full_name),
    doc.id, doc.original_filename, dem.destinataire,
    (select array_agg(x.libelle order by x.rang) from public.demande_elements x where x.demande_id = dem.id),
    case when e.event_type = 'reponses_recues'
      then array(select jsonb_array_elements_text(case jsonb_typeof(e.detail -> 'informations') when 'array' then e.detail -> 'informations' else '[]' end)) end
  from public.dossiers d
  join public.dossier_events e on e.dossier_id = d.id
  left join public.cabinet_members m on m.user_id = e.actor_user_id and m.cabinet_id = d.cabinet_id
  left join public.documents doc on doc.dossier_id = d.id and doc.id::text = e.detail ->> 'document_id'
  left join public.demandes dem on dem.dossier_id = d.id and dem.id::text = e.detail ->> 'demande_id'
  where d.cabinet_id = (select public.current_cabinet_id())
    and num_nonnulls(p_dossier_id, p_client_id, p_societe_id) = 1
    and (p_dossier_id is null or d.id = p_dossier_id)
    and (p_client_id is null or d.client_id = p_client_id)
    and (p_societe_id is null or d.societe_id = p_societe_id)
    and e.category = 'metier'
    and e.event_type in ('dossier_cree', 'contact_client_autorise', 'contact_client_refuse', 'document_depose', 'document_lu',
      'verification_humaine', 'demande_validee', 'demande_annulee', 'lien_client_cree', 'lien_client_coupe',
      'lien_client_ouvert', 'reponses_recues', 'dossier_affecte')
    and (p_avant is null or (e.created_at, e.id) < (p_avant, p_avant_id))
  order by e.created_at desc, e.id desc
  limit least(greatest(p_limite, 1), 200);
$$;

revoke execute on function
  public.enregistrer_client(uuid, jsonb, timestamptz), public.enregistrer_societe(uuid, jsonb, timestamptz, uuid),
  public.doublons_clients(uuid, text, text), public.doublons_societes(uuid), public.declarer_distinctes(uuid, uuid),
  public.fusionner_clients(uuid, uuid), public.fusionner_societes(uuid, uuid), public.supprimer_fiche(text, uuid),
  public.compter_formalites(text[], text), public.historique_cabinet(uuid, uuid, uuid, timestamptz, uuid, integer)
  from public, anon;
grant execute on function
  public.enregistrer_client(uuid, jsonb, timestamptz), public.enregistrer_societe(uuid, jsonb, timestamptz, uuid),
  public.doublons_clients(uuid, text, text), public.doublons_societes(uuid), public.declarer_distinctes(uuid, uuid),
  public.fusionner_clients(uuid, uuid), public.fusionner_societes(uuid, uuid), public.supprimer_fiche(text, uuid),
  public.compter_formalites(text[], text), public.historique_cabinet(uuid, uuid, uuid, timestamptz, uuid, integer)
  to authenticated;
revoke execute on all functions in schema interne from public, anon, authenticated, service_role;
