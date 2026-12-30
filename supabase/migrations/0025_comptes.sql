-- 0025 : plusieurs collaborateurs par cabinet, et le mot de passe oublié.
-- Dans un cabinet, un responsable (role 'admin') invite, change les rôles et retire un accès. Un collaborateur
-- (role 'agent') travaille sur les mêmes formalités, sans gérer les accès. Retour : supabase/retour/avant_0025.sql.

-- 1. Un accès retiré se ferme aussitôt : toutes les règles de lecture et d'écriture passent par ces deux fonctions.
alter table public.cabinet_members add column actif boolean not null default true;

create or replace function public.current_cabinet_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select cabinet_id from public.cabinet_members where user_id = auth.uid() and actif limit 1;
$$;

create or replace function public.is_cabinet_member(target_cabinet_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.cabinet_members where user_id = auth.uid() and cabinet_id = target_cabinet_id and actif);
$$;

create function public.est_responsable_cabinet()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.cabinet_members where user_id = auth.uid() and role = 'admin' and actif);
$$;

-- À qui écrire : la personne choisie, puis celle qui a confié la formalité, puis un responsable. Jamais un accès retiré.
create or replace function interne.collaborateur(p_dossier public.dossiers, out user_id uuid, out nom text, out email text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, m.nom, u.email::text
  from public.cabinet_members m join auth.users u on u.id = m.user_id
  where m.cabinet_id = p_dossier.cabinet_id and m.actif and (m.user_id in (p_dossier.collaborateur, p_dossier.created_by) or m.role = 'admin')
  order by m.user_id = p_dossier.collaborateur desc nulls last, m.user_id = p_dossier.created_by desc nulls last, m.created_at
  limit 1;
$$;

create or replace function public.collaborateurs(p_dossier_id uuid)
returns table (user_id uuid, nom text, choisi boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, coalesce(m.nom, 'Collaborateur'), m.user_id = (interne.collaborateur(d)).user_id
  from public.dossiers d join public.cabinet_members m on m.cabinet_id = d.cabinet_id and m.actif
  where d.id = p_dossier_id and (d.cabinet_id = public.current_cabinet_id() or public.est_equipe())
  order by 2;
$$;

create or replace function public.designer_collaborateur(p_dossier_id uuid, p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  d public.dossiers;
begin
  select * into d from public.dossiers where id = p_dossier_id and (cabinet_id = public.current_cabinet_id() or public.est_equipe()) for update;
  if not found or not exists (select 1 from public.cabinet_members where cabinet_id = d.cabinet_id and user_id = p_user_id and actif) then
    raise exception 'Collaborateur introuvable.' using errcode = '42501';
  end if;
  if (interne.collaborateur(d)).user_id = p_user_id then
    return;
  end if;
  update public.dossiers set collaborateur = p_user_id where id = d.id;
  perform interne.journaliser(d.cabinet_id, d.id, 'utilisateur', 'metier', 'collaborateur_designe', 'Le cabinet a un nouveau destinataire pour cette formalité.', null);
  -- Un message resté sans destinataire, ou refusé, part vers la nouvelle personne.
  if exists (select 1 from public.alertes_courrier where dossier_id = d.id and destinataire = 'cabinet' and genre in ('destinataire_absent', 'adresse_refusee') and reglee_le is null) then
    perform interne.renvoyer(d.id, 'cabinet', false);
  end if;
end;
$$;

-- 2. Inviter un collaborateur : même lien à usage unique que pour un cabinet, mais dans le cabinet de celui qui invite.
alter table public.invitations add column role text check (role in ('admin', 'agent'));
alter table public.invitations drop constraint invitations_type_check;
alter table public.invitations add constraint invitations_type_check check (type in ('cabinet', 'equipe', 'collaborateur'));
alter table public.invitations add constraint invitations_collaborateur
  check ((type = 'collaborateur') = (role is not null) and (type <> 'collaborateur' or cabinet_id is not null));
grant select (role) on public.invitations to authenticated;
alter policy invitations_select on public.invitations
  using (
    (type = 'cabinet' and (select public.est_equipe()))
    or (type = 'equipe' and (select public.is_platform_admin()))
    or (type = 'collaborateur' and cabinet_id = (select public.current_cabinet_id()) and (select public.est_responsable_cabinet()))
  );

create function public.inviter_collaborateur(p_email text, p_role text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_jeton text := encode(extensions.gen_random_bytes(32), 'hex');
  v_email text := lower(trim(p_email));
  v_cabinet uuid := public.current_cabinet_id();
begin
  if not public.est_responsable_cabinet() then
    raise exception 'Réservé aux responsables du cabinet.' using errcode = '42501';
  end if;
  if exists (select 1 from auth.users where lower(email) = v_email)
    -- Une invitation faite ailleurs pour cette adresse n'est pas à nous : ni l'annuler, ni dire d'où elle vient.
    or exists (select 1 from public.invitations where email = v_email and acceptee_le is null and revoquee_le is null and expire_le > now()
      and (type <> 'collaborateur' or cabinet_id is distinct from v_cabinet)) then
    raise exception 'Cette adresse ne peut pas être invitée.' using errcode = '23505';
  end if;
  if (select count(*) from public.invitations where cabinet_id = v_cabinet and type = 'collaborateur' and created_at > now() - interval '1 day') >= 30 then
    raise exception 'Trop d''invitations aujourd''hui. Réessayez demain.' using errcode = 'P0001';
  end if;
  update public.invitations set revoquee_le = now() where email = v_email and acceptee_le is null and revoquee_le is null;
  insert into public.invitations (type, email, empreinte, invite_par, cabinet_id, role)
  values ('collaborateur', v_email, interne.empreinte(v_jeton), auth.uid(), v_cabinet, p_role);
  perform interne.journaliser(v_cabinet, null, 'utilisateur', 'systeme', 'invitation_creee',
    'Invitation créée pour un collaborateur du cabinet.', jsonb_build_object('type', 'collaborateur', 'email', v_email, 'role', p_role));
  return v_jeton;
end;
$$;

create or replace function public.revoquer_invitation(p_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.invitations;
begin
  select * into v from public.invitations where id = p_id;
  if not coalesce(case v.type when 'cabinet' then public.est_equipe() when 'equipe' then public.is_platform_admin()
    when 'collaborateur' then v.cabinet_id = public.current_cabinet_id() and public.est_responsable_cabinet() end, false) then
    raise exception 'Invitation introuvable.' using errcode = '42501';
  end if;
  update public.invitations set revoquee_le = now() where id = p_id and acceptee_le is null and revoquee_le is null;
  if found then
    perform interne.journaliser(v.cabinet_id, null, 'utilisateur', 'systeme', 'invitation_revoquee',
      'Invitation annulée.', jsonb_build_object('type', v.type, 'email', v.email));
  end if;
end;
$$;

create or replace function public.lire_invitation(p_jeton text)
returns table (type text, email text, cabinet text)
language sql
stable
security definer
set search_path = ''
as $$
  select i.type, i.email, coalesce(i.cabinet_nom, (select name from public.cabinets where id = i.cabinet_id))
  from interne.invitation_valable(p_jeton) i where i.id is not null;
$$;

create or replace function interne.accepter_invitation()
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
  elsif v.type = 'collaborateur' then
    -- La personne qui a invité doit encore en avoir le droit.
    if not exists (select 1 from public.cabinet_members where user_id = v.invite_par and cabinet_id = v.cabinet_id and role = 'admin' and actif) then
      raise exception 'Invitation requise.' using errcode = '42501';
    end if;
    perform set_config('legalgo.role', 'cabinet', true);
    insert into public.cabinet_members (cabinet_id, user_id, role, nom) values (v.cabinet_id, new.id, v.role, v_nom);
    perform interne.journaliser(v.cabinet_id, null, 'utilisateur', 'systeme', 'collaborateur_rejoint',
      'Un collaborateur a rejoint le cabinet.', jsonb_build_object('user_id', new.id, 'role', v.role));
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

-- 3. Changer un rôle, retirer ou rendre un accès. Un responsable ne touche pas au sien : il en reste donc toujours un.
create function public.modifier_collaborateur(p_user_id uuid, p_role text, p_actif boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cabinet uuid := public.current_cabinet_id();
  avant public.cabinet_members;
begin
  if not public.est_responsable_cabinet() then
    raise exception 'Réservé aux responsables du cabinet.' using errcode = '42501';
  end if;
  if p_user_id = auth.uid() then
    raise exception 'Demandez à un autre responsable de changer votre accès.' using errcode = 'P0001';
  end if;
  -- Un changement à la fois par cabinet : deux responsables ne peuvent pas se retirer l'un l'autre ensemble.
  perform 1 from public.cabinets where id = v_cabinet for update;
  if not public.est_responsable_cabinet() then
    raise exception 'Réservé aux responsables du cabinet.' using errcode = '42501';
  end if;
  select * into avant from public.cabinet_members where user_id = p_user_id and cabinet_id = v_cabinet for update;
  if not found then
    raise exception 'Collaborateur introuvable.' using errcode = '42501';
  end if;
  if avant.role = p_role and avant.actif = p_actif then
    return;
  end if;
  update public.cabinet_members set role = p_role, actif = p_actif where id = avant.id;
  if avant.actif and not p_actif then
    -- Ses messages prêts à partir vont à la personne qui agit. Ses connexions ouvertes sont fermées.
    update public.communications set user_id = auth.uid() where user_id = p_user_id and cabinet_id = v_cabinet and etat = 'preparee';
    delete from auth.sessions where user_id = p_user_id;
  end if;
  perform interne.journaliser(v_cabinet, null, 'utilisateur', 'systeme',
    case when avant.actif <> p_actif then case when p_actif then 'collaborateur_retabli' else 'collaborateur_retire' end else 'collaborateur_role' end,
    case when avant.actif <> p_actif then case when p_actif then 'Accès rétabli pour un collaborateur du cabinet.' else 'Accès retiré à un collaborateur du cabinet.' end
      else 'Le rôle d''un collaborateur du cabinet a changé.' end,
    jsonb_build_object('user_id', p_user_id, 'role', p_role, 'actif', p_actif));
end;
$$;

revoke execute on function public.est_responsable_cabinet() from public, anon;
revoke execute on function public.inviter_collaborateur(text, text) from public, anon;
revoke execute on function public.modifier_collaborateur(uuid, text, boolean) from public, anon;
grant execute on function public.est_responsable_cabinet() to authenticated;
grant execute on function public.inviter_collaborateur(text, text) to authenticated;
grant execute on function public.modifier_collaborateur(uuid, text, boolean) to authenticated;

-- 4. Mot de passe oublié. La page répond toujours la même chose : elle ne dit jamais si une adresse a un compte.
--    La base note la demande ; la fonction « courrier » obtient le lien du service d'identité et l'envoie.
create table interne.mots_de_passe (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  etat text not null default 'a_envoyer' check (etat in ('a_envoyer', 'en_cours', 'envoye', 'echec')),
  demande_le timestamptz not null
);
create index mots_de_passe_user_id_idx on interne.mots_de_passe (user_id, demande_le desc);
create index mots_de_passe_a_envoyer_idx on interne.mots_de_passe (demande_le) where etat = 'a_envoyer';
alter table interne.mots_de_passe enable row level security;

create function public.demander_mot_de_passe(p_ordre text, p_signature text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := interne.lire_ordre(p_ordre, p_signature, 'demander_mot_de_passe');
  v_email text := lower(trim(v ->> 'email'));
  v_maintenant timestamptz := interne.horloge();
  v_user uuid;
  g public.reglages_courrier;
begin
  perform pg_advisory_xact_lock(hashtextextended('courrier:mots_de_passe', 0));
  select * into g from public.reglages_courrier;
  -- Seulement un compte qui a encore un accès.
  select u.id into v_user from auth.users u where lower(u.email) = v_email and (
    exists (select 1 from public.cabinet_members m where m.user_id = u.id and m.actif)
    or exists (select 1 from public.equipe_legalgo e where e.user_id = u.id and e.actif)
    or exists (select 1 from public.platform_admins a where a.user_id = u.id));
  if v_user is null or g.mode <> 'actif' or (g.essai and not v_email = any (g.adresses_essai))
    or exists (select 1 from interne.mots_de_passe where user_id = v_user and demande_le > v_maintenant - interval '2 minutes' and etat <> 'echec')
    or (select count(*) from interne.mots_de_passe where user_id = v_user and demande_le > v_maintenant - interval '1 day') >= 5
    or g.plafond_jour <= (select count(*) from interne.mots_de_passe where demande_le >= date_trunc('day', v_maintenant, 'UTC')) then
    return;
  end if;
  delete from interne.mots_de_passe where demande_le < v_maintenant - interval '2 days';
  insert into interne.mots_de_passe (user_id, demande_le) values (v_user, v_maintenant);
  perform interne.reveiller_courrier();
end;
$$;

create function public.courrier_prendre_mot_de_passe(p_ordre text, p_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := interne.lire_ordre_courrier(p_ordre, p_signature, 'courrier_prendre_mot_de_passe');
  g public.reglages_courrier;
  r record;
begin
  -- Partagé : une suspension générale attend la fin de cette prise, puis plus rien ne part.
  select * into g from public.reglages_courrier where mode = 'actif' for share;
  if not found then
    return null;
  end if;
  select x.id, u.email into r from interne.mots_de_passe x join auth.users u on u.id = x.user_id
  where x.etat = 'a_envoyer' and x.demande_le > interne.horloge() - interval '15 minutes'
    and (not g.essai or lower(u.email) = any (g.adresses_essai))
  order by x.demande_le limit 1 for update of x skip locked;
  if not found then
    return null;
  end if;
  update interne.mots_de_passe set etat = 'en_cours' where id = r.id;
  return jsonb_build_object('id', r.id, 'test', g.essai, 'adresse', r.email);
end;
$$;

create function public.courrier_conclure_mot_de_passe(p_ordre text, p_signature text)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := interne.lire_ordre_courrier(p_ordre, p_signature, 'courrier_conclure_mot_de_passe');
begin
  update interne.mots_de_passe set etat = case when v ->> 'issue' in ('refusee', 'reportee') then 'echec' else 'envoye' end
  where id = (v ->> 'id')::uuid and etat = 'en_cours';
  return 'note';
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array['demander_mot_de_passe', 'courrier_prendre_mot_de_passe', 'courrier_conclure_mot_de_passe'] loop
    execute format('revoke execute on function public.%I(text, text) from public, authenticated', f);
    execute format('grant execute on function public.%I(text, text) to anon', f);
  end loop;
end;
$$;
revoke execute on all functions in schema interne from public, anon, authenticated, service_role;
