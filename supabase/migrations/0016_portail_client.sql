-- Phase 3, 3/4 : le portail du client, sans compte.
-- Le client ne parle jamais à la base : seul notre serveur le peut, en signant chaque
-- opération (même clé que la lecture). Posséder le lien ne suffit donc pas à interroger
-- l'API : la page ne montre que ce que le serveur choisit de montrer.

-- 1. Autorisation de fichier : un chemin précis, une opération, quelques minutes.
create table interne.autorisations_fichier (
  chemin text not null,
  operation text not null check (operation in ('depot', 'lecture')),
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  expire_le timestamptz not null,
  primary key (chemin, operation)
);
create index autorisations_fichier_dossier_id_idx on interne.autorisations_fichier (dossier_id);
alter table interne.autorisations_fichier enable row level security;

create function public.fichier_autorise(p_chemin text, p_operation text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from interne.autorisations_fichier
    where chemin = p_chemin and operation = p_operation and expire_le > now()
  );
$$;
revoke execute on function public.fichier_autorise(text, text) from public, authenticated;
grant execute on function public.fichier_autorise(text, text) to anon;

create policy documents_storage_client_depot on storage.objects
  for insert to anon
  with check (bucket_id = 'documents' and public.fichier_autorise(name, 'depot'));
create policy documents_storage_client_lecture on storage.objects
  for select to anon
  using (bucket_id = 'documents' and public.fichier_autorise(name, 'lecture'));

-- 2. Le lien vaut-il encore ? L'autorisation du cabinet est revérifiée à chaque opération.
create function interne.etat_lien(p_jeton text, out etat text, out dossier public.dossiers, out lien_id uuid)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.liens_client;
begin
  select * into v from public.liens_client where empreinte = interne.empreinte(p_jeton);
  if not found or v.revoque_le is not null then
    etat := 'introuvable';
    return;
  end if;
  if v.expire_le <= now() then
    etat := 'expire';
    return;
  end if;
  select * into dossier from public.dossiers where id = v.dossier_id;
  lien_id := v.id;
  etat := case when dossier.contact_autorise then 'ouvert' else 'suspendu' end;
end;
$$;

create function interne.dossier_du_client(p_ordre jsonb)
returns public.dossiers
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v record;
begin
  select * into v from interne.etat_lien(p_ordre ->> 'jeton');
  if v.etat <> 'ouvert' then
    raise exception 'Ce lien ne fonctionne plus.' using errcode = '42501';
  end if;
  return v.dossier;
end;
$$;

-- 3. Ouvrir : tout ce dont le moteur a besoin pour dire ce qui reste à fournir.
create function public.portail_ouvrir(p_ordre text, p_signature text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_ordre jsonb := interne.lire_ordre(p_ordre, p_signature, 'portail_ouvrir');
  v record;
  d public.dossiers;
begin
  select * into v from interne.etat_lien(v_ordre ->> 'jeton');
  if v.etat <> 'ouvert' then
    return jsonb_build_object('etat', v.etat);
  end if;
  d := v.dossier;
  return jsonb_build_object(
    'etat', 'ouvert',
    'cabinet', (select name from public.cabinets where id = d.cabinet_id),
    'dossier', jsonb_build_object(
      'id', d.id, 'cabinet_id', d.cabinet_id, 'formality_type', d.formality_type,
      'client_full_name', d.client_full_name, 'company_name', d.company_name, 'contact_autorise', d.contact_autorise,
      'documents', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', x.id, 'original_filename', x.original_filename, 'manual_type', x.manual_type,
          'size_bytes', x.size_bytes, 'created_at', x.created_at, 'origine', x.origine, 'element_id', x.element_id,
          'document_analyses', (
            select jsonb_build_object('status', a.status, 'started_at', a.started_at, 'result', a.result,
                                      'error_human', a.error_human, 'retryable', a.retryable)
            from public.document_analyses a where a.document_id = x.id)))
        from public.documents x where x.dossier_id = d.id), '[]'),
      'verifications', coalesce((
        select jsonb_agg(jsonb_build_object('document_id', x.document_id, 'cible', x.cible, 'empreinte', x.empreinte, 'valeur', x.valeur))
        from public.verifications x where x.dossier_id = d.id), '[]'),
      'informations', coalesce((
        select jsonb_agg(jsonb_build_object('code', x.code, 'valeur', x.valeur, 'origine', x.origine, 'updated_at', x.updated_at))
        from public.informations x where x.dossier_id = d.id), '[]'),
      'demandes', coalesce((
        select jsonb_agg(jsonb_build_object(
          'id', x.id, 'destinataire', x.destinataire, 'message', x.message, 'created_at', x.created_at, 'annulee_le', x.annulee_le,
          'demande_elements', (
            select jsonb_agg(jsonb_build_object('id', e.id, 'genre', e.genre, 'code', e.code, 'libelle', e.libelle, 'aide', e.aide,
                                                'provisoire', e.provisoire, 'rang', e.rang, 'created_at', e.created_at))
            from public.demande_elements e where e.demande_id = x.id)))
        from public.demandes x where x.dossier_id = d.id and x.destinataire = 'client'), '[]'),
      'liens_client', '[]'::jsonb
    )
  );
