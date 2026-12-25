-- Phase 3, 1/4 : l'équipe Légalgo, distincte des administrateurs techniques, et l'accès
-- sur invitation.
--
--   Équipe opérationnelle : traite les dossiers de tous les cabinets. Ni journal, ni règles.
--   Administration        : journal, règles, composition de l'équipe. Ni fichiers, ni décisions.
--   Cabinet               : confie, suit, répond quand on le lui demande.

-- 1. Équipe.
create table public.equipe_legalgo (
  user_id uuid primary key references auth.users (id) on delete cascade,
  nom text not null check (char_length(trim(nom)) between 1 and 120),
  actif boolean not null default true,
  created_at timestamptz not null default now()
);

create function public.est_equipe()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.equipe_legalgo where user_id = auth.uid() and actif);
$$;
revoke execute on function public.est_equipe() from public, anon;
grant execute on function public.est_equipe() to authenticated;

-- Chaque cabinet a un interlocuteur ; chaque dossier, un responsable.
alter table public.cabinets add column interlocuteur uuid references public.equipe_legalgo (user_id) on delete set null;
alter table public.dossiers add column responsable uuid references public.equipe_legalgo (user_id) on delete set null;
alter table public.cabinet_members add column nom text check (char_length(nom) <= 120);
create index cabinets_interlocuteur_idx on public.cabinets (interlocuteur);
create index dossiers_responsable_idx on public.dossiers (responsable);

alter table public.equipe_legalgo enable row level security;
revoke all on public.equipe_legalgo from anon, authenticated;
grant select on public.equipe_legalgo to authenticated;
-- Un cabinet ne voit que son interlocuteur.
create policy equipe_legalgo_select on public.equipe_legalgo
  for select to authenticated
  using (
    (select public.est_equipe())
    or (select public.is_platform_admin())
    or exists (
      select 1 from public.cabinets c
      where c.id = (select public.current_cabinet_id()) and c.interlocuteur = equipe_legalgo.user_id
    )
  );

