-- Retour de 0025 à l'état d'avant : un seul accès par cabinet, sans mot de passe oublié en libre-service.
-- À lancer seulement si la version précédente de l'application est remise en ligne, et la fonction « courrier » précédente avec elle.
-- ATTENTION : les accès retirés seraient rouverts. Le script s'arrête s'il en existe : les régler d'abord un par un.
begin;
do $$ begin
  if exists (select 1 from public.cabinet_members where not actif) then
    raise exception 'Des accès de collaborateurs sont retirés : ce retour les rouvrirait. Supprimez d''abord ces comptes.';
  end if;
end $$;
drop function public.demander_mot_de_passe(text, text);
drop function public.courrier_prendre_mot_de_passe(text, text);
drop function public.courrier_conclure_mot_de_passe(text, text);
drop table interne.mots_de_passe;
drop function public.modifier_collaborateur(uuid, text, boolean);
drop function public.inviter_collaborateur(text, text);
create or replace function public.current_cabinet_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select cabinet_id from public.cabinet_members where user_id = auth.uid() limit 1;
$$;

create or replace function public.is_cabinet_member(target_cabinet_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.cabinet_members
    where user_id = auth.uid() and cabinet_id = target_cabinet_id
  );
$$;

create or replace function interne.collaborateur(p_dossier public.dossiers, out user_id uuid, out nom text, out email text)
language sql
stable
security definer
set search_path = ''
as $$
  select m.user_id, m.nom, u.email::text
  from public.cabinet_members m join auth.users u on u.id = m.user_id
  where m.cabinet_id = p_dossier.cabinet_id and m.user_id in (p_dossier.collaborateur, p_dossier.created_by)
  order by m.user_id = p_dossier.collaborateur desc nulls last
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
  from public.dossiers d join public.cabinet_members m on m.cabinet_id = d.cabinet_id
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
  if not found or not exists (select 1 from public.cabinet_members where cabinet_id = d.cabinet_id and user_id = p_user_id) then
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

create or replace function public.lire_invitation(p_jeton text)
returns table (type text, email text, cabinet text)
language sql
stable
security definer
set search_path = ''
as $$
  select i.type, i.email, i.cabinet_nom from interne.invitation_valable(p_jeton) i where i.id is not null;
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

alter policy invitations_select on public.invitations
  using (
    (type = 'cabinet' and (select public.est_equipe()))
    or (type = 'equipe' and (select public.is_platform_admin()))
  );
drop function public.est_responsable_cabinet();
-- Les collaborateurs déjà entrés gardent leur compte. Leur invitation, d'un genre inconnu avant, est retirée : le journal la garde.
delete from public.invitations where type = 'collaborateur';
alter table public.invitations drop constraint invitations_collaborateur;
alter table public.invitations drop constraint invitations_type_check;
alter table public.invitations add constraint invitations_type_check check (type in ('cabinet', 'equipe'));
alter table public.invitations drop column role;
alter table public.cabinet_members drop column actif;
revoke execute on all functions in schema interne from public, anon, authenticated, service_role;
commit;
