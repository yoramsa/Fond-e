/**
 * Traduction des 36 tâches du moteur en langage clair pour le cabinet.
 * Le moteur ne change pas : seule la présentation est décrite ici.
 *
 * reality :
 *  - "reel"           Légalgo ou le cabinet l'a vraiment fait.
 *  - "simule"         Démarche externe simulée : rien n'a été envoyé à la banque, au greffe, etc.
 *  - "non_disponible" Pas encore géré par Légalgo : à faire hors de l'outil.
 *  - "sans_objet"     Ne s'applique pas à ce dossier.
 */
export type Actor = "cabinet" | "client" | "legalgo" | "organisme";
export type Reality = "reel" | "simule" | "non_disponible" | "sans_objet";

type Presentation = { actor: Actor; who?: string; todo: string; done: string; reality: Reality };

export const ACTOR_LABEL: Record<Actor, string> = {
  cabinet: "Vous",
  client: "Le client",
  legalgo: "Légalgo",
  organisme: "Organisme externe",
};

export const REALITY_LABEL: Record<Reality, string> = {
  reel: "Fait",
  simule: "Simulé",
  non_disponible: "Hors Légalgo",
  sans_objet: "Sans objet",
};

export const REALITY_HINT: Record<Reality, string> = {
  reel: "",
  simule: "Démonstration : aucune démarche réelle n'a été effectuée.",
  non_disponible: "Pas encore pris en charge par Légalgo : à faire par le cabinet.",
  sans_objet: "Ne s'applique pas à ce dossier.",
};

