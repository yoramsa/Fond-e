-- Pilote : dossiers de démonstration isolés et réinitialisables, import direct
-- vers le stockage privé, mode autonome par défaut.

alter table public.dossiers add column if not exists is_demo boolean not null default false;
comment on column public.dossiers.is_demo is
  'Dossier de démonstration (données fictives uniquement) : supprimable par « Recommencer la démonstration ».';
alter table public.dossiers alter column workflow_mode set default 'autonome';

-- Les journaux restent en ajout seul, sauf pendant la purge des dossiers de démonstration
-- (réglage local à la transaction, posé uniquement par purge_demo_dossiers()).
create or replace function public.forbid_mutation()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' and coalesce(current_setting('legalgo.purge_demo', true), '') = 'on' then
    return old;
  end if;
  raise exception 'Cette table est en ajout seul (append-only) : % interdit sur %', tg_op, tg_table_name;
end;
$$;

create or replace function public.purge_demo_dossiers()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  n integer;
begin
  if not public.is_cabinet_member() or not public.has_aal2() then
    raise exception 'Accès refusé';
  end if;
  perform set_config('legalgo.purge_demo', 'on', true);
  delete from public.dossiers where is_demo and cabinet_id = public.current_cabinet_id();
  get diagnostics n = row_count;
  perform set_config('legalgo.purge_demo', '', true);
  return n;
end;
$$;
revoke all on function public.purge_demo_dossiers() from public, anon;
grant execute on function public.purge_demo_dossiers() to authenticated;

-- Dépôt direct depuis le navigateur : zone de transit {cabinet}/{dossier}/_depot/…,
-- vidée après analyse.
create policy pieces_bucket_cabinet_delete_depot on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'pieces'
    and public.is_cabinet_member()
    and (storage.foldername(objects.name))[1] = public.current_cabinet_id()::text
    and (storage.foldername(objects.name))[3] = '_depot'
  );
