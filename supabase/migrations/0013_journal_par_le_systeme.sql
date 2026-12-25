-- Le journal d'audit n'est plus écrit que par la base elle-même.
--
-- Jusqu'ici, l'application déclarait les événements avec la session de l'utilisateur :
-- une personne habile pouvait donc en déclarer un sans avoir fait l'action. Désormais
-- chaque événement naît de la modification réelle, dans la même transaction : ni
-- événement sans action, ni action sans événement. Auteur et date viennent de la base.
--
-- Une seule information vient d'ailleurs : le résultat d'une lecture de document. La
-- base ne l'accepte que signé par le serveur (clé « legalgo_signature » du coffre).

-- 1. Espace interne, inaccessible par l'API.
create schema interne;
revoke all on schema interne from public;

create function interne.sceller_evenement()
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
  new.actor_type := case when auth.uid() is null or new.actor_type = 'systeme' then 'systeme' else 'utilisateur' end;
  return new;
end;
$$;

create trigger dossier_events_sceller
  before insert on public.dossier_events
  for each row execute function interne.sceller_evenement();

create function interne.journaliser(
  p_cabinet_id uuid, p_dossier_id uuid, p_acteur text, p_categorie text, p_type text, p_message text, p_detail jsonb
)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.dossier_events
    (cabinet_id, dossier_id, category, actor_type, event_type, message_human, detail)
  values (p_cabinet_id, p_dossier_id, p_categorie, p_acteur, p_type, p_message, p_detail);
$$;

-- 2. Dossiers.
create function interne.journal_dossier()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform interne.journaliser(
    new.cabinet_id, new.id, 'utilisateur', 'metier', 'dossier_cree',
    'Dossier ' || new.ref || ' créé pour ' || left(new.client_full_name, 200)
      || coalesce(' (' || left(nullif(trim(new.company_name), ''), 200) || ')', '') || '.',
    jsonb_build_object(
      'formality_type', new.formality_type,
      'client_email', new.client_email,
      'company_name', new.company_name
    )
  );
  return null;
end;
$$;

create trigger dossiers_journal
  after insert on public.dossiers
  for each row execute function interne.journal_dossier();

-- 3. Documents : le fichier doit exister et avoir été envoyé par la personne ; sa taille
--    et son type sont relus dans le stockage, pas dans la demande.
create function interne.fiabiliser_document()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_proprietaire text;
  v_meta jsonb;
begin
  select owner_id, metadata into v_proprietaire, v_meta
  from storage.objects where bucket_id = 'documents' and name = new.storage_path;
  if not found or (auth.uid() is not null and v_proprietaire is distinct from auth.uid()::text) then
    raise exception 'Fichier non reçu.' using errcode = '42501';
  end if;
  new.size_bytes := (v_meta ->> 'size')::bigint;
  new.content_type := v_meta ->> 'mimetype';
  new.original_filename := left(new.original_filename, 255);
  new.created_at := now();
  return new;
end;
$$;

create trigger documents_fiabiliser
  before insert on public.documents
  for each row execute function interne.fiabiliser_document();

create function interne.journal_document()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doublon boolean;
begin
  if tg_op = 'INSERT' then
    select exists (
      select 1 from public.documents d
      where d.dossier_id = new.dossier_id and d.original_filename = new.original_filename and d.id <> new.id
    ) into v_doublon;
    perform interne.journaliser(
      new.cabinet_id, new.dossier_id, 'utilisateur', 'metier', 'document_depose',
      'Document « ' || new.original_filename || ' » déposé'
        || case when v_doublon then ' (un fichier du même nom existait déjà sur ce dossier)' else '' end || '.',
      jsonb_build_object(
        'document_id', new.id,
        'filename', new.original_filename,
        'size_bytes', new.size_bytes,
        'content_type', new.content_type,
        'duplicate', v_doublon
      )
    );
  else
    perform interne.journaliser(
      new.cabinet_id, new.dossier_id, 'utilisateur', 'metier', 'document_type_corrige',
      case when new.manual_type is null
        then 'Classement manuel du document « ' || new.original_filename || ' » annulé par le cabinet.'
        else 'Document « ' || new.original_filename || ' » classé par le cabinet.'
      end,
      jsonb_build_object('document_id', new.id, 'type', new.manual_type)
    );
  end if;
  return null;
