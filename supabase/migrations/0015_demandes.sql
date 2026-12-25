-- Phase 3, 2/4 : autorisation de contacter le client, demandes groupées et réponses.
-- Une demande naît toujours de la décision d'une personne de l'équipe. Aucune fonction ne
-- permet au système d'en créer une, et chaque élément retient s'il vient d'une règle provisoire.

-- 1. Autorisation, donnée dossier par dossier. Vide : question jamais posée, donc non.
alter table public.dossiers add column contact_autorise boolean;
grant insert (contact_autorise) on public.dossiers to authenticated;

create function interne.preparer_dossier()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select c.interlocuteur into new.responsable
  from public.cabinets c join public.equipe_legalgo e on e.user_id = c.interlocuteur and e.actif
  where c.id = new.cabinet_id;
  return new;
end;
$$;
create trigger dossiers_preparer
  before insert on public.dossiers
  for each row execute function interne.preparer_dossier();

create function interne.journal_autorisation(p_dossier public.dossiers)
returns void
language sql
security definer
set search_path = ''
as $$
  select interne.journaliser(
    p_dossier.cabinet_id, p_dossier.id, 'utilisateur', 'metier',
    case when p_dossier.contact_autorise then 'contact_client_autorise' else 'contact_client_refuse' end,
    case when p_dossier.contact_autorise
      then 'Le cabinet autorise Légalgo à contacter directement son client.'
      else 'Le cabinet demande que Légalgo passe par lui pour contacter son client.' end,
    null
  );
$$;

create or replace function interne.journal_dossier()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform interne.journaliser(
    new.cabinet_id, new.id, 'utilisateur', 'metier', 'dossier_cree',
    'Dossier ' || new.ref || ' créé pour ' || left(new.client_full_name, 200)
      || coalesce(' (' || left(nullif(trim(new.company_name), ''), 200) || ')', '') || '.',
    jsonb_build_object(
      'formality_type', new.formality_type,
      'client_email', new.client_email,
      'company_name', new.company_name
    )
  );
  if new.contact_autorise is not null then
    perform interne.journal_autorisation(new);
  end if;
  return null;
end;
$$;

