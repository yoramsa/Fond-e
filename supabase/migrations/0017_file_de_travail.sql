-- Phase 3, 4/4 : la file de travail de l'équipe, pour des centaines de dossiers.
-- L'état d'un dossier reste calculé par le moteur à partir des faits. On en garde ici le
-- résumé, pour trier et filtrer sans tout relire. Chaque fait nouveau augmente `revision` :
-- un résumé calculé sur une révision plus ancienne est périmé et sera refait.

create table public.suivi_dossiers (
  dossier_id uuid primary key references public.dossiers (id) on delete cascade,
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  revision bigint not null default 1,
  calculee bigint,
  perime boolean not null generated always as (calculee is distinct from revision) stored,
  version text,
  jour date,
  calcule_le timestamptz,
  attendu text not null default 'equipe' check (attendu in ('equipe', 'client', 'cabinet', 'legalgo', 'personne')),
  priorite smallint not null default 9,
  action text not null default 'a_calculer' check (action ~ '^[a-z_]{2,40}$'),
  libelle text not null default 'Nouveau dossier' check (char_length(libelle) <= 200),
  nombre smallint not null default 0,
  etape text not null default '' check (char_length(etape) <= 100),
  demandes_cabinet smallint not null default 0,
  depuis timestamptz not null default now()
);
create index suivi_dossiers_file_idx on public.suivi_dossiers (attendu, priorite, depuis);
create index suivi_dossiers_cabinet_id_idx on public.suivi_dossiers (cabinet_id);
create index suivi_dossiers_perime_idx on public.suivi_dossiers (dossier_id) where perime;

alter table public.suivi_dossiers enable row level security;
revoke all on public.suivi_dossiers from anon, authenticated;
grant select on public.suivi_dossiers to authenticated;
create policy suivi_dossiers_select on public.suivi_dossiers for select to authenticated
  using (cabinet_id = (select public.current_cabinet_id()) or (select public.est_equipe()));

insert into public.suivi_dossiers (dossier_id, cabinet_id, depuis)
select id, cabinet_id, created_at from public.dossiers;

create function interne.perimer_suivi()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_dossier uuid := (case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end ->> tg_argv[0])::uuid;
begin
  if tg_table_name = 'dossiers' and tg_op = 'INSERT' then
    insert into public.suivi_dossiers (dossier_id, cabinet_id) values (new.id, new.cabinet_id);
  else
    update public.suivi_dossiers set revision = revision + 1 where dossier_id = v_dossier;
  end if;
  return null;
end;
$$;

create trigger dossiers_suivi after insert or update of contact_autorise, company_name, client_full_name on public.dossiers
  for each row execute function interne.perimer_suivi('id');
create trigger documents_suivi after insert or update or delete on public.documents
  for each row execute function interne.perimer_suivi('dossier_id');
create trigger document_analyses_suivi after insert or update or delete on public.document_analyses
  for each row execute function interne.perimer_suivi('dossier_id');
create trigger verifications_suivi after insert or update or delete on public.verifications
  for each row execute function interne.perimer_suivi('dossier_id');
create trigger informations_suivi after insert or update or delete on public.informations
  for each row execute function interne.perimer_suivi('dossier_id');
create trigger demandes_suivi after insert or update or delete on public.demandes
  for each row execute function interne.perimer_suivi('dossier_id');
create trigger demande_elements_suivi after insert on public.demande_elements
  for each row execute function interne.perimer_suivi('dossier_id');
create trigger liens_client_suivi after insert or update of revoque_le, premier_acces on public.liens_client
  for each row execute function interne.perimer_suivi('dossier_id');

-- Le résumé n'est accepté que de notre serveur, pour des dossiers accessibles à la personne.
create function public.enregistrer_suivi(p_ordre text, p_signature text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := interne.lire_ordre(p_ordre, p_signature, 'suivi');
begin
  update public.suivi_dossiers s
  set calculee = r.revision, version = r.version, jour = r.jour, calcule_le = now(),
      depuis = case when s.action = 'a_calculer' or s.action = r.action then s.depuis else now() end,
      attendu = r.attendu, priorite = r.priorite, action = r.action, libelle = r.libelle, nombre = r.nombre, etape = r.etape,
      demandes_cabinet = r.demandes_cabinet
  from jsonb_to_recordset(v -> 'lignes') as r(
    dossier_id uuid, revision bigint, version text, jour date, attendu text, priorite smallint,
    action text, libelle text, nombre smallint, etape text, demandes_cabinet smallint)
  where s.dossier_id = r.dossier_id
    and coalesce(s.calculee, 0) <= r.revision and r.revision <= s.revision
    and (s.cabinet_id = public.current_cabinet_id() or public.est_equipe());
end;
$$;
revoke execute on function public.enregistrer_suivi(text, text) from public, anon;
grant execute on function public.enregistrer_suivi(text, text) to authenticated;

-- Lecture de la file. Les droits restent ceux de la personne connectée.
create view public.file_de_travail with (security_invoker = true) as
select
  d.id, d.cabinet_id, d.ref, d.formality_type, d.client_full_name, d.company_name, d.created_at, d.contact_autorise,
  d.responsable, e.nom as responsable_nom, c.name as cabinet,
  s.attendu, s.priorite, s.action, s.libelle, s.nombre, s.etape, s.depuis, s.demandes_cabinet,
  lower(concat_ws(' ', d.ref, d.client_full_name, d.company_name, c.name)) as recherche
from public.dossiers d
join public.suivi_dossiers s on s.dossier_id = d.id
join public.cabinets c on c.id = d.cabinet_id
left join public.equipe_legalgo e on e.user_id = d.responsable;
revoke all on public.file_de_travail from anon, authenticated;
grant select on public.file_de_travail to authenticated;

create function public.compter_suivi(p_responsable uuid default null, p_cabinet_id uuid default null)
returns table (attendu text, action text, nombre bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select f.attendu, f.action, count(*) from public.file_de_travail f
  where (p_responsable is null or f.responsable = p_responsable)
    and (p_cabinet_id is null or f.cabinet_id = p_cabinet_id)
  group by 1, 2;
$$;
revoke execute on function public.compter_suivi(uuid, uuid) from public, anon;
grant execute on function public.compter_suivi(uuid, uuid) to authenticated;

revoke execute on all functions in schema interne from public, anon, authenticated, service_role;
