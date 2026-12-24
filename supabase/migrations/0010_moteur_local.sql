-- Moteur documentaire local : version des règles utilisée, relecture quand elles
-- changent, et réponses humaines aux doutes signalés.

alter table public.document_analyses
  add column moteur text not null default '' check (char_length(moteur) <= 80),
  add column essais integer not null default 1;

drop function public.start_document_analysis(uuid);

-- Réserve la lecture d'un document pour une version du moteur. Renvoie le numéro
-- d'essai, ou null si la lecture est déjà faite avec cette version, déjà en cours,
-- ou relancée trop de fois. `attempts` ne fait que croître : un essai périmé ne
-- peut jamais écraser le suivant.
create function public.start_document_analysis(p_document_id uuid, p_moteur text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doc public.documents;
  v_attempt integer;
begin
  select * into v_doc from public.documents
  where id = p_document_id and cabinet_id = public.current_cabinet_id();
  if not found then
    raise exception 'Document introuvable.' using errcode = '42501';
  end if;

  insert into public.document_analyses as a (document_id, dossier_id, cabinet_id, moteur)
  values (v_doc.id, v_doc.dossier_id, v_doc.cabinet_id, p_moteur)
  on conflict (document_id) do update
    set status = 'en_cours', attempts = a.attempts + 1, started_at = now(),
        finished_at = null, result = null, error_human = null, retryable = true,
        essais = case when a.moteur = p_moteur then a.essais + 1 else 1 end,
        moteur = p_moteur
    where a.attempts < 40
      and (
        (a.status <> 'en_cours' and a.moteur <> p_moteur)
        or (a.essais < 5
          and ((a.status = 'echouee' and a.retryable)
            or (a.status = 'en_cours' and a.started_at < now() - interval '6 minutes')))
      )
  returning attempts into v_attempt;
  return v_attempt;
end;
$$;

create or replace function public.finish_document_analysis(
  p_document_id uuid, p_attempt integer, p_result jsonb, p_error text, p_retryable boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.document_analyses
  set status = case when p_result is null then 'echouee' else 'terminee' end,
      finished_at = now(),
      result = p_result,
      error_human = case when p_result is null then left(p_error, 300) end,
      retryable = p_retryable and essais < 5
  where document_id = p_document_id
    and cabinet_id = public.current_cabinet_id()
    and attempts = p_attempt
    and status = 'en_cours';
  return found;
end;
$$;

revoke execute on function public.start_document_analysis(uuid, text) from public, anon;
grant execute on function public.start_document_analysis(uuid, text) to authenticated;

-- Réponses du cabinet : doute levé, valeur corrigée, signature constatée, condition
-- de la formalité. `empreinte` retient ce qui était affiché au moment de répondre :
-- si la lecture change, la confirmation ne vaut plus.
create table public.verifications (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  document_id uuid references public.documents (id) on delete cascade,
  cible text not null check (char_length(cible) between 1 and 300),
  empreinte text check (char_length(empreinte) <= 1000),
  valeur text check (char_length(valeur) <= 300),
  created_by uuid not null references auth.users (id),
  created_at timestamptz not null default now(),
  constraint verifications_unique unique nulls not distinct (dossier_id, document_id, cible)
);

create index verifications_cabinet_id_idx on public.verifications (cabinet_id);
create index verifications_document_id_idx on public.verifications (document_id);
create index verifications_created_by_idx on public.verifications (created_by);

alter table public.verifications enable row level security;
revoke all on public.verifications from anon, authenticated;
grant select, insert, delete on public.verifications to authenticated;
grant update (empreinte, valeur, created_by, created_at) on public.verifications to authenticated;

create policy verifications_select on public.verifications
  for select to authenticated
  using (cabinet_id = public.current_cabinet_id() or public.is_platform_admin());

create policy verifications_insert on public.verifications
  for insert to authenticated
  with check (
    cabinet_id = public.current_cabinet_id()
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

create policy verifications_update on public.verifications
  for update to authenticated
  using (cabinet_id = public.current_cabinet_id())
  with check (cabinet_id = public.current_cabinet_id() and created_by = (select auth.uid()));

create policy verifications_delete on public.verifications
  for delete to authenticated
  using (cabinet_id = public.current_cabinet_id());