const P: Record<string, Presentation> = {
  t1_import_dossier: { actor: "cabinet", todo: "Importez les documents du client (un dossier incomplet est accepté).", done: "Documents du client reçus.", reality: "reel" },
  t1_verif_lettre_mission: { actor: "cabinet", todo: "Confirmez que le client a signé la lettre de mission du cabinet. Légalgo ne peut pas le vérifier seul.", done: "Lettre de mission confirmée par le cabinet.", reality: "reel" },
  t1_collecte_classement_pieces: { actor: "legalgo", todo: "Légalgo classe les documents reçus.", done: "Documents lus et classés par type.", reality: "reel" },
  t1_identification_pieces_manquantes: { actor: "legalgo", todo: "Légalgo vérifie qu'il ne manque aucun document.", done: "Liste des documents manquants établie.", reality: "reel" },
  t2_extraction_informations: { actor: "cabinet", todo: "Vérifiez les informations lues dans les documents et complétez celles qui manquent.", done: "Informations du dossier lues dans les documents et confirmées.", reality: "reel" },
  t2_verification_coherence: { actor: "legalgo", todo: "Légalgo compare les informations entre elles.", done: "Cohérence des informations vérifiée (identités, capital).", reality: "reel" },
  t2_controles_conformite: { actor: "legalgo", todo: "Légalgo applique les contrôles juridiques.", done: "Contrôles juridiques appliqués.", reality: "reel" },
  t2_preparation_projet_statuts: { actor: "cabinet", todo: "Corrigez les points signalés pour que Légalgo puisse rédiger les statuts.", done: "Projet de statuts rédigé (fichier Word téléchargeable).", reality: "reel" },
  t2_preparation_actes_complementaires: { actor: "legalgo", todo: "Légalgo vérifie si d'autres actes sont nécessaires.", done: "Aucun acte complémentaire pour une SASU sans activité réglementée.", reality: "sans_objet" },
  t3_validation_statuts: { actor: "cabinet", todo: "Relisez le projet de statuts, puis validez-le s'il vous convient.", done: "Statuts validés par le cabinet.", reality: "reel" },
  t3_suivi_ouverture_compte: { actor: "organisme", who: "Banque", todo: "Le client ouvre le compte bancaire de la société.", done: "Ouverture du compte bancaire suivie.", reality: "simule" },
  t3_suivi_depot_capital: { actor: "client", todo: "Le client dépose le capital à la banque.", done: "Dépôt du capital suivi.", reality: "simule" },
  t3_controle_attestation_depot: { actor: "cabinet", todo: "Vérifiez l'attestation de dépôt des fonds remise par la banque.", done: "Attestation de dépôt des fonds contrôlée par le cabinet.", reality: "reel" },
  t4_mise_au_net_statuts: { actor: "legalgo", todo: "Légalgo prépare la version définitive des statuts.", done: "Statuts définitifs prêts (identiques au projet validé).", reality: "reel" },
  t4_gestion_dates: { actor: "cabinet", todo: "Dates de signature à fixer.", done: "Dates de signature à fixer par le cabinet.", reality: "non_disponible" },
  t4_preparation_signature_electronique: { actor: "legalgo", todo: "Préparation de la signature électronique.", done: "Signature électronique préparée.", reality: "simule" },
  t4_preparation_pouvoir_mandataire: { actor: "cabinet", todo: "Pouvoir du mandataire à rédiger.", done: "Pouvoir du mandataire à rédiger par le cabinet.", reality: "non_disponible" },
  t4_controle_signatures: { actor: "cabinet", todo: "Vérifiez que le client a signé les statuts.", done: "Signatures contrôlées par le cabinet.", reality: "reel" },
  t5_preparation_annonce_legale: { actor: "cabinet", todo: "Texte de l'annonce légale à rédiger.", done: "Texte de l'annonce légale à rédiger par le cabinet.", reality: "non_disponible" },
  t5_publication_annonce: { actor: "organisme", who: "Journal d'annonces légales", todo: "Publication de l'annonce légale.", done: "Annonce légale publiée.", reality: "simule" },
  t5_recuperation_attestation_parution: { actor: "organisme", who: "Journal d'annonces légales", todo: "Réception de l'attestation de parution.", done: "Attestation de parution récupérée.", reality: "simule" },
  t5_preparation_guichet_unique: { actor: "cabinet", todo: "Formalité du Guichet unique à préparer.", done: "Formalité du Guichet unique à préparer par le cabinet.", reality: "non_disponible" },
  t5_preparation_declaration_beneficiaires: { actor: "cabinet", todo: "Confirmez que les informations du bénéficiaire effectif sont disponibles.", done: "Informations du bénéficiaire effectif disponibles.", reality: "reel" },
  t5_autorisation_depot_paiement: { actor: "cabinet", todo: "Autorisez le dépôt du dossier et le paiement des frais officiels.", done: "Dépôt et paiement autorisés par le cabinet.", reality: "reel" },
  t5_transmission_dossier: { actor: "organisme", who: "INPI (Guichet unique)", todo: "Transmission du dossier au Guichet unique.", done: "Dossier transmis au Guichet unique.", reality: "simule" },
  t6_suivi_instruction_greffe: { actor: "organisme", who: "Greffe", todo: "Le greffe examine le dossier.", done: "Instruction du greffe suivie.", reality: "simule" },
  t6_detection_demande_pieces: { actor: "legalgo", todo: "Légalgo surveille les demandes du greffe.", done: "Aucune demande de pièces du greffe.", reality: "simule" },
  t6_analyse_motifs_rejet: { actor: "legalgo", todo: "Légalgo analyse un éventuel rejet.", done: "Aucun rejet à analyser.", reality: "simule" },
  t6_preparation_corrections: { actor: "cabinet", todo: "Préparez les corrections demandées par le greffe.", done: "Aucune correction demandée par le greffe.", reality: "simule" },
  t6_nouvelle_soumission: { actor: "organisme", who: "INPI (Guichet unique)", todo: "Nouvelle soumission si nécessaire.", done: "Aucune nouvelle soumission nécessaire.", reality: "simule" },
  t7_recuperation_kbis: { actor: "organisme", who: "Greffe", todo: "Récupération du Kbis.", done: "Kbis récupéré.", reality: "simule" },
  t7_recuperation_justificatifs_be: { actor: "organisme", who: "Greffe", todo: "Récupération des justificatifs du bénéficiaire effectif.", done: "Justificatifs du bénéficiaire effectif récupérés.", reality: "simule" },
  t7_livraison_documents: { actor: "legalgo", todo: "Mise à disposition des documents.", done: "Statuts disponibles au téléchargement.", reality: "reel" },
  t7_constitution_dossier_final: { actor: "cabinet", todo: "Dossier juridique final à constituer.", done: "Dossier juridique final à constituer par le cabinet.", reality: "non_disponible" },
  t7_archivage: { actor: "cabinet", todo: "Archivage du dossier.", done: "Archivage à faire par le cabinet.", reality: "non_disponible" },
  t7_facturation: { actor: "organisme", who: "Facturation", todo: "Facturation du client.", done: "Facturation enregistrée.", reality: "simule" },
};

export function present(code: string): Presentation {
  return P[code] ?? { actor: "legalgo", todo: code, done: code, reality: "reel" };
}

export function actorLabel(code: string): string {
  const p = present(code);
  return p.who ?? ACTOR_LABEL[p.actor];
}

/** Libellé de statut concret pour une tâche (jamais « À faire » ou « En attente » seuls). */
export function statusLabel(code: string, status: string): { label: string; tone: string } {
  const p = present(code);
  if (status === "non_applicable") return { label: "Sans objet", tone: "sans_objet" };
  if (status === "terminee") return { label: REALITY_LABEL[p.reality], tone: p.reality === "reel" ? "terminee" : p.reality };
  if (status === "echec") return { label: "Erreur", tone: "echec" };
  if (status === "en_cours") return { label: "En cours", tone: "en_cours" };
  if (status === "bloquee") {
    if (p.actor === "cabinet") return { label: "À vous", tone: "bloquee" };
    if (p.actor === "client") return { label: "Attend le client", tone: "bloquee" };
    if (p.actor === "organisme") return { label: `Attend : ${p.who ?? "organisme"}`, tone: "bloquee" };
    return { label: "Légalgo y travaille", tone: "en_cours" };
  }
  return { label: "Plus tard", tone: "a_faire" };
}