-- 2. Qui agit ? Une seule réponse, donnée par la base. « legalgo.role » n'est posé que par
--    nos propres fonctions, le temps d'une transaction, quand personne n'est connecté.
create function interne.role_acteur(p_cabinet_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when auth.uid() is null then coalesce(nullif(current_setting('legalgo.role', true), ''), 'systeme')
    when exists (
      select 1 from public.cabinet_members where user_id = auth.uid() and cabinet_id = p_cabinet_id
    ) then 'cabinet'
    when public.est_equipe() then 'equipe'
    when public.is_platform_admin() then 'administration'
    else 'utilisateur'
  end;
$$;

create function interne.par(p_cabinet_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case interne.role_acteur(p_cabinet_id)
    when 'cabinet' then 'par le cabinet'
    when 'equipe' then 'par l''équipe Légalgo'
    when 'administration' then 'par l''administration'
    when 'client' then 'par le client'
    else 'par Légalgo'
  end;
$$;

-- Le journal retient le rôle. Un événement d'équipe ne concerne aucun cabinet.
alter table public.dossier_events add column actor_role text
  check (actor_role in ('cabinet', 'equipe', 'administration', 'client', 'systeme', 'utilisateur'));
alter table public.dossier_events alter column cabinet_id drop not null;

create or replace function interne.sceller_evenement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.id := gen_random_uuid();
  new.created_at := now();
  new.actor_user_id := auth.uid();
  -- « systeme » avec un utilisateur : action de Légalgo, à la demande de cette personne.
  new.actor_role := case when new.actor_type = 'systeme' then 'systeme' else interne.role_acteur(new.cabinet_id) end;
  new.actor_type := case when new.actor_role = 'systeme' then 'systeme' else 'utilisateur' end;
  return new;
end;
$$;

-- 3. Invitations. Seule l'empreinte du lien est conservée.
create function interne.empreinte(p_jeton text)
returns text
language sql
immutable
set search_path = ''
as $$
  select encode(sha256(convert_to(p_jeton, 'UTF8')), 'hex');
$$;

create table public.invitations (
  id uuid primary key default gen_random_uuid(),
  type text not null check (type in ('cabinet', 'equipe')),
  email text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  empreinte text not null unique,
  cabinet_nom text check (char_length(trim(cabinet_nom)) between 1 and 200),
  invite_par uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  expire_le timestamptz not null default now() + interval '14 days',
  acceptee_le timestamptz,
  acceptee_par uuid references auth.users (id),
  revoquee_le timestamptz,
  -- Le cabinet créé en acceptant.
  cabinet_id uuid references public.cabinets (id) on delete cascade,
  constraint invitations_cabinet check ((type = 'cabinet') = (cabinet_nom is not null))
);
create index invitations_cabinet_id_idx on public.invitations (cabinet_id);
create index invitations_invite_par_idx on public.invitations (invite_par);
create index invitations_acceptee_par_idx on public.invitations (acceptee_par);

alter table public.invitations enable row level security;
revoke all on public.invitations from anon, authenticated;
grant select (id, type, email, cabinet_id, cabinet_nom, invite_par, created_at, expire_le, acceptee_le, revoquee_le)
  on public.invitations to authenticated;
create policy invitations_select on public.invitations
  for select to authenticated
  using (
    (type = 'cabinet' and (select public.est_equipe()))
    or (type = 'equipe' and (select public.is_platform_admin()))
  );

-- L'équipe invite les cabinets ; l'administration compose l'équipe. Le lien n'est rendu qu'une fois.
create function public.inviter(p_type text, p_email text, p_cabinet_nom text default null)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_jeton text := encode(extensions.gen_random_bytes(32), 'hex');
  v_email text := lower(trim(p_email));
  v_nom text := nullif(trim(p_cabinet_nom), '');
begin
  if not coalesce(case p_type when 'cabinet' then public.est_equipe() when 'equipe' then public.is_platform_admin() end, false) then
    raise exception 'Invitation non autorisée.' using errcode = '42501';
  end if;
  if exists (select 1 from auth.users where lower(email) = v_email) then
    raise exception 'Un compte existe déjà avec cette adresse.' using errcode = '23505';
  end if;

  -- Une nouvelle invitation remplace la précédente.
  update public.invitations set revoquee_le = now()
  where email = v_email and acceptee_le is null and revoquee_le is null;
  insert into public.invitations (type, email, empreinte, cabinet_nom, invite_par)
  values (p_type, v_email, interne.empreinte(v_jeton), case when p_type = 'cabinet' then v_nom end, auth.uid());
  perform interne.journaliser(
    null, null, 'utilisateur', 'systeme', 'invitation_creee',
    case when p_type = 'cabinet' then 'Invitation créée pour le cabinet « ' || v_nom || ' ».'
      else 'Invitation créée pour un membre de l''équipe Légalgo.' end,
    jsonb_build_object('type', p_type, 'email', v_email)
  );
  return v_jeton;
end;
$$;

create function public.revoquer_invitation(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.invitations;
begin
  select * into v from public.invitations where id = p_id;
  if not coalesce(case v.type when 'cabinet' then public.est_equipe() when 'equipe' then public.is_platform_admin() end, false) then
    raise exception 'Invitation introuvable.' using errcode = '42501';
  end if;
  update public.invitations set revoquee_le = now() where id = p_id and acceptee_le is null and revoquee_le is null;
  if found then
    perform interne.journaliser(v.cabinet_id, null, 'utilisateur', 'systeme', 'invitation_revoquee',
      'Invitation annulée.', jsonb_build_object('type', v.type, 'email', v.email));
  end if;
end;
$$;

create function interne.invitation_valable(p_jeton text)
returns public.invitations
language sql
stable
security definer
set search_path = ''
as $$
  select i from public.invitations i
  where empreinte = interne.empreinte(p_jeton) and acceptee_le is null and revoquee_le is null and expire_le > now();
$$;

create function public.lire_invitation(p_jeton text)
returns table (type text, email text, cabinet text)
language sql
stable
security definer
set search_path = ''
as $$
  select i.type, i.email, i.cabinet_nom from interne.invitation_valable(p_jeton) i where i.id is not null;
$$;

revoke execute on function public.inviter(text, text, text) from public, anon;
revoke execute on function public.revoquer_invitation(uuid) from public, anon;
revoke execute on function public.lire_invitation(text) from public;
grant execute on function public.inviter(text, text, text) to authenticated;
grant execute on function public.revoquer_invitation(uuid) to authenticated;
grant execute on function public.lire_invitation(text) to anon, authenticated;

-- 4. Aucun compte sans invitation : la règle est dans la base, l'API d'inscription étant publique.
--    Le lien remis par notre équipe tient lieu de confirmation de l'adresse.
create function interne.exiger_invitation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.invitations := interne.invitation_valable(new.raw_user_meta_data ->> 'invitation');
begin
  if v.id is null or v.email <> lower(new.email) then
    raise exception 'Invitation requise.' using errcode = '42501';
  end if;
  new.email_confirmed_at := now();
  new.raw_user_meta_data := (new.raw_user_meta_data - 'invitation') || jsonb_build_object('invitation_id', v.id);
  return new;
end;
$$;

create function interne.accepter_invitation()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.invitations;
  v_cabinet uuid;
  v_nom text := left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), new.email), 120);