end;
$$;

create trigger documents_journal_depot
  after insert on public.documents
  for each row execute function interne.journal_document();
create trigger documents_journal_type
  after update of manual_type on public.documents
  for each row when (old.manual_type is distinct from new.manual_type)
  execute function interne.journal_document();

alter table public.documents
  add constraint documents_manual_type_forme check (manual_type ~ '^[a-z_]+$');

-- 4. Réponses du cabinet. L'objet d'une réponse est un code, jamais un texte libre.
alter table public.verifications
  add constraint verifications_cible_forme
    check (cible ~ '^(champ|signature|condition|controle|comparaison)(:[A-Za-z0-9_/#-]+){1,3}$'),
  add constraint verifications_oui_non
    check (cible !~ '^(signature|condition):' or (valeur is not null and valeur in ('oui', 'non')));

create function interne.fiabiliser_verification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and (new.id, new.cabinet_id, new.dossier_id, new.document_id, new.cible)
    is distinct from (old.id, old.cabinet_id, old.dossier_id, old.document_id, old.cible) then
    raise exception 'L''objet d''une réponse ne change pas.' using errcode = '42501';
  end if;
  new.created_by := coalesce(auth.uid(), new.created_by);
  new.created_at := now();
  return new;
end;
$$;

create trigger verifications_fiabiliser
  before insert or update on public.verifications
  for each row execute function interne.fiabiliser_verification();

create function interne.journal_verification()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v public.verifications := case when tg_op = 'DELETE' then old else new end;
  v_genre text := split_part(v.cible, ':', 1);
begin
  -- La valeur saisie n'est jamais recopiée ; seul un oui ou un non l'est.
  perform interne.journaliser(
    v.cabinet_id, v.dossier_id, 'utilisateur', 'metier',
    case when tg_op = 'DELETE' then 'verification_annulee' else 'verification_humaine' end,
    case
      when tg_op = 'DELETE' then 'Une réponse du cabinet a été annulée.'
      when v_genre = 'champ' then 'Information renseignée par le cabinet.'
      when v_genre = 'signature' then 'Signature constatée par le cabinet : ' || v.valeur || '.'
      when v_genre = 'condition' then 'Réponse du cabinet : ' || v.valeur || '.'
      else 'Point vérifié par le cabinet.'
    end,
    jsonb_build_object('document_id', v.document_id, 'cible', v.cible)
  );
  return null;
end;
$$;

create trigger verifications_journal
  after insert or update or delete on public.verifications
  for each row execute function interne.journal_verification();

