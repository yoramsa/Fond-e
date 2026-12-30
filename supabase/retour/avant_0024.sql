-- Retour avant la migration 0024. Les dépôts, les demandes du greffe, les remises et les versions gardées sont perdus :
-- sauvegarder ces tables d'abord. Les documents, les réponses et le journal ne sont pas touchés.
begin;
drop trigger if exists informations_decisions on public.informations;
drop trigger if exists documents_clos on public.documents;
drop trigger if exists informations_clos on public.informations;
drop trigger if exists verifications_clos on public.verifications;
drop trigger if exists verifications_annulation_clos on public.verifications;
drop trigger if exists demandes_clos on public.demandes;
drop function public.garder_version(text, text), public.noter_depot(uuid, uuid, text, date, uuid),
  public.noter_regularisation(uuid, uuid, timestamptz, text), public.repondre_regularisation(uuid, text),
  public.decider_depot(uuid, text, date, text), public.cloturer_dossier(text, text), public.rouvrir_dossier(uuid, text);
create or replace function interne.elements_restants(p_demande_id uuid)
returns setof public.demande_elements
language sql
stable
security definer
set search_path = ''
as $$
  select e.* from public.demandes q
  join public.demande_elements e on e.demande_id = q.id
  join public.suivi_dossiers s on s.dossier_id = q.dossier_id
  where q.id = p_demande_id and q.annulee_le is null
    and not e.id = any (s.acquis)
    and case e.genre
      when 'document' then not exists (select 1 from public.documents d where d.element_id = e.id)
      else not exists (
        select 1 from public.informations i
        where i.dossier_id = e.dossier_id and i.code = e.code and i.updated_at >= e.created_at)
    end
    and not exists (
      select 1 from public.demande_elements p join public.demandes r on r.id = p.demande_id
      where p.dossier_id = e.dossier_id and p.code = e.code and r.destinataire = q.destinataire
        and r.annulee_le is null and r.id <> q.id and (r.created_at, r.id) > (q.created_at, q.id));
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
  select * into v from interne.etat_lien(v_ordre);
  if v.etat = 'code' then
    -- Rien du dossier avant le code : ni nom, ni cabinet, ni adresse entière.
    return jsonb_build_object('etat', 'code') || interne.suivi_code(v.lien_id, v_ordre ->> 'appareil')
      || jsonb_build_object('adresse', interne.masquer_adresse((v.dossier).client_email));
  end if;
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
create or replace function public.historique_cabinet(
  p_dossier_id uuid default null, p_client_id uuid default null, p_societe_id uuid default null,
  p_avant timestamptz default null, p_avant_id uuid default null, p_limite integer default 40)
returns table (
  id uuid, dossier_id uuid, le timestamptz, role text, auteur text, type text, nom text,
  document_id uuid, document text, destinataire text, elements text[], informations text[])
language sql
stable
security definer
set search_path = ''
as $$
  select e.id, e.dossier_id, e.created_at, coalesce(e.actor_role, case e.actor_type when 'systeme' then 'systeme' else 'cabinet' end),
    case when e.actor_role = 'cabinet' then m.nom end,
    e.event_type, coalesce(nullif(d.company_name, ''), d.client_full_name),
    doc.id, doc.original_filename, dem.destinataire,
    (select array_agg(x.libelle order by x.rang) from public.demande_elements x where x.demande_id = dem.id),
    case when e.event_type = 'reponses_recues'
      then array(select jsonb_array_elements_text(case jsonb_typeof(e.detail -> 'informations') when 'array' then e.detail -> 'informations' else '[]' end)) end
  from public.dossiers d
  join public.dossier_events e on e.dossier_id = d.id
  left join public.cabinet_members m on m.user_id = e.actor_user_id and m.cabinet_id = d.cabinet_id
  left join public.documents doc on doc.dossier_id = d.id and doc.id::text = e.detail ->> 'document_id'
  left join public.demandes dem on dem.dossier_id = d.id and dem.id::text = e.detail ->> 'demande_id'
  where d.cabinet_id = (select public.current_cabinet_id())
    and num_nonnulls(p_dossier_id, p_client_id, p_societe_id) = 1
    and (p_dossier_id is null or d.id = p_dossier_id)
    and (p_client_id is null or d.client_id = p_client_id)
    and (p_societe_id is null or d.societe_id = p_societe_id)
    and e.category = 'metier'
    and e.event_type in ('dossier_cree', 'contact_client_autorise', 'contact_client_refuse', 'document_depose', 'document_lu',
      'verification_humaine', 'demande_validee', 'demande_annulee', 'lien_client_cree', 'lien_client_coupe',
      'lien_client_ouvert', 'reponses_recues', 'dossier_affecte',
      'courriel_envoye', 'relance_envoyee', 'courriel_echec', 'adresse_client_corrigee', 'collaborateur_designe')
    and (p_avant is null or (e.created_at, e.id) < (p_avant, p_avant_id))
  order by e.created_at desc, e.id desc
  limit least(greatest(p_limite, 1), 200);
$$;
create or replace function public.compter_formalites(p_mots text[] default '{}', p_etape text default null)
returns table (toutes bigint, vous bigint, legalgo bigint, client bigint, termine bigint, sans_reponse bigint, echeances bigint, delai smallint)
language sql
stable
security invoker
set search_path = ''
as $$
  select count(*),
    count(*) filter (where f.demandes_cabinet > 0),
    count(*) filter (where f.demandes_cabinet = 0 and f.attendu in ('equipe', 'legalgo', 'cabinet')),
    count(*) filter (where f.demandes_cabinet = 0 and f.attendu = 'client'),
    count(*) filter (where f.demandes_cabinet = 0 and f.attendu = 'personne'),
    count(*) filter (where f.sans_reponse),
    (select count(*) from public.echeances e
     where e.cabinet_id = (select public.current_cabinet_id()) and e.faite_le is null
       and e.le <= (now() at time zone 'Europe/Paris')::date + 30),
    (select c.delai_sans_reponse from public.cabinets c where c.id = (select public.current_cabinet_id()))
  from public.file_de_travail f
  where f.cabinet_id = (select public.current_cabinet_id())
    and (p_etape is null or f.etape = p_etape)
    and not exists (select 1 from unnest(p_mots) mot where position(mot in f.mots) = 0);
$$;
drop table public.regularisations, public.depots, public.clotures, public.decisions_textes, public.versions_textes;
drop function interne.garder_decision(), interne.refuser_si_clos(), interne.refuser_annulation_si_clos(), interne.dossier_clos(uuid);
update public.suivi_dossiers set attendu = 'equipe', revision = revision + 1 where attendu = 'organisme';
alter table public.suivi_dossiers drop constraint suivi_dossiers_attendu_check;
alter table public.suivi_dossiers add constraint suivi_dossiers_attendu_check
  check (attendu in ('equipe', 'client', 'cabinet', 'legalgo', 'personne'));
update public.suivi_dossiers set revision = revision + 1;
revoke execute on all functions in schema interne from public, anon, authenticated, service_role;
commit;