begin
  -- Une invitation ne sert qu'une fois, même si deux demandes arrivent ensemble.
  update public.invitations set acceptee_le = now(), acceptee_par = new.id
  where id = (new.raw_user_meta_data ->> 'invitation_id')::uuid and acceptee_le is null and revoquee_le is null
  returning * into v;
  if v.id is null then
    raise exception 'Invitation requise.' using errcode = '42501';
  end if;

  if v.type = 'equipe' then
    perform set_config('legalgo.role', 'equipe', true);
    insert into public.equipe_legalgo (user_id, nom) values (new.id, v_nom);
    perform interne.journaliser(null, null, 'utilisateur', 'systeme', 'equipe_rejointe',
      v_nom || ' a rejoint l''équipe Légalgo.', jsonb_build_object('user_id', new.id));
  else
    perform set_config('legalgo.role', 'cabinet', true);
    insert into public.cabinets (name, created_by, interlocuteur)
    values (v.cabinet_nom, new.id, (select user_id from public.equipe_legalgo where user_id = v.invite_par and actif))
    returning id into v_cabinet;
    update public.invitations set cabinet_id = v_cabinet where id = v.id;
    insert into public.cabinet_members (cabinet_id, user_id, role, nom) values (v_cabinet, new.id, 'admin', v_nom);
    perform interne.journaliser(v_cabinet, null, 'utilisateur', 'systeme', 'cabinet_cree',
      'Le cabinet « ' || v.cabinet_nom || ' » a accepté son invitation.',
      jsonb_build_object('cabinet_id', v_cabinet, 'user_id', new.id));
  end if;
  return null;
end;
$$;

create trigger legalgo_invitation_requise
  before insert on auth.users
  for each row execute function interne.exiger_invitation();
create trigger legalgo_invitation_acceptee
  after insert on auth.users
  for each row execute function interne.accepter_invitation();

drop function public.bootstrap_cabinet(text);

