-- Point de retour : remet la base dans son état d'avant 0019, 0020 et 0021.
-- À lancer à la main, jamais tout seul. Il retire ce que ces migrations ont ajouté : fiches, notes,
-- échéances, réglages et textes gardés. Dossiers, documents, réponses et journal restent tels quels.
-- L'application d'avant doit être remise en ligne en même temps.
begin;

drop trigger dossiers_rattacher on public.dossiers;
drop trigger dossier_events_activite on public.dossier_events;
drop function
  public.fiche_confiee(uuid), public.compter_formalites(text[], text),
  public.historique_cabinet(uuid, uuid, uuid, timestamptz, uuid, integer),
  public.enregistrer_client(uuid, jsonb, timestamptz), public.enregistrer_societe(uuid, jsonb, timestamptz, uuid),
  public.doublons_clients(uuid, text, text), public.doublons_societes(uuid), public.declarer_distinctes(uuid, uuid),
  public.fusionner_clients(uuid, uuid), public.fusionner_societes(uuid, uuid), public.supprimer_fiche(text, uuid),
  public.reprendre_texte(text, text), public.garder_texte(text, text),
  interne.rattacher_dossier(), interne.rattacher(public.dossiers), interne.noter_activite(), interne.exiger_cabinet();
drop view public.bibliotheque, public.repertoire_clients, public.repertoire_societes, public.file_de_travail;
drop table interne.textes_lus;

create or replace function public.enregistrer_suivi(p_ordre text, p_signature text)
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

alter table public.dossiers drop column client_id, drop column societe_id;
drop index public.suivi_dossiers_a_revoir;
alter table public.suivi_dossiers drop column identite, drop column pieces, drop column activite, drop column demande_le;
comment on column public.suivi_dossiers.jour is null;
drop policy cabinets_delai on public.cabinets;
alter table public.cabinets drop column delai_sans_reponse;
drop table public.echeances, public.notes_cabinet, public.fiches_distinctes, public.clients_societes, public.societes, public.clients;
drop function interne.cle_societe(text), public.cle_personne(text), public.simplifier(text);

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

-- Les résumés sont refaits par l'application au prochain affichage.
update public.suivi_dossiers set version = 'a refaire';
delete from supabase_migrations.schema_migrations where name in ('0019_clients_societes', '0020_economie_calcul', '0021_attente_et_fiche_confiee', 'clients_societes', 'economie_calcul', 'attente_et_fiche_confiee');
commit;
