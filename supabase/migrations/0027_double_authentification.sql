-- Double authentification : pour l'équipe et l'administration, le mot de passe seul n'ouvre plus rien.
--
-- La base l'exige elle-même : tous les droits de l'équipe et de l'administration passent par est_equipe() et
-- is_platform_admin(). Un mot de passe volé, utilisé en dehors du site, ne donne donc rien non plus.
-- Les cabinets et les clients ne changent pas.

-- 1. Qui doit donner un second code, et l'a-t-il donné ?
create function interne.est_interne()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.equipe_legalgo where user_id = auth.uid() and actif)
    or exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;

-- Le jeton dit que le code a été donné ; la base vérifie que le téléphone est toujours reconnu. Un téléphone
-- retiré ferme donc l'accès aussitôt, sans attendre la fin du jeton.
create function interne.second_facteur()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce(auth.jwt() ->> 'aal', '') = 'aal2'
    and exists (select 1 from auth.mfa_factors where user_id = auth.uid() and factor_type = 'totp' and status = 'verified');
$$;

-- 2. Les droits. Une personne de l'équipe qui a aussi un cabinet donne son code pour les deux.
create or replace function public.est_equipe()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.equipe_legalgo where user_id = auth.uid() and actif) and interne.second_facteur();
$$;

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid()) and interne.second_facteur();
$$;

create or replace function public.current_cabinet_id()
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select cabinet_id from public.cabinet_members
  where user_id = auth.uid() and actif and (not interne.est_interne() or interne.second_facteur()) limit 1;
$$;

create or replace function public.is_cabinet_member(target_cabinet_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.cabinet_members where user_id = auth.uid() and cabinet_id = target_cabinet_id and actif)
    and (not interne.est_interne() or interne.second_facteur());
$$;

create or replace function public.est_responsable_cabinet()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.cabinet_members where user_id = auth.uid() and role = 'admin' and actif)
    and (not interne.est_interne() or interne.second_facteur());
$$;

-- 3. Ce que le site doit demander à la personne connectée.
create function public.second_facteur_requis()
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select case
    when not interne.est_interne() then 'non'
    when interne.second_facteur() then 'fait'
    when exists (select 1 from auth.mfa_factors where user_id = auth.uid() and factor_type = 'totp' and status = 'verified') then 'saisir'
    else 'installer'
  end;
$$;

-- 4. L'administration voit qui est protégé, et depuis quand : une date inattendue se remarque.
create function public.comptes_internes()
returns table (user_id uuid, nom text, equipe boolean, actif boolean, administration boolean, protege_le timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'Réservé à l''administration.' using errcode = '42501';
  end if;
  return query
    select u.id, coalesce(e.nom, m.nom, u.email::text), e.user_id is not null, coalesce(e.actif, false), a.user_id is not null,
      (select max(f.created_at) from auth.mfa_factors f where f.user_id = u.id and f.factor_type = 'totp' and f.status = 'verified')
    from auth.users u
    left join public.equipe_legalgo e on e.user_id = u.id
    left join public.platform_admins a on a.user_id = u.id
    left join public.cabinet_members m on m.user_id = u.id
    where e.user_id is not null or a.user_id is not null
    order by 2;
end;
$$;

-- 5. Téléphone perdu ou changé : l'ancien n'est plus reconnu, les sessions se ferment, et la personne en installe un autre
-- à sa prochaine connexion.
create function public.debloquer_second_facteur(p_user_id uuid)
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
  select c.nom into v_nom from public.comptes_internes() c where c.user_id = p_user_id;
  if not found then
    raise exception 'Ce compte n''est ni dans l''équipe, ni dans l''administration.' using errcode = 'P0001';
  end if;
  delete from auth.mfa_factors where user_id = p_user_id;
  if not found then
    raise exception 'Aucun téléphone n''est installé sur ce compte.' using errcode = 'P0001';
  end if;
  delete from auth.sessions where user_id = p_user_id;
  perform interne.journaliser(null, null, 'utilisateur', 'systeme', 'second_facteur_retire',
    'Téléphone retiré du compte de ' || v_nom || '.', jsonb_build_object('user_id', p_user_id));
end;
$$;

-- 6. Droits.
revoke execute on function public.second_facteur_requis(), public.comptes_internes(), public.debloquer_second_facteur(uuid) from public, anon;
grant execute on function public.second_facteur_requis(), public.comptes_internes(), public.debloquer_second_facteur(uuid) to authenticated;
revoke execute on all functions in schema interne from public, anon, authenticated, service_role;