-- 5. L'administration peut retirer ou rétablir l'accès d'un membre, à effet immédiat.
create function public.activer_membre_equipe(p_user_id uuid, p_actif boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nom text;
begin
  if not public.is_platform_admin() then
    raise exception 'Réservé à l''administration.' using errcode = '42501';
  end if;
  update public.equipe_legalgo set actif = p_actif where user_id = p_user_id and actif <> p_actif returning nom into v_nom;
  if found then
    perform interne.journaliser(null, null, 'utilisateur', 'systeme',
      case when p_actif then 'equipe_acces_retabli' else 'equipe_acces_retire' end,
      case when p_actif then 'Accès rétabli pour ' else 'Accès retiré à ' end || v_nom || '.',
      jsonb_build_object('user_id', p_user_id));
  end if;
end;
$$;

create function public.affecter_interlocuteur(p_cabinet_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nom text;
begin
  if not public.est_equipe() then
    raise exception 'Réservé à l''équipe Légalgo.' using errcode = '42501';
  end if;
  select nom into v_nom from public.equipe_legalgo where user_id = p_user_id and actif;
  if not found then
    raise exception 'Membre introuvable.' using errcode = '22023';
  end if;
  update public.cabinets set interlocuteur = p_user_id
  where id = p_cabinet_id and interlocuteur is distinct from p_user_id;
  if found then
    perform interne.journaliser(p_cabinet_id, null, 'utilisateur', 'metier', 'interlocuteur_designe',
      v_nom || ' devient l''interlocuteur du cabinet.', jsonb_build_object('user_id', p_user_id));
  end if;
end;
$$;

create function public.affecter_dossier(p_dossier_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_nom text;
  v_cabinet uuid;
begin
  if not public.est_equipe() then
    raise exception 'Réservé à l''équipe Légalgo.' using errcode = '42501';
  end if;
  select nom into v_nom from public.equipe_legalgo where user_id = p_user_id and actif;
  if not found then
    raise exception 'Membre introuvable.' using errcode = '22023';
  end if;
  update public.dossiers set responsable = p_user_id
  where id = p_dossier_id and responsable is distinct from p_user_id returning cabinet_id into v_cabinet;
  if found then
    perform interne.journaliser(v_cabinet, p_dossier_id, 'utilisateur', 'metier', 'dossier_affecte',
      'Dossier confié à ' || v_nom || '.', jsonb_build_object('user_id', p_user_id));
  end if;
end;
$$;

revoke execute on function public.activer_membre_equipe(uuid, boolean) from public, anon;
revoke execute on function public.affecter_interlocuteur(uuid, uuid) from public, anon;
revoke execute on function public.affecter_dossier(uuid, uuid) from public, anon;
grant execute on function public.activer_membre_equipe(uuid, boolean) to authenticated;
grant execute on function public.affecter_interlocuteur(uuid, uuid) to authenticated;
grant execute on function public.affecter_dossier(uuid, uuid) to authenticated;

-- 6. Lecture : l'équipe voit tous les dossiers.
alter policy cabinets_select on public.cabinets
  using (id = (select public.current_cabinet_id()) or (select public.est_equipe()) or (select public.is_platform_admin()));
alter policy cabinet_members_select on public.cabinet_members
  using (cabinet_id = (select public.current_cabinet_id()) or (select public.est_equipe()) or (select public.is_platform_admin()));
alter policy dossiers_select on public.dossiers
  using (cabinet_id = (select public.current_cabinet_id()) or (select public.est_equipe()) or (select public.is_platform_admin()));
alter policy documents_select on public.documents
  using (cabinet_id = (select public.current_cabinet_id()) or (select public.est_equipe()) or (select public.is_platform_admin()));
alter policy document_analyses_select on public.document_analyses
  using (cabinet_id = (select public.current_cabinet_id()) or (select public.est_equipe()) or (select public.is_platform_admin()));
alter policy verifications_select on public.verifications
  using (cabinet_id = (select public.current_cabinet_id()) or (select public.est_equipe()) or (select public.is_platform_admin()));

-- 7. Décisions : les doutes, les contradictions et le classement reviennent à l'équipe seule.
drop policy documents_update_type on public.documents;
create policy documents_update_type on public.documents
  for update to authenticated
  using ((select public.est_equipe()))
  with check ((select public.est_equipe()));

alter policy verifications_insert on public.verifications
  with check (
    (select public.est_equipe())
    and created_by = (select auth.uid())
    and exists (
      select 1 from public.dossiers d
      where d.id = verifications.dossier_id and d.cabinet_id = verifications.cabinet_id
    )
    and (document_id is null or exists (
      select 1 from public.documents doc
      where doc.id = verifications.document_id and doc.dossier_id = verifications.dossier_id
    ))
  );
alter policy verifications_update on public.verifications
  using ((select public.est_equipe()))
  with check (
    (select public.est_equipe())
    and created_by = (select auth.uid())
    and exists (
      select 1 from public.dossiers d
      where d.id = verifications.dossier_id and d.cabinet_id = verifications.cabinet_id
    )
    and (document_id is null or exists (
      select 1 from public.documents doc
      where doc.id = verifications.document_id and doc.dossier_id = verifications.dossier_id
    ))
  );
alter policy verifications_delete on public.verifications using ((select public.est_equipe()));

-- 8. Fichiers : le cabinet et l'équipe. L'administration technique ne les ouvre plus.
alter policy documents_storage_select on storage.objects
  using (
    bucket_id = 'documents'
    and ((storage.foldername(name))[1] = (select public.current_cabinet_id())::text or (select public.est_equipe()))
  );
alter policy documents_storage_insert on storage.objects
  with check (
    bucket_id = 'documents'
    and exists (
      select 1 from public.dossiers d
      where d.id::text = (storage.foldername(objects.name))[2]
        and d.cabinet_id::text = (storage.foldername(objects.name))[1]
        and (d.cabinet_id = (select public.current_cabinet_id()) or (select public.est_equipe()))
    )
  );
alter policy documents_storage_delete on storage.objects
  using (
    bucket_id = 'documents'
    and owner_id = (select auth.uid())::text
    and ((storage.foldername(name))[1] = (select public.current_cabinet_id())::text or (select public.est_equipe()))
    and not exists (select 1 from public.documents d where d.storage_path = objects.name)
  );
alter policy signalements_envoi_insert on public.signalements_envoi
  with check (
    (cabinet_id = (select public.current_cabinet_id()) or (select public.est_equipe()))
    and user_id = (select auth.uid())
    and exists (
      select 1 from public.dossiers d
      where d.id = signalements_envoi.dossier_id and d.cabinet_id = signalements_envoi.cabinet_id
    )
  );
