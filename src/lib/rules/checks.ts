/**
 * Vérifications du moteur de règles juridiques (cahier des charges §10).
 * Chaque fonction est pure : elle lit un instantané (DossierSnapshot)
 * construit à partir de dossier_facts/associes/pieces et ne fait aucun
 * accès réseau ou base — ce qui permet de la tester sans dépendance.
 * check_key (en base, legal_rules.check_key) doit correspondre à une clé
 * de CHECKS ci-dessous ; lib/rules/engine.ts fait le lien avec la base.
 */

export type RuleStatus = "conforme" | "non_conforme" | "non_applicable";

export type RuleCheckResult = {
  status: RuleStatus;
  message: string;
};

export type AssocieSnapshot = {
  prenom: string;
  nom: string;
  apportEur: number;
  estDirigeant: boolean;
};

export type PieceSnapshot = {
  kind: string;
  status: "manquante" | "a_classer" | "recue" | "a_remplacer" | "quarantaine" | "doublon";
};

export type DossierSnapshot = {
  forme: "SASU" | "SAS" | "EURL" | "SARL" | "SCI" | null;
  associes: AssocieSnapshot[];
  capitalTotalEur: number | null;
  capitalLibereEur: number | null;
  nombreActions: number | null;
  valeurNominaleEur: number | null;
  presidentNomDeclare: string | null;
  pieces: PieceSnapshot[];
  statutsSignesLe: Date | null;
  annonceLegalePublieeLe: Date | null;
  attestationParutionObtenueLe: Date | null;
  depotEffectueLe: Date | null;
  beneficiaireEffectifInfosDisponibles: boolean;
};

const hasPieceRecue = (snapshot: DossierSnapshot, kind: string): boolean =>
  snapshot.pieces.some((p) => p.kind === kind && p.status === "recue");

function result(status: RuleStatus, message: string): RuleCheckResult {
  return { status, message };
}

export const CHECKS: Record<string, (s: DossierSnapshot) => RuleCheckResult> = {
  associe_unique_count(s) {
    if (s.forme !== "SASU" && s.forme !== "EURL") return result("non_applicable", "Règle propre aux formes unipersonnelles.");
    if (s.associes.length === 1) return result("conforme", "Un seul associé déclaré.");
    return result("non_conforme", `${s.associes.length} associé(s) déclaré(s), un seul attendu pour une SASU.`);
  },

  capital_minimum(s) {
    if (s.capitalTotalEur === null) return result("non_conforme", "Capital social non renseigné.");
    if (s.capitalTotalEur >= 1) return result("conforme", `Capital de ${s.capitalTotalEur} €.`);
    return result("non_conforme", "Le capital social doit être d'au moins 1 €.");
  },

  liberation_capital_50(s) {
    if (s.capitalTotalEur === null || s.capitalLibereEur === null) {
      return result("non_conforme", "Capital ou capital libéré non renseigné.");
    }
    if (s.capitalTotalEur === 0) return result("non_applicable", "Capital nul.");
    const ratio = s.capitalLibereEur / s.capitalTotalEur;
    if (ratio >= 0.5) return result("conforme", `${Math.round(ratio * 100)} % du capital est libéré.`);
    return result("non_conforme", `Seulement ${Math.round(ratio * 100)} % du capital est libéré, 50 % minimum attendu.`);
  },

  coherence_capital_actions(s) {
    if (s.capitalTotalEur === null || s.nombreActions === null || s.valeurNominaleEur === null) {
      return result("non_conforme", "Capital, nombre d'actions ou valeur nominale manquant.");
    }
    const attendu = s.nombreActions * s.valeurNominaleEur;
    if (Math.abs(attendu - s.capitalTotalEur) < 0.01) {
      return result("conforme", `${s.nombreActions} actions × ${s.valeurNominaleEur} € = ${s.capitalTotalEur} €.`);
    }
    return result(
      "non_conforme",
      `${s.nombreActions} actions × ${s.valeurNominaleEur} € = ${attendu} €, différent du capital déclaré (${s.capitalTotalEur} €).`
    );
  },

  president_designe(s) {
    if (s.presidentNomDeclare && s.presidentNomDeclare.trim()) {
      return result("conforme", `Président désigné : ${s.presidentNomDeclare}.`);
    }
    return result("non_conforme", "Aucun président désigné.");
  },

  coherence_identites(s) {
    // Vérification déterministe minimale cette phase : au moins un
    // associé déclaré avec une identité complète (prénom et nom).
    // L'extension à un contrôle croisé avec le texte des pièces
    // importées est documentée dans ROADMAP.md.
    const incomplet = s.associes.some((a) => !a.prenom.trim() || !a.nom.trim());
    if (incomplet) return result("non_conforme", "Un associé a une identité incomplète (prénom ou nom manquant).");
    return result("conforme", "Les identités déclarées sont complètes.");
  },

  justificatif_domiciliation(s) {
    // "justificatif_siege" (saisi par le questionnaire B2C) et
    // "contrat_domiciliation" (classification automatique à l'import,
    // lib/import/classify.ts) désignent la même pièce métier : un
    // contrat de domiciliation est lui-même un justificatif du siège.
    if (hasPieceRecue(s, "justificatif_siege") || hasPieceRecue(s, "contrat_domiciliation")) {
      return result("conforme", "Justificatif de domiciliation reçu.");
    }
    return result("non_conforme", "Justificatif de domiciliation manquant.");
  },

  justificatif_depot_capital(s) {
    if (hasPieceRecue(s, "attestation_depot_capital")) return result("conforme", "Attestation de dépôt du capital reçue.");
    return result("non_conforme", "Attestation de dépôt du capital manquante.");
  },

  statuts_signes_avant_publication(s) {
    if (!s.annonceLegalePublieeLe) {
      return s.statutsSignesLe
        ? result("conforme", "Statuts signés ; annonce légale non encore publiée.")
        : result("non_applicable", "Annonce légale non publiée : la signature sera contrôlée avant.");
    }
    if (!s.statutsSignesLe) return result("non_conforme", "Annonce légale publiée sans statuts signés.");
    if (s.statutsSignesLe <= s.annonceLegalePublieeLe) {
      return result("conforme", "Statuts signés avant la publication de l'annonce légale.");
    }
    return result("non_conforme", "L'annonce légale a été publiée avant la signature des statuts.");
  },

  attestation_parution_avant_depot(s) {
    if (!s.depotEffectueLe) return result("non_applicable", "Dépôt non encore effectué.");
    if (!s.attestationParutionObtenueLe) {
      return result("non_conforme", "Dépôt effectué sans attestation de parution.");
    }
    if (s.attestationParutionObtenueLe <= s.depotEffectueLe) {
      return result("conforme", "Attestation de parution obtenue avant le dépôt.");
    }
    return result("non_conforme", "Le dépôt a eu lieu avant l'obtention de l'attestation de parution.");
  },

  beneficiaire_effectif_disponible(s) {
    if (s.beneficiaireEffectifInfosDisponibles) {
      return result("conforme", "Informations du bénéficiaire effectif disponibles.");
    }
    return result("non_conforme", "Informations du bénéficiaire effectif manquantes.");
  },
};

export function runCheck(checkKey: string, snapshot: DossierSnapshot): RuleCheckResult {
  const fn = CHECKS[checkKey];
  if (!fn) {
    return result("non_applicable", `Vérification inconnue : ${checkKey} (règle probablement ajoutée sans code correspondant).`);
  }
  return fn(snapshot);
}