-- Seul le cabinet donne ou retire cette autorisation.
create function public.autoriser_contact(p_dossier_id uuid, p_autorise boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.dossiers;
begin
  update public.dossiers set contact_autorise = p_autorise
  where id = p_dossier_id and cabinet_id = public.current_cabinet_id()
    and p_autorise is not null and contact_autorise is distinct from p_autorise
  returning * into v;
  if found then
    perform interne.journal_autorisation(v);
  elsif not exists (
    select 1 from public.dossiers where id = p_dossier_id and cabinet_id = public.current_cabinet_id()
  ) then
    raise exception 'Dossier introuvable.' using errcode = '42501';
  end if;
end;
$$;

-- 2. Demandes et éléments demandés.
create table public.demandes (
  id uuid primary key,
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  destinataire text not null check (destinataire in ('client', 'cabinet')),
  message text check (char_length(message) <= 1000),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  annulee_le timestamptz
);
create index demandes_dossier_id_idx on public.demandes (dossier_id);
create index demandes_cabinet_id_idx on public.demandes (cabinet_id);
create index demandes_created_by_idx on public.demandes (created_by);

create table public.demande_elements (
  id uuid primary key default gen_random_uuid(),
  demande_id uuid not null references public.demandes (id) on delete cascade,
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  genre text not null check (genre in ('document', 'information', 'question')),
  code text not null check (code ~ '^([a-z_]{2,60}|question:[0-9a-f-]{36})$'),
  libelle text not null check (char_length(trim(libelle)) between 1 and 300),
  aide text check (char_length(aide) <= 600),
  regle text check (char_length(regle) <= 80),
  provisoire boolean not null,
  rang smallint not null,
  created_at timestamptz not null default now(),
  constraint demande_elements_unique unique (demande_id, code)
);
create index demande_elements_dossier_id_idx on public.demande_elements (dossier_id);
create index demande_elements_cabinet_id_idx on public.demande_elements (cabinet_id);

-- 3. Réponses : des déclarations, jamais des preuves. Le journal n'en retient pas la valeur.
create table public.informations (
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  code text not null check (code ~ '^([a-z_]{2,60}|question:[0-9a-f-]{36})$'),
  valeur text not null check (char_length(trim(valeur)) between 1 and 2000),
  origine text not null check (origine in ('client', 'cabinet', 'equipe')),
  updated_by uuid references auth.users (id),
  updated_at timestamptz not null default now(),
  primary key (dossier_id, code)
);
create index informations_cabinet_id_idx on public.informations (cabinet_id);
create index informations_updated_by_idx on public.informations (updated_by);

-- 4. Accès du client : un lien par dossier. Seule son empreinte est conservée.
create table public.liens_client (
  id uuid primary key default gen_random_uuid(),
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  empreinte text not null unique,
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  expire_le timestamptz not null default now() + interval '30 days',
  revoque_le timestamptz,
  premier_acces timestamptz,
  dernier_acces timestamptz
);
create index liens_client_dossier_id_idx on public.liens_client (dossier_id);
create index liens_client_cabinet_id_idx on public.liens_client (cabinet_id);
create index liens_client_created_by_idx on public.liens_client (created_by);
create unique index liens_client_un_actif on public.liens_client (dossier_id) where revoque_le is null;

alter table public.demandes enable row level security;
alter table public.demande_elements enable row level security;
alter table public.informations enable row level security;
alter table public.liens_client enable row level security;
revoke all on public.demandes, public.demande_elements, public.informations, public.liens_client from anon, authenticated;
grant select on public.demandes, public.demande_elements, public.informations to authenticated;
grant select (id, dossier_id, cabinet_id, created_at, expire_le, revoque_le, premier_acces, dernier_acces)
  on public.liens_client to authenticated;

create policy demandes_select on public.demandes for select to authenticated
  using (cabinet_id = (select public.current_cabinet_id()) or (select public.est_equipe()) or (select public.is_platform_admin()));
create policy demande_elements_select on public.demande_elements for select to authenticated
  using (cabinet_id = (select public.current_cabinet_id()) or (select public.est_equipe()) or (select public.is_platform_admin()));
create policy informations_select on public.informations for select to authenticated
  using (cabinet_id = (select public.current_cabinet_id()) or (select public.est_equipe()) or (select public.is_platform_admin()));
create policy liens_client_select on public.liens_client for select to authenticated
  using (cabinet_id = (select public.current_cabinet_id()) or (select public.est_equipe()) or (select public.is_platform_admin()));

-- 5. Créer une demande : l'équipe seule. L'identifiant choisi par la page évite tout doublon
--    en cas de double clic ou de réponse perdue.
create function public.creer_demande(p_id uuid, p_dossier_id uuid, p_destinataire text, p_message text, p_elements jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dossier public.dossiers;
  v_nombre integer := jsonb_array_length(p_elements);
  v_provisoires integer;
begin
  if not public.est_equipe() then
    raise exception 'Réservé à l''équipe Légalgo.' using errcode = '42501';
  end if;
  select * into v_dossier from public.dossiers where id = p_dossier_id;
  if not found or v_nombre not between 1 and 40 then
    raise exception 'Demande invalide.' using errcode = '22023';
  end if;
  if p_destinataire = 'client' and v_dossier.contact_autorise is not true then
    raise exception 'Le cabinet n''a pas autorisé Légalgo à contacter son client.' using errcode = 'P0001';
  end if;

  insert into public.demandes (id, dossier_id, cabinet_id, destinataire, message, created_by)
  values (p_id, p_dossier_id, v_dossier.cabinet_id, p_destinataire, nullif(trim(p_message), ''), auth.uid())
  on conflict (id) do nothing;
  if not found then
    return p_id;
  end if;

  insert into public.demande_elements (id, demande_id, dossier_id, cabinet_id, genre, code, libelle, aide, regle, provisoire, rang)
  select e.id, p_id, p_dossier_id, v_dossier.cabinet_id, e.v ->> 'genre',
         case when e.v ->> 'genre' = 'question' then 'question:' || e.id else e.v ->> 'code' end,
         e.v ->> 'libelle', nullif(e.v ->> 'aide', ''), e.v ->> 'regle',
         coalesce((e.v ->> 'provisoire')::boolean, true), e.rang
  from (select gen_random_uuid() id, v, rang from jsonb_array_elements(p_elements) with ordinality t(v, rang)) e;

  select count(*) into v_provisoires from public.demande_elements where demande_id = p_id and provisoire;
  perform interne.journaliser(
    v_dossier.cabinet_id, p_dossier_id, 'utilisateur', 'metier', 'demande_validee',
    'Demande au ' || p_destinataire || ' relue et validée par l''équipe Légalgo : '
      || v_nombre || case when v_nombre > 1 then ' éléments' else ' élément' end
      || case when v_provisoires > 0 then ', dont ' || v_provisoires || ' d''après des règles provisoires' else '' end || '.',
    jsonb_build_object('demande_id', p_id, 'elements',
      (select jsonb_agg(jsonb_build_object('code', code, 'regle', regle, 'provisoire', provisoire) order by rang)
       from public.demande_elements where demande_id = p_id))
  );
  return p_id;
end;
$$;

create function public.annuler_demande(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.demandes;
begin
  if not public.est_equipe() then
    raise exception 'Réservé à l''équipe Légalgo.' using errcode = '42501';
  end if;
  update public.demandes set annulee_le = now() where id = p_id and annulee_le is null returning * into v;
  if found then
    perform interne.journaliser(v.cabinet_id, v.dossier_id, 'utilisateur', 'metier', 'demande_annulee',
      'Demande au ' || v.destinataire || ' annulée.', jsonb_build_object('demande_id', v.id));
  end if;
end;
$$;

-- Le lien n'est rendu qu'une fois. En créer un nouveau coupe le précédent.
create function public.creer_lien_client(p_dossier_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_jeton text := encode(extensions.gen_random_bytes(32), 'hex');
  v_cabinet uuid;
begin
  if not public.est_equipe() then
    raise exception 'Réservé à l''équipe Légalgo.' using errcode = '42501';
  end if;
  select cabinet_id into v_cabinet from public.dossiers where id = p_dossier_id and contact_autorise for update;
  if not found then
    raise exception 'Le cabinet n''a pas autorisé Légalgo à contacter son client.' using errcode = 'P0001';
  end if;
  update public.liens_client set revoque_le = now() where dossier_id = p_dossier_id and revoque_le is null;
  insert into public.liens_client (dossier_id, cabinet_id, empreinte, created_by)
  values (p_dossier_id, v_cabinet, interne.empreinte(v_jeton), auth.uid());
  perform interne.journaliser(v_cabinet, p_dossier_id, 'utilisateur', 'metier', 'lien_client_cree',
    'Lien sécurisé créé pour le client. Tout lien précédent ne fonctionne plus.', null);
  return v_jeton;
end;
$$;

create function public.revoquer_lien_client(p_dossier_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cabinet uuid;
begin
  if not public.est_equipe() then
    raise exception 'Réservé à l''équipe Légalgo.' using errcode = '42501';
  end if;
  update public.liens_client set revoque_le = now() where dossier_id = p_dossier_id and revoque_le is null
  returning cabinet_id into v_cabinet;
  if found then
    perform interne.journaliser(v_cabinet, p_dossier_id, 'utilisateur', 'metier', 'lien_client_coupe',
      'Lien du client désactivé.', null);
  end if;
end;
$$;

-- 6. Enregistrer des réponses. `p_destinataire` limite aux questions qui lui ont été posées.
create function interne.enregistrer_reponses(p_dossier_id uuid, p_destinataire text, p_reponses jsonb, p_origine text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cabinet uuid;
  v_codes text[];
begin
  select cabinet_id into v_cabinet from public.dossiers where id = p_dossier_id;
  if v_cabinet is null or jsonb_typeof(p_reponses) is distinct from 'object'
    or (select count(*) from jsonb_object_keys(p_reponses)) not between 1 and 60 then
    raise exception 'Réponse invalide.' using errcode = '22023';
  end if;
  if p_destinataire is not null and exists (
    select 1 from jsonb_object_keys(p_reponses) k
    where not exists (
      select 1 from public.demande_elements e join public.demandes d on d.id = e.demande_id
      where e.dossier_id = p_dossier_id and e.code = k and e.genre <> 'document'
        and d.destinataire = p_destinataire and d.annulee_le is null
    )
  ) then
    raise exception 'Réponse à une question qui n''a pas été posée.' using errcode = '42501';
  end if;

  -- Une réponse identique renvoyée deux fois ne crée ni modification ni événement.
  with ecrites as (
    insert into public.informations as i (dossier_id, cabinet_id, code, valeur, origine, updated_by)
    select p_dossier_id, v_cabinet, r.key, trim(r.value), p_origine, auth.uid() from jsonb_each_text(p_reponses) r
    on conflict (dossier_id, code) do update
      set valeur = excluded.valeur, origine = excluded.origine, updated_by = excluded.updated_by, updated_at = now()
      where i.valeur is distinct from excluded.valeur or i.origine <> excluded.origine
        or exists (
          select 1 from public.demande_elements e
          where e.dossier_id = i.dossier_id and e.code = i.code and e.created_at > i.updated_at
        )
    returning code
  )
  select array_agg(code) into v_codes from ecrites;

  if v_codes is not null then
    perform interne.journaliser(v_cabinet, p_dossier_id, 'utilisateur', 'metier', 'reponses_recues',
      case cardinality(v_codes) when 1 then 'Une information renseignée ' else cardinality(v_codes) || ' informations renseignées ' end
        || interne.par(v_cabinet) || '.',
      jsonb_build_object('informations', to_jsonb(v_codes)));
  end if;
  return coalesce(cardinality(v_codes), 0);
end;
$$;

-- Le cabinet répond aux questions qu'on lui a posées ; l'équipe peut renseigner toute information.
create function public.renseigner(p_dossier_id uuid, p_reponses jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.est_equipe() then
    return interne.enregistrer_reponses(p_dossier_id, null, p_reponses, 'equipe');
  elsif exists (select 1 from public.dossiers where id = p_dossier_id and cabinet_id = public.current_cabinet_id()) then
    return interne.enregistrer_reponses(p_dossier_id, 'cabinet', p_reponses, 'cabinet');
  end if;
  raise exception 'Dossier introuvable.' using errcode = '42501';
end;
$$;

-- 7. Documents : qui a déposé, et en réponse à quoi. Constaté par la base.
alter table public.documents
  alter column uploaded_by drop not null,
  add column origine text not null default 'cabinet' check (origine in ('cabinet', 'equipe', 'client')),
  add column element_id uuid references public.demande_elements (id) on delete set null;
create index documents_element_id_idx on public.documents (element_id);
grant insert (element_id) on public.documents to authenticated;

create or replace function interne.fiabiliser_document()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_proprietaire text;
  v_meta jsonb;
begin
  select owner_id, metadata into v_proprietaire, v_meta
  from storage.objects where bucket_id = 'documents' and name = new.storage_path;
  if not found or (auth.uid() is not null and v_proprietaire is distinct from auth.uid()::text)
    or coalesce((v_meta ->> 'size')::bigint, 0) <= 0 then
    raise exception 'Fichier non reçu.' using errcode = '42501';
  end if;
  new.origine := interne.role_acteur(new.cabinet_id);
  if new.element_id is not null and not exists (
    select 1 from public.demande_elements e join public.demandes d on d.id = e.demande_id
    where e.id = new.element_id and e.dossier_id = new.dossier_id and e.genre = 'document'
      and d.annulee_le is null and (new.origine = 'equipe' or d.destinataire = new.origine)
  ) then
    raise exception 'Document non demandé.' using errcode = '42501';
  end if;
  new.size_bytes := (v_meta ->> 'size')::bigint;
  new.content_type := v_meta ->> 'mimetype';
  new.original_filename := left(new.original_filename, 255);
  new.created_at := now();
  return new;
end;
$$;

alter policy documents_insert on public.documents
  with check (
    (cabinet_id = (select public.current_cabinet_id()) or (select public.est_equipe()))
    and uploaded_by = (select auth.uid())
    and split_part(storage_path, '/', 1) = cabinet_id::text
    and split_part(storage_path, '/', 2) = dossier_id::text
    and exists (
      select 1 from public.dossiers d
      where d.id = documents.dossier_id and d.cabinet_id = documents.cabinet_id
    )
  );

create or replace function interne.journal_document()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doublon boolean;
  v_demande text;
begin
  if tg_op = 'INSERT' then
    select exists (
      select 1 from public.documents d
      where d.dossier_id = new.dossier_id and d.original_filename = new.original_filename and d.id <> new.id
    ) into v_doublon;
    select libelle into v_demande from public.demande_elements where id = new.element_id;
    perform interne.journaliser(
      new.cabinet_id, new.dossier_id, 'utilisateur', 'metier', 'document_depose',
      'Document « ' || new.original_filename || ' » déposé ' || interne.par(new.cabinet_id)
        || coalesce(', en réponse à « ' || v_demande || ' »', '')
        || case when v_doublon then ' (un fichier du même nom existait déjà sur ce dossier)' else '' end || '.',
      jsonb_build_object(
        'document_id', new.id,
        'element_id', new.element_id,
        'filename', new.original_filename,
        'size_bytes', new.size_bytes,
        'content_type', new.content_type,
        'duplicate', v_doublon
      )
    );
  else
    perform interne.journaliser(
      new.cabinet_id, new.dossier_id, 'utilisateur', 'metier', 'document_type_corrige',
      case when new.manual_type is null
        then 'Classement manuel du document « ' || new.original_filename || ' » annulé '
        else 'Document « ' || new.original_filename || ' » classé '
      end || interne.par(new.cabinet_id) || '.',
      jsonb_build_object('document_id', new.id, 'type', new.manual_type)
    );
  end if;
  return null;
end;
$$;

create or replace function interne.journal_verification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.verifications := case when tg_op = 'DELETE' then old else new end;
  v_genre text := split_part(v.cible, ':', 1);
  v_par text := interne.par(v.cabinet_id);
begin
  -- La valeur saisie n'est jamais recopiée ; seul un oui ou un non l'est.
  perform interne.journaliser(
    v.cabinet_id, v.dossier_id, 'utilisateur', 'metier',
    case when tg_op = 'DELETE' then 'verification_annulee' else 'verification_humaine' end,
    case
      when tg_op = 'DELETE' then 'Une réponse a été annulée ' || v_par || '.'
      when v_genre = 'champ' then 'Information renseignée ' || v_par || '.'
      when v_genre = 'signature' then 'Signature constatée ' || v_par || ' : ' || v.valeur || '.'
      when v_genre = 'condition' then 'Question tranchée ' || v_par || ' : ' || v.valeur || '.'
      else 'Point vérifié ' || v_par || '.'
    end,
    jsonb_build_object('document_id', v.document_id, 'cible', v.cible)
  );
  return null;
end;
$$;

revoke execute on function public.autoriser_contact(uuid, boolean) from public, anon;
revoke execute on function public.creer_demande(uuid, uuid, text, text, jsonb) from public, anon;
revoke execute on function public.annuler_demande(uuid) from public, anon;
revoke execute on function public.creer_lien_client(uuid) from public, anon;
revoke execute on function public.revoquer_lien_client(uuid) from public, anon;
revoke execute on function public.renseigner(uuid, jsonb) from public, anon;
grant execute on function public.autoriser_contact(uuid, boolean) to authenticated;
grant execute on function public.creer_demande(uuid, uuid, text, text, jsonb) to authenticated;
grant execute on function public.annuler_demande(uuid) to authenticated;
grant execute on function public.creer_lien_client(uuid) to authenticated;
grant execute on function public.revoquer_lien_client(uuid) to authenticated;
grant execute on function public.renseigner(uuid, jsonb) to authenticated;
