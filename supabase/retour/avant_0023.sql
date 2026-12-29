-- Point de retour : remet la base dans son état d'avant 0023. Le lien seul ouvre de nouveau le portail du client.
-- À lancer à la main, jamais tout seul. Ordre : ce fichier, la fonction « courrier » d'avant, puis le site d'avant.
-- Dossiers, réponses, documents, journal et liens restent tels quels.
begin;
drop function public.portail_demander_code, public.portail_verifier_code, public.courrier_prendre_code, public.courrier_conclure_code;
drop function interne.etat_lien(jsonb);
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

create or replace function interne.dossier_du_client(p_ordre jsonb)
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

create or replace function public.portail_ouvrir(p_ordre text, p_signature text)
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

create or replace function public.portail_visite(p_ordre text, p_signature text)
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

drop function interne.suivi_code, interne.attente_code, interne.code_du_portail, interne.masquer_adresse;
drop table interne.codes_portail, interne.appareils_portail;
revoke execute on all functions in schema interne from public, anon, authenticated, service_role;
commit;
