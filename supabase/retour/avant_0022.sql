-- Point de retour : remet la base dans son état d'avant 0022.
-- À lancer à la main, jamais tout seul. Il retire les communications, relances, alertes et réglages.
-- Dossiers, demandes, réponses, documents, journal et liens déjà donnés aux clients restent tels quels.
-- L'application d'avant doit être remise en ligne en même temps.
begin;
select cron.unschedule(jobid) from cron.job where jobname like 'courrier-%';
drop trigger dossiers_autorisation on public.dossiers;
drop trigger documents_relances on public.documents;
drop trigger informations_relances on public.informations;
drop trigger demandes_relances on public.demandes;
drop trigger demande_elements_envoi on public.demande_elements;
drop table public.alertes_courrier, public.relances, public.communication_demandes, interne.evenements_courrier,
  interne.graines_lien, public.reglages_courrier cascade;
alter table public.communications alter preparee_le drop default, alter pas_avant drop default;
drop function
  interne.accepter_envoi,
  interne.alerter,
  interne.alerter_communication,
  interne.autorisation_retiree,
  interne.battement,
  interne.collaborateur,
  interne.creneau,
  interne.declarer_incertaine,
  interne.demain,
  interne.demande_annulee,
  interne.demande_creee,
  interne.elements_restants,
  interne.exiger_equipe,
  interne.fait_recu,
  interne.heure_ouvree,
  interne.horloge,
  interne.jeton_du_lien,
  interne.jour_ouvre,
  interne.lire_ordre_courrier,
  interne.noter_courrier,
  interne.nouveau_lien,
  interne.preparer_envoi,
  interne.programmer,
  interne.renvoyer,
  interne.reprenable_jusqu_au,
  interne.retirer_communication_vide,
  interne.reveiller_courrier,
  interne.reviser_relances,
  interne.suspendre_apres_reponse,
  interne.tourner_cle_lien,
  public.collaborateurs,
  public.corriger_email_client,
  public.courrier_conclure,
  public.courrier_evenement,
  public.courrier_prendre,
  public.courriers_du_dossier,
  public.designer_collaborateur,
  public.noter_reponse_email,
  public.regler_alerte,
  public.regler_courrier,
  public.regler_essai,
  public.regler_relances,
  public.renvoyer_demandes,
  public.suspendre_relances cascade;
drop table public.communications;
alter table public.dossiers drop column collaborateur, drop column relances_en_pause;

create or replace function public.enregistrer_suivi(p_ordre text, p_signature text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v jsonb := interne.lire_ordre(p_ordre, p_signature, 'suivi');
  l record;
begin
  update public.suivi_dossiers s
  set calculee = r.revision, version = r.version, jour = r.jour, calcule_le = now(),
      depuis = case when s.action = 'a_calculer' or s.action = r.action then s.depuis else now() end,
      attendu = r.attendu, priorite = r.priorite, action = r.action, libelle = r.libelle, nombre = r.nombre, etape = r.etape,
      demandes_cabinet = r.demandes_cabinet, demande_le = r.demande_le,
      identite = coalesce(r.identite, '{}'), pieces = coalesce(r.pieces, '{}')
  from jsonb_to_recordset(v -> 'lignes') as r(
    dossier_id uuid, revision bigint, version text, jour date, attendu text, priorite smallint,
    action text, libelle text, nombre smallint, etape text, demandes_cabinet smallint, demande_le timestamptz,
    identite jsonb, pieces jsonb)
  where s.dossier_id = r.dossier_id
    and coalesce(s.calculee, 0) <= r.revision and r.revision <= s.revision
    and (s.cabinet_id = public.current_cabinet_id() or public.est_equipe());

  -- Le Kbis accepté identifie la société sans aucun doute : sa fiche reçoit son numéro.
  for l in
    select d.id, d.cabinet_id, d.client_id, d.societe_id, s.identite #>> '{siren,valeur}' as siren, s.identite #>> '{denomination,valeur}' as nom
    from jsonb_to_recordset(v -> 'lignes') as r(dossier_id uuid)
    join public.suivi_dossiers s on s.dossier_id = r.dossier_id
    join public.dossiers d on d.id = s.dossier_id
    left join public.societes f on f.id = d.societe_id
    where s.identite #>> '{siren,valeur}' ~ '^[0-9]{9}$' and f.siren is null
      and (s.cabinet_id = public.current_cabinet_id() or public.est_equipe())
  loop
    perform pg_advisory_xact_lock(hashtextextended('fiches:' || l.cabinet_id, 0));
    if l.societe_id is not null then
      update public.societes set siren = l.siren, updated_at = clock_timestamp()
      where id = l.societe_id and siren is null
        and not exists (select 1 from public.societes where cabinet_id = l.cabinet_id and siren = l.siren);
    elsif l.nom is not null then
      select id into l.societe_id from public.societes where cabinet_id = l.cabinet_id and siren = l.siren;
      if l.societe_id is null then
        l.societe_id := gen_random_uuid();
        insert into public.societes (id, cabinet_id, denomination, siren) values (l.societe_id, l.cabinet_id, left(l.nom, 200), l.siren);
      end if;
      update public.dossiers set societe_id = l.societe_id where id = l.id and societe_id is null;
      if l.client_id is not null then
        insert into public.clients_societes (client_id, societe_id, cabinet_id)
        values (l.client_id, l.societe_id, l.cabinet_id) on conflict do nothing;
      end if;
    end if;
  end loop;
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
      'lien_client_ouvert', 'reponses_recues', 'dossier_affecte')
    and (p_avant is null or (e.created_at, e.id) < (p_avant, p_avant_id))
  order by e.created_at desc, e.id desc
  limit least(greatest(p_limite, 1), 200);
$$;

create or replace function public.creer_lien_client(p_dossier_id uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_jeton text := encode(extensions.gen_random_bytes(32), 'hex');
  v_cabinet uuid;
begin
  if not public.est_equipe() then
    raise exception 'Réservé à l''équipe Légalgo.' using errcode = '42501';
  end if;
  select cabinet_id into v_cabinet from public.dossiers where id = p_dossier_id and contact_autorise for update;
  if not found then
    raise exception 'Le cabinet n''a pas autorisé Légalgo à contacter son client.' using errcode = 'P0001';
  end if;
  update public.liens_client set revoque_le = now() where dossier_id = p_dossier_id and revoque_le is null;
  insert into public.liens_client (dossier_id, cabinet_id, empreinte, created_by)
  values (p_dossier_id, v_cabinet, interne.empreinte(v_jeton), auth.uid());
  perform interne.journaliser(v_cabinet, p_dossier_id, 'utilisateur', 'metier', 'lien_client_cree',
    'Lien sécurisé créé pour le client. Tout lien précédent ne fonctionne plus.', null);
  return v_jeton;
end;
$$;

alter table public.suivi_dossiers drop column acquis;
delete from vault.secrets where name ~ '^legalgo_(lien_[0-9]+|courrier(_url)?)$';
commit;
