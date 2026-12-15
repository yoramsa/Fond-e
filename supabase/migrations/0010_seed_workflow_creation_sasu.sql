-- Légalgo B2B — Contenu du workflow "Création SASU" (catalogue partagé)
--
-- Traduit l'organigramme du client (cahier des charges §5 / WORKFLOW.md)
-- en données : 7 étapes, 30 tâches, dépendances explicites. Une tâche
-- "attente_externe" correspond à un connecteur simulé (section 17) ;
-- "validation_humaine" bloque tant que le comptable n'a pas validé.

do $$
declare
  wfd_id uuid;
  s1 uuid; s2 uuid; s3 uuid; s4 uuid; s5 uuid; s6 uuid; s7 uuid;
begin
  insert into public.workflow_definitions (code, version, title)
  values ('creation_sasu', 1, 'Création d''une SASU')
  returning id into wfd_id;

  insert into public.workflow_step_definitions (workflow_definition_id, code, position, title, entry_condition, exit_condition)
  values (wfd_id, 'etape1_ouverture_collecte', 1, 'Ouverture et collecte',
    'Dossier créé (import initial reçu, même désorganisé).',
    'Lettre de mission vérifiée et liste des pièces manquantes établie (peut être vide).')
  returning id into s1;

  insert into public.workflow_step_definitions (workflow_definition_id, code, position, title, entry_condition, exit_condition)
  values (wfd_id, 'etape2_audit_redaction', 2, 'Audit et rédaction',
    'Étape 1 terminée.',
    'Aucune règle bloquante active et projet de statuts généré.')
  returning id into s2;

  insert into public.workflow_step_definitions (workflow_definition_id, code, position, title, entry_condition, exit_condition)
  values (wfd_id, 'etape3_validation_capital', 3, 'Validation et dépôt du capital',
    'Étape 2 terminée.',
    'Attestation de dépôt des fonds reçue et contrôlée.')
  returning id into s3;

  insert into public.workflow_step_definitions (workflow_definition_id, code, position, title, entry_condition, exit_condition)
  values (wfd_id, 'etape4_finalisation_signatures', 4, 'Finalisation et signatures',
    'Étape 3 terminée.',
    'Statuts signés (connecteur signature — simulé).')
  returning id into s4;

  insert into public.workflow_step_definitions (workflow_definition_id, code, position, title, entry_condition, exit_condition)
  values (wfd_id, 'etape5_publicite_inpi', 5, 'Publicité et dépôt INPI',
    'Étape 4 terminée.',
    'Dossier transmis (accusé de réception simulé reçu).')
  returning id into s5;

  insert into public.workflow_step_definitions (workflow_definition_id, code, position, title, entry_condition, exit_condition)
  values (wfd_id, 'etape6_instruction_regularisation', 6, 'Instruction et régularisation',
    'Étape 5 terminée.',
    'Immatriculation obtenue (Kbis simulé disponible).')
  returning id into s6;

  insert into public.workflow_step_definitions (workflow_definition_id, code, position, title, entry_condition, exit_condition)
  values (wfd_id, 'etape7_livraison_facturation', 7, 'Livraison et facturation',
    'Étape 6 terminée.',
    'Dossier clos.')
  returning id into s7;

  -- Étape 1
  insert into public.workflow_task_definitions (workflow_step_definition_id, code, position, title, kind, depends_on, connector) values
    (s1, 't1_import_dossier', 1, 'Importation du dossier client', 'auto', '{}', null),
    (s1, 't1_verif_lettre_mission', 2, 'Vérification de la lettre de mission signée', 'validation_humaine', array['t1_import_dossier'], null),
    (s1, 't1_collecte_classement_pieces', 3, 'Collecte et classement des pièces', 'auto', array['t1_import_dossier'], null),
    (s1, 't1_identification_pieces_manquantes', 4, 'Identification des documents manquants', 'auto', array['t1_collecte_classement_pieces'], null);

  -- Étape 2
  insert into public.workflow_task_definitions (workflow_step_definition_id, code, position, title, kind, depends_on, connector) values
    (s2, 't2_extraction_informations', 1, 'Extraction des informations', 'auto', array['t1_collecte_classement_pieces'], null),
    (s2, 't2_verification_coherence', 2, 'Vérification de la cohérence', 'auto', array['t2_extraction_informations'], null),
    (s2, 't2_controles_conformite', 3, 'Contrôles de conformité', 'auto', array['t2_verification_coherence'], null),
    (s2, 't2_preparation_projet_statuts', 4, 'Préparation du projet de statuts', 'auto', array['t2_controles_conformite'], null),
    (s2, 't2_preparation_actes_complementaires', 5, 'Préparation des actes complémentaires', 'auto', array['t2_preparation_projet_statuts'], null);

  -- Étape 3
  insert into public.workflow_task_definitions (workflow_step_definition_id, code, position, title, kind, depends_on, connector) values
    (s3, 't3_validation_statuts', 1, 'Validation des statuts par les personnes habilitées', 'validation_humaine', array['t2_preparation_projet_statuts'], null),
    (s3, 't3_suivi_ouverture_compte', 2, 'Suivi de l''ouverture du compte', 'attente_externe', array['t3_validation_statuts'], 'banque'),
    (s3, 't3_suivi_depot_capital', 3, 'Suivi du dépôt du capital', 'attente_externe', array['t3_suivi_ouverture_compte'], 'banque'),
    (s3, 't3_controle_attestation_depot', 4, 'Réception et contrôle de l''attestation de dépôt des fonds', 'validation_humaine', array['t3_suivi_depot_capital'], null);

  -- Étape 4
  insert into public.workflow_task_definitions (workflow_step_definition_id, code, position, title, kind, depends_on, connector) values
    (s4, 't4_mise_au_net_statuts', 1, 'Mise au net des statuts définitifs', 'auto', array['t3_controle_attestation_depot'], null),
    (s4, 't4_gestion_dates', 2, 'Gestion des dates', 'auto', array['t4_mise_au_net_statuts'], null),
    (s4, 't4_preparation_signature_electronique', 3, 'Préparation des signatures électroniques', 'auto', array['t4_gestion_dates'], 'signature_electronique'),
    (s4, 't4_preparation_pouvoir_mandataire', 4, 'Préparation du pouvoir du mandataire', 'auto', array['t4_gestion_dates'], null),
    (s4, 't4_controle_signatures', 5, 'Contrôle des signatures', 'validation_humaine', array['t4_preparation_signature_electronique', 't4_preparation_pouvoir_mandataire'], 'signature_electronique');

  -- Étape 5
  insert into public.workflow_task_definitions (workflow_step_definition_id, code, position, title, kind, depends_on, connector) values
    (s5, 't5_preparation_annonce_legale', 1, 'Préparation de l''annonce légale', 'auto', array['t4_controle_signatures'], null),
    (s5, 't5_publication_annonce', 2, 'Publication via un partenaire', 'attente_externe', array['t5_preparation_annonce_legale'], 'annonce_legale'),
    (s5, 't5_recuperation_attestation_parution', 3, 'Récupération de l''attestation de parution', 'attente_externe', array['t5_publication_annonce'], 'annonce_legale'),
    (s5, 't5_preparation_guichet_unique', 4, 'Préparation de la formalité Guichet unique', 'auto', array['t5_recuperation_attestation_parution'], null),
    (s5, 't5_preparation_declaration_beneficiaires', 5, 'Préparation de la déclaration des bénéficiaires effectifs', 'auto', array['t5_preparation_guichet_unique'], null),
    (s5, 't5_autorisation_depot_paiement', 6, 'Autorisation de dépôt et paiement', 'validation_humaine', array['t5_preparation_declaration_beneficiaires'], null),
    (s5, 't5_transmission_dossier', 7, 'Transmission du dossier', 'attente_externe', array['t5_autorisation_depot_paiement'], 'inpi_guichet_unique');

  -- Étape 6
  insert into public.workflow_task_definitions (workflow_step_definition_id, code, position, title, kind, depends_on, connector) values
    (s6, 't6_suivi_instruction_greffe', 1, 'Suivi de l''instruction du greffe', 'attente_externe', array['t5_transmission_dossier'], 'inpi_guichet_unique'),
    (s6, 't6_detection_demande_pieces', 2, 'Détection des demandes de pièces', 'auto', array['t6_suivi_instruction_greffe'], null),
    (s6, 't6_analyse_motifs_rejet', 3, 'Analyse des motifs de rejet', 'auto', array['t6_detection_demande_pieces'], null),
    (s6, 't6_preparation_corrections', 4, 'Préparation des corrections', 'validation_humaine', array['t6_analyse_motifs_rejet'], null),
    (s6, 't6_nouvelle_soumission', 5, 'Nouvelle soumission après validation si nécessaire', 'attente_externe', array['t6_preparation_corrections'], 'inpi_guichet_unique');

  -- Étape 7
  insert into public.workflow_task_definitions (workflow_step_definition_id, code, position, title, kind, depends_on, connector) values
    (s7, 't7_recuperation_kbis', 1, 'Récupération du Kbis', 'attente_externe', array['t6_suivi_instruction_greffe'], 'inpi_guichet_unique'),
    (s7, 't7_recuperation_justificatifs_be', 2, 'Récupération des justificatifs relatifs aux bénéficiaires effectifs', 'auto', array['t7_recuperation_kbis'], null),
    (s7, 't7_livraison_documents', 3, 'Livraison des statuts et documents définitifs disponibles', 'auto', array['t7_recuperation_justificatifs_be'], null),
    (s7, 't7_constitution_dossier_final', 4, 'Constitution du dossier juridique final', 'auto', array['t7_livraison_documents'], null),
    (s7, 't7_archivage', 5, 'Archivage', 'auto', array['t7_constitution_dossier_final'], null),
    (s7, 't7_facturation', 6, 'Facturation', 'attente_externe', array['t7_archivage'], 'facturation');
end $$;

comment on column public.workflow_task_definitions.depends_on is
  'Codes de tâches devant être "terminee" avant que celle-ci puisse démarrer. La boucle de régularisation de l''étape 6 (t6_preparation_corrections → t6_nouvelle_soumission → nouveau t6_suivi_instruction_greffe) est gérée par le moteur (lib/workflow/engine.ts) en réinitialisant les tâches concernées, pas par une branche supplémentaire dans ce graphe statique — limitation documentée dans ROADMAP.md.';