-- 5. Lecture des documents : la réservation et le résultat doivent être signés par le
--    serveur, au nom de la personne connectée, et récents.
create function interne.lire_ordre(p_ordre text, p_signature text, p_operation text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_cle text;
  v jsonb;
begin
  select decrypted_secret into v_cle from vault.decrypted_secrets where name = 'legalgo_signature';
  if v_cle is null or p_signature is null
    or p_signature <> encode(extensions.hmac(p_ordre, v_cle, 'sha256'), 'hex') then
    raise exception 'Opération réservée au serveur.' using errcode = '42501';
  end if;
  v := p_ordre::jsonb;
  if (v ->> 'operation') is distinct from p_operation
    or (v ->> 'utilisateur') is distinct from auth.uid()::text
    or abs(extract(epoch from now()) - coalesce((v ->> 'emis_le')::numeric, 0)) > 300 then
    raise exception 'Opération réservée au serveur.' using errcode = '42501';
  end if;
  return v;
end;
$$;

drop function public.start_document_analysis(uuid, text);
drop function public.finish_document_analysis(uuid, integer, jsonb, text, boolean);

create function public.start_document_analysis(p_ordre text, p_signature text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := interne.lire_ordre(p_ordre, p_signature, 'reserver');
  v_moteur text := v ->> 'moteur';
  v_doc public.documents;
  v_attempt integer;
begin
  select * into v_doc from public.documents
  where id = (v ->> 'document_id')::uuid and cabinet_id = public.current_cabinet_id();
  if not found then
    raise exception 'Document introuvable.' using errcode = '42501';
  end if;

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

-- Clôt l'essai en cours et l'inscrit au journal, ensemble. Un essai périmé n'écrase
-- pas le suivant ; il est inscrit comme tel.
create function public.finish_document_analysis(p_ordre text, p_signature text)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := interne.lire_ordre(p_ordre, p_signature, 'terminer');
  v_resultat jsonb := nullif(v -> 'resultat', 'null'::jsonb);
  v_doc public.documents;
  v_enregistre boolean;
begin
  select * into v_doc from public.documents
  where id = (v ->> 'document_id')::uuid and cabinet_id = public.current_cabinet_id();
  if not found then
    raise exception 'Document introuvable.' using errcode = '42501';
  end if;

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

revoke execute on function public.start_document_analysis(text, text) from public, anon;
revoke execute on function public.finish_document_analysis(text, text) from public, anon;
grant execute on function public.start_document_analysis(text, text) to authenticated;
grant execute on function public.finish_document_analysis(text, text) to authenticated;

-- 6. Envois interrompus. Seul le navigateur peut le dire et rien ne permet de le
--    vérifier : c'est un signalement, à part, qui n'entre plus dans le journal d'audit.
create table public.signalements_envoi (
  id uuid primary key default gen_random_uuid(),
  cabinet_id uuid not null references public.cabinets (id) on delete cascade,
  dossier_id uuid not null references public.dossiers (id) on delete cascade,
  user_id uuid not null default auth.uid() references auth.users (id),
  filename text not null check (char_length(filename) between 1 and 255),
  size_bytes bigint,
  erreur text check (char_length(erreur) <= 500),
  created_at timestamptz not null default now()
);
create index signalements_envoi_dossier_id_idx on public.signalements_envoi (dossier_id, created_at desc);
create index signalements_envoi_cabinet_id_idx on public.signalements_envoi (cabinet_id);
create index signalements_envoi_user_id_idx on public.signalements_envoi (user_id);

alter table public.signalements_envoi enable row level security;
revoke all on public.signalements_envoi from anon, authenticated;
grant select on public.signalements_envoi to authenticated;
grant insert (cabinet_id, dossier_id, filename, size_bytes, erreur) on public.signalements_envoi to authenticated;

create policy signalements_envoi_select on public.signalements_envoi
  for select to authenticated
  using (public.is_platform_admin());
create policy signalements_envoi_insert on public.signalements_envoi
  for insert to authenticated
  with check (
    cabinet_id = public.current_cabinet_id()
    and user_id = (select auth.uid())
    and exists (
      select 1 from public.dossiers d
      where d.id = signalements_envoi.dossier_id and d.cabinet_id = signalements_envoi.cabinet_id
    )
  );

-- 7. Plus aucune écriture directe dans le journal, pour personne.
drop policy dossier_events_insert on public.dossier_events;
revoke insert on public.dossier_events from authenticated;

-- 8. La clé maître de Supabase n'est pas utilisée par l'application : elle n'ouvre plus
--    les données. Elle contournait le cloisonnement et le journal.
revoke all on all tables in schema public from service_role;
revoke all on all sequences in schema public from service_role;
revoke all on all functions in schema public from service_role;
alter default privileges in schema public revoke all on tables from service_role;
alter default privileges in schema public revoke all on sequences from service_role;
alter default privileges in schema public revoke all on functions from service_role;

revoke execute on all functions in schema interne from public, anon, authenticated, service_role;
