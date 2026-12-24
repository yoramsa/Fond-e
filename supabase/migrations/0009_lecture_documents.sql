-- Phase 2 : lecture automatique des documents.
-- Aucun détail technique ici : il part au journal, réservé à la supervision.

create table public.document_analyses (
  document_id uuid primary key references public.documents (id) on delete cascade,
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  status text not null default 'en_cours' check (status in ('en_cours', 'terminee', 'echouee')),
  attempts integer not null default 1,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  result jsonb,
  error_human text,
  retryable boolean not null default true
);

create index document_analyses_dossier_id_idx on public.document_analyses (dossier_id);
create index document_analyses_cabinet_id_idx on public.document_analyses (cabinet_id);

alter table public.document_analyses enable row level security;
revoke all on public.document_analyses from anon, authenticated;
grant select on public.document_analyses to authenticated;

create policy document_analyses_select on public.document_analyses
  for select to authenticated
  using (cabinet_id = public.current_cabinet_id() or public.is_platform_admin());

-- Réserve la lecture d'un document. Renvoie le numéro d'essai, ou null si elle
-- est déjà faite, déjà en cours, ou relancée trop de fois : jamais deux lectures
-- simultanées du même document, même en cas de double clic.
create function public.start_document_analysis(p_document_id uuid)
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

  insert into public.document_analyses as a (document_id, dossier_id, cabinet_id)
  values (v_doc.id, v_doc.dossier_id, v_doc.cabinet_id)
  on conflict (document_id) do update
    set status = 'en_cours', attempts = a.attempts + 1, started_at = now(),
        finished_at = null, result = null, error_human = null, retryable = true
    where a.attempts < 5
      and ((a.status = 'echouee' and a.retryable)
        or (a.status = 'en_cours' and a.started_at < now() - interval '6 minutes'))
  returning attempts into v_attempt;
  return v_attempt;
end;
$$;

-- Clôt l'essai en cours. Un essai périmé ne peut pas écraser le suivant.
create function public.finish_document_analysis(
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
      retryable = p_retryable and attempts < 5
  where document_id = p_document_id
    and cabinet_id = public.current_cabinet_id()
    and attempts = p_attempt
    and status = 'en_cours';
  return found;
end;
$$;

revoke execute on function public.start_document_analysis(uuid) from public, anon;
revoke execute on function public.finish_document_analysis(uuid, integer, jsonb, text, boolean) from public, anon;
grant execute on function public.start_document_analysis(uuid) to authenticated;
grant execute on function public.finish_document_analysis(uuid, integer, jsonb, text, boolean) to authenticated;

-- Correction du type par le cabinet : seule colonne modifiable d'un document.
alter table public.documents add column manual_type text check (char_length(manual_type) <= 60);
revoke update on public.documents from anon, authenticated;
grant update (manual_type) on public.documents to authenticated;

create policy documents_update_type on public.documents
  for update to authenticated
  using (cabinet_id = public.current_cabinet_id())
  with check (cabinet_id = public.current_cabinet_id());
