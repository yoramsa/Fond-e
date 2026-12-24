-- Fonctions de sécurité (security definer, utilisées par les RLS) et utilitaires.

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

create or replace function public.is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.platform_admins where user_id = auth.uid());
$$;

create or replace function public.generate_dossier_ref()
returns text
language sql
as $$
  select 'LG-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.dossier_ref_seq')::text, 5, '0');
$$;

alter table public.dossiers alter column ref set default public.generate_dossier_ref();

create or replace function public.forbid_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Cette table est en lecture seule après écriture (journal d''audit).';
end;
$$;

create trigger dossier_events_no_update
  before update on public.dossier_events
  for each row execute function public.forbid_mutation();

create trigger dossier_events_no_delete
  before delete on public.dossier_events
  for each row execute function public.forbid_mutation();