end;
$$;

-- Constat de visite, signalé par la page une fois affichée : un simple aperçu de lien n'y suffit pas.
create function public.portail_visite(p_ordre text, p_signature text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ordre jsonb := interne.lire_ordre(p_ordre, p_signature, 'portail_visite');
  v record;
begin
  select * into v from interne.etat_lien(v_ordre ->> 'jeton');
  if v.etat <> 'ouvert' then
    return;
  end if;
  perform set_config('legalgo.role', 'client', true);
  update public.liens_client set premier_acces = now(), dernier_acces = now() where id = v.lien_id and premier_acces is null;
  if found then
    perform interne.journaliser((v.dossier).cabinet_id, (v.dossier).id, 'utilisateur', 'metier', 'lien_client_ouvert',
      'Le client a ouvert son lien sécurisé.', null);
  else
    update public.liens_client set dernier_acces = now() where id = v.lien_id;
  end if;
end;
$$;

create function public.portail_repondre(p_ordre text, p_signature text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ordre jsonb := interne.lire_ordre(p_ordre, p_signature, 'portail_repondre');
  d public.dossiers := interne.dossier_du_client(v_ordre);
begin
  perform set_config('legalgo.role', 'client', true);
  return interne.enregistrer_reponses(d.id, 'client', v_ordre -> 'reponses', 'client');
end;
$$;

-- 4. Déposer : autoriser un envoi vers un chemin précis, puis enregistrer le fichier reçu.
create function interne.element_du_client(p_dossier_id uuid, p_element_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.demande_elements e join public.demandes d on d.id = e.demande_id
    where e.id = p_element_id and e.dossier_id = p_dossier_id and e.genre = 'document'
      and d.destinataire = 'client' and d.annulee_le is null
  );
$$;

create function public.portail_autoriser_depot(p_ordre text, p_signature text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ordre jsonb := interne.lire_ordre(p_ordre, p_signature, 'portail_autoriser_depot');
  d public.dossiers := interne.dossier_du_client(v_ordre);
  v_chemin text := v_ordre ->> 'chemin';
begin
  if not interne.element_du_client(d.id, (v_ordre ->> 'element_id')::uuid)
    or v_chemin !~ ('^' || d.cabinet_id || '/' || d.id || '/[0-9a-f-]{36}-[A-Za-z0-9._-]+$') then
    raise exception 'Document non demandé.' using errcode = '42501';
  end if;
  delete from interne.autorisations_fichier where expire_le <= now();
  if (select count(*) from public.documents where dossier_id = d.id and origine = 'client')
    + (select count(*) from interne.autorisations_fichier where dossier_id = d.id and operation = 'depot') >= 60 then
    raise exception 'Trop de fichiers envoyés.' using errcode = 'P0001';
  end if;
  insert into interne.autorisations_fichier (chemin, operation, dossier_id, expire_le)
  values (v_chemin, 'depot', d.id, now() + interval '15 minutes')
  on conflict (chemin, operation) do update set expire_le = excluded.expire_le;
end;
$$;

create function public.portail_deposer(p_ordre text, p_signature text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ordre jsonb := interne.lire_ordre(p_ordre, p_signature, 'portail_deposer');
  d public.dossiers := interne.dossier_du_client(v_ordre);
  v_chemin text := v_ordre ->> 'chemin';
  v_id uuid;
begin
  if v_chemin not like d.cabinet_id || '/' || d.id || '/%' then
    raise exception 'Document non demandé.' using errcode = '42501';
  end if;
  -- Demande rejouée : le document est déjà là.
  select id into v_id from public.documents where storage_path = v_chemin and origine = 'client';
  if found then
    return v_id;
  end if;
  if not public.fichier_autorise(v_chemin, 'depot') then
    raise exception 'Envoi expiré.' using errcode = '42501';
  end if;
  perform set_config('legalgo.role', 'client', true);
  insert into public.documents (dossier_id, cabinet_id, storage_path, original_filename, element_id)
  values (d.id, d.cabinet_id, v_chemin, v_ordre ->> 'nom', (v_ordre ->> 'element_id')::uuid)
  returning id into v_id;
  delete from interne.autorisations_fichier where chemin = v_chemin and operation = 'depot';
  return v_id;
end;
$$;

-- 5. Lire ce que le client vient de déposer. Le serveur reçoit un accès au fichier de dix minutes.
create function public.portail_document(p_ordre text, p_signature text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ordre jsonb := interne.lire_ordre(p_ordre, p_signature, 'portail_document');
  d public.dossiers := interne.dossier_du_client(v_ordre);
  v public.documents;
begin
  select * into v from public.documents
  where id = (v_ordre ->> 'document_id')::uuid and dossier_id = d.id and origine = 'client';
  if not found then
    return null;
  end if;
  insert into interne.autorisations_fichier (chemin, operation, dossier_id, expire_le)
  values (v.storage_path, 'lecture', d.id, now() + interval '10 minutes')
  on conflict (chemin, operation) do update set expire_le = excluded.expire_le;
  return jsonb_build_object('storage_path', v.storage_path, 'original_filename', v.original_filename, 'manual_type', v.manual_type);
end;
$$;

-- Qui peut faire lire un document : son cabinet, l'équipe, ou le client qui l'a déposé.
create function interne.document_a_lire(p_ordre jsonb)
returns public.documents
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v public.documents;
  v_lien record;
begin
  select * into v from public.documents where id = (p_ordre ->> 'document_id')::uuid;
  if found then
    if v.cabinet_id = public.current_cabinet_id() or public.est_equipe() then
      return v;
    end if;
    if p_ordre ? 'jeton' and v.origine = 'client' then
      -- Une lecture commencée se termine, même si le lien vient d'être coupé.
      select l.dossier_id into v_lien from public.liens_client l where l.empreinte = interne.empreinte(p_ordre ->> 'jeton');
      if v_lien.dossier_id = v.dossier_id then
        return v;
      end if;
    end if;
  end if;
  raise exception 'Document introuvable.' using errcode = '42501';
end;
$$;

create or replace function public.start_document_analysis(p_ordre text, p_signature text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := interne.lire_ordre(p_ordre, p_signature, 'reserver');
  v_moteur text := v ->> 'moteur';
  v_doc public.documents := interne.document_a_lire(v);
  v_attempt integer;
begin
  insert into public.document_analyses as a (document_id, dossier_id, cabinet_id, moteur)
  values (v_doc.id, v_doc.dossier_id, v_doc.cabinet_id, v_moteur)
  on conflict (document_id) do update
    set status = 'en_cours', attempts = a.attempts + 1, started_at = now(),
        finished_at = null, result = null, error_human = null, retryable = true,
        essais = case when a.moteur = v_moteur then a.essais + 1 else 1 end,
        moteur = v_moteur
    where a.attempts < 40
      and (
        (a.status <> 'en_cours' and a.moteur <> v_moteur)
        or (a.essais < 5
          and ((a.status = 'echouee' and a.retryable)
            or (a.status = 'en_cours' and a.started_at < now() - interval '6 minutes')))
      )
  returning attempts into v_attempt;
  return v_attempt;
end;
$$;

create or replace function public.finish_document_analysis(p_ordre text, p_signature text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := interne.lire_ordre(p_ordre, p_signature, 'terminer');
  v_resultat jsonb := nullif(v -> 'resultat', 'null'::jsonb);
  v_doc public.documents := interne.document_a_lire(v);
  v_enregistre boolean;
begin
  update public.document_analyses
  set status = case when v_resultat is null then 'echouee' else 'terminee' end,
      finished_at = now(),
      result = v_resultat,
      error_human = case when v_resultat is null then left(v ->> 'erreur', 300) end,
      retryable = (v ->> 'rejouable')::boolean and essais < 5
  where document_id = v_doc.id
    and attempts = (v ->> 'essai')::integer
    and status = 'en_cours';
  v_enregistre := found;
  delete from interne.autorisations_fichier where chemin = v_doc.storage_path and operation = 'lecture';

  perform interne.journaliser(
    v_doc.cabinet_id, v_doc.dossier_id, 'systeme',
    case when v_resultat is null then 'systeme' else 'metier' end,
    case when v_resultat is null then 'document_lecture_echouee' else 'document_lu' end,
    left(v ->> 'message', 2000),
    (v -> 'detail') || jsonb_build_object(
      'document_id', v_doc.id, 'essai', v -> 'essai', 'resultat_enregistre', v_enregistre
    )
  );
  return v_enregistre;
end;
$$;

do $$
declare
  f text;
begin
  foreach f in array array['portail_ouvrir', 'portail_visite', 'portail_repondre', 'portail_autoriser_depot', 'portail_deposer', 'portail_document'] loop
    execute format('revoke execute on function public.%I(text, text) from public, authenticated', f);
    execute format('grant execute on function public.%I(text, text) to anon', f);
  end loop;
end;
$$;
grant execute on function public.start_document_analysis(text, text) to anon;
grant execute on function public.finish_document_analysis(text, text) to anon;
