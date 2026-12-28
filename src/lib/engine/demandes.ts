import { cibleReponseLue, enEcart, type EvaluationDossier, type Verification } from "./evaluation";
import { formalite, type FormaliteDefinition } from "./formalites";
import { dejaLue, estIncertaine, lireReponse, type Information, type InformationDefinition } from "./informations";
import type { PieceCode } from "./pieces";

/**
 * Demandes groupées et prochaine action d'un dossier. Tout est déduit des faits
 * enregistrés. Le moteur propose ; seule une personne de l'équipe demande.
 */
export type Destinataire = "client" | "cabinet";

export type ElementDemande = {
  id: string;
  genre: "document" | "information" | "question";
  code: string;
  libelle: string;
  aide: string | null;
  provisoire: boolean;
  rang: number;
  created_at: string;
};
export type Demande = {
  id: string;
  destinataire: Destinataire;
  message: string | null;
  created_at: string;
  annulee_le: string | null;
  demande_elements: ElementDemande[];
};
export type LienClient = { expire_le: string; revoque_le: string | null; premier_acces: string | null; created_at: string };

/** Ce qu'un e-mail ou une relance n'a pas pu régler seul. */
export type Alerte = {
  id: string;
  destinataire: Destinataire;
  genre: "adresse_refusee" | "indesirable" | "envoi_impossible" | "envoi_incertain" | "relances_epuisees" | "reponse_email" | "destinataire_absent" | "hors_essai";
  reglee_le: string | null;
};

export type DossierSuivi = {
  formality_type: string;
  contact_autorise: boolean | null;
  informations: readonly Information[];
  demandes: readonly Demande[];
  liens_client: readonly LienClient[];
  documents: readonly { id: string; element_id: string | null }[];
  verifications: readonly Verification[];
  /** Absentes pour le client, qui n'en a pas connaissance. */
  alertes_courrier?: readonly Alerte[];
};

/** attendu : rien reçu. recu : en examen chez Légalgo. accepte : plus rien à faire. */
type EtatElement = "attendu" | "recu" | "accepte";
export type ElementSuivi = ElementDemande & { etat: EtatElement; destinataire: Destinataire; documents: string[] };

/** Éléments encore d'actualité : le dernier demandé pour chaque sujet et chaque destinataire. */
export function suivreElements(dossier: DossierSuivi, evaluation: EvaluationDossier): ElementSuivi[] {
  const derniers = new Map<string, ElementSuivi>();
  const demandes = dossier.demandes
    .filter(({ annulee_le }) => !annulee_le)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));

  for (const { destinataire, demande_elements } of demandes) {
    for (const element of [...demande_elements].sort((a, b) => a.rang - b.rang)) {
      const documents = dossier.documents.filter(({ element_id }) => element_id === element.id).map(({ id }) => id);
      const cle = `${destinataire}|${element.code}`;
      derniers.delete(cle);
      derniers.set(cle, { ...element, destinataire, documents, etat: etatElement(element, documents, dossier, evaluation) });
    }
  }
  return [...derniers.values()];
}

function etatElement(
  element: ElementDemande,
  documents: readonly string[],
  dossier: DossierSuivi,
  evaluation: EvaluationDossier
): EtatElement {
  if (element.genre === "document") {
    const statut = evaluation.attentes.find(({ code }) => code === element.code)?.statut;
    if (statut === "trouvee" || statut === "sans_objet") return "accepte";
    return documents.length > 0 ? "recu" : "attendu";
  }
  const reponse = dossier.informations.find(({ code }) => code === element.code);
  // Une question reposée attend une réponse plus récente qu'elle.
  return reponse && Date.parse(reponse.updated_at) >= Date.parse(element.created_at) ? "accepte" : "attendu";
}

/** Ce qui était demandé quand ce document a été déposé, et les types de pièces qui y répondent. */
export function demandeDuDocument(
  dossier: DossierSuivi,
  documentId: string
): { libelle: string; accepte: readonly PieceCode[] } | null {
  const origine = dossier.documents.find(({ id }) => id === documentId)?.element_id;
  const element = dossier.demandes.flatMap((demande) => demande.demande_elements).find(({ id }) => id === origine);
  if (!element) return null;
  const attente = formalite(dossier.formality_type)?.attentes.find(({ code }) => code === element.code);
  return { libelle: element.libelle, accepte: attente?.accepte ?? [] };
}

export type ElementPropose = {
  genre: "document" | "information";
  code: string;
  libelle: string;
  aide: string | null;
  destinataire: Destinataire;
  regle: string;
  provisoire: boolean;
  facultatif: boolean;
  /** Proposé, mais pas indispensable à l'étape actuelle : à cocher par une personne. */
  enPlus: boolean;
  /** Pourquoi une pièce déjà reçue doit être remplacée. */
  motif: string | null;
};

function manquantes(definition: FormaliteDefinition, dossier: DossierSuivi, evaluation: EvaluationDossier): InformationDefinition[] {
  const produit = evaluation.attentes.find(({ code }) => code === definition.informationsPour)?.statut;
  if (produit !== "a_venir") return [];
  return definition.informations.filter(
    (information) =>
      information.qui !== "equipe" &&
      !dossier.informations.some(({ code }) => code === information.code) &&
      !dejaLue(information, evaluation.faits)
  );
}

/** Tout ce qui manque à l'étape actuelle et n'a pas déjà été demandé. Rien d'une étape future. */
export function proposerDemande(dossier: DossierSuivi, evaluation: EvaluationDossier): ElementPropose[] {
  const definition = formalite(dossier.formality_type);
  if (!definition) return [];
  const suivis = suivreElements(dossier, evaluation);
  // Une demande au client ne compte plus si le cabinet a retiré son autorisation.
  const enCours = (code: string) =>
    suivis.some(
      (element) =>
        element.code === code &&
        element.etat === "attendu" &&
        (element.destinataire === "cabinet" || dossier.contact_autorise === true)
    );
  const versClient: Destinataire = dossier.contact_autorise ? "client" : "cabinet";

  const documents = evaluation.attentes
    .filter(({ statut, duClient, code }) => {
      if (enCours(code)) return false;
      if (statut === "a_fournir") return !enLecture(evaluation);
      return (statut === "a_remplacer" && duClient) || statut === "possible" || statut === "a_signer";
    })
    .map((attente): ElementPropose => {
      const definie = definition.attentes.find(({ code }) => code === attente.code)!;
      const motifs =
        attente.statut === "a_remplacer"
          ? evaluation.documents
              .filter(({ ecarte }) => !ecarte)
              .flatMap(({ pieces }) => pieces)
              .filter((piece) => definie.accepte.includes(piece.type) && enEcart(piece))
              .flatMap(({ controles }) => controles.filter(({ statut, leve }) => statut === "ecart" && !leve))
              .map(({ explication }) => explication)
          : [];
      return {
        genre: "document",
        code: attente.code,
        libelle: attente.label,
        // La personne sait qu'il faut un autre document, sans que lui soit montré ce qui y a été lu.
        aide: motifs.length > 0 ? `Le document déjà reçu ne convient pas : il en faut un autre. ${attente.description}` : attente.description,
        destinataire: versClient,
        regle: `${attente.regle.id} v${attente.regle.version}`,
        provisoire: attente.regle.provisoire,
        facultatif: false,
        enPlus: attente.statut === "possible" || attente.statut === "a_signer",
        motif: [...new Set(motifs)].join(" ") || null,
      };
    });

  const incertaines = new Set(dossier.informations.filter(estIncertaine).map(({ code }) => code));
  const informations = [
    ...manquantes(definition, dossier, evaluation),
    ...definition.informations.filter(({ code, qui }) => qui !== "equipe" && incertaines.has(code)),
  ]
    .filter(({ code }) => !enCours(code))
    .map((information): ElementPropose => ({
      genre: "information",
      code: information.code,
      libelle: information.question,
      aide: information.aide ?? null,
      // Le client ne sait pas : c'est au cabinet que la question peut être reposée.
      destinataire: information.qui === "cabinet" || incertaines.has(information.code) ? "cabinet" : versClient,
      regle: `${information.id} v${information.version}`,
      provisoire: information.validation !== "validee",
      facultatif: information.facultative === true,
      enPlus: incertaines.has(information.code),
      motif: incertaines.has(information.code) ? "Réponse reçue : « Ne sait pas »." : null,
    }));
  return [...documents, ...informations];
}

const enLecture = ({ documents }: EvaluationDossier) => documents.some(({ lecture }) => lecture === "en_cours");

export type Etape = { rang: number; total: number; label: string; terminee: boolean };

/** Étape de l'organigramme où se trouve le dossier, d'après les pièces reçues. */
export function etapeActuelle(dossier: DossierSuivi, evaluation: EvaluationDossier): Etape {
  const definition = formalite(dossier.formality_type);
  const etapes = definition?.etapes ?? [];
  const faite = (code: string) => {
    const attente = evaluation.attentes.find((a) => a.code === code);
    // Une question encore ouverte n'empêche pas d'avancer ; elle est suivie à part.
    return !attente || ["trouvee", "sans_objet", "a_determiner"].includes(attente.statut);
  };
  const manque = definition ? manquantes(definition, dossier, evaluation).some(({ facultative }) => !facultative) : false;
  const index = etapes.findIndex(({ attentes }, rang) => !attentes.every(faite) || (rang === 0 && manque));
  const rang = index < 0 ? etapes.length : index;
  return {
    rang: Math.min(rang + 1, etapes.length),
    total: etapes.length,
    label: etapes[rang]?.label ?? "Terminé",
    terminee: index < 0,
  };
}

/** Par qui le dossier avance. « legalgo » : traitement en cours, personne n'a rien à faire. */
export type Attendu = "equipe" | "client" | "cabinet" | "legalgo" | "personne";

export const ACTIONS = {
  trancher: "Contradictions à trancher",
  verifier: "Points à vérifier",
  demander: "Demandes à préparer",
  joindre: "Personnes à joindre",
  transmettre: "Liens à transmettre",
  decider: "Questions à trancher",
  avancer: "Étape à faire avancer",
  attendre_client: "En attente du client",
  attendre_cabinet: "En attente du cabinet",
  lire: "Lecture en cours",
  termine: "Terminés",
  a_calculer: "Nouveaux dossiers",
} as const;
export type Action = keyof typeof ACTIONS;

export type Suivi = {
  attendu: Attendu;
  priorite: number;
  action: Action;
  libelle: string;
  nombre: number;
  etape: string;
  /** Éléments que le cabinet doit fournir, quelle que soit l'action principale. */
  demandes_cabinet: number;
  /** Depuis quand la plus ancienne demande encore sans réponse attend. null : personne n'a rien à répondre. */
  demande_le: string | null;
};

type Doutes = {
  contradictions: number;
  points: number;
  documents: number;
  /** Les documents où se trouvent ces doutes. */
  fichiers: string[];
  reponses: number;
  questions: number;
};

/** Ce qui attend une décision de l'équipe. Une pièce déjà remplacée par une bonne n'en demande plus. */
export function compterDoutes(dossier: DossierSuivi, evaluation: EvaluationDossier): Doutes {
  const accepte = new Map(
    formalite(dossier.formality_type)?.attentes.map(({ code, accepte }) => [code, accepte as readonly string[]])
  );
  const aRegler = evaluation.documents
    .filter(({ ecarte }) => !ecarte)
    .flatMap(({ id, pieces }) => pieces.map((piece) => ({ id, piece })))
    .filter(({ piece }) => {
      if (piece.aVerifier.length === 0) return false;
      const concernees = evaluation.attentes.filter(({ code }) => accepte.get(code)?.includes(piece.type));
      // Remplacée par une autre pièce, ou à redemander au client : plus rien à vérifier ici.
      return !(
        concernees.length > 0 &&
        concernees.every(({ statut, duClient }) => statut === "trouvee" || (statut === "a_remplacer" && duClient))
      );
    });
  const nonReconnus = evaluation.documents.filter(
    ({ pieces, ecarte, lecture }) => pieces.length === 0 && !ecarte && lecture !== "en_cours"
  );
  const reposees = new Set(
    suivreElements(dossier, evaluation).filter(({ etat }) => etat === "attendu").map(({ code }) => code)
  );
  const lues = new Map(dossier.verifications.map(({ cible, empreinte }) => [cible, empreinte]));
  return {
    contradictions: evaluation.comparaisons.filter(({ statut, leve }) => statut === "ecart" && !leve).length,
    points:
      aRegler.reduce((total, { piece }) => total + piece.aVerifier.length, 0) +
      evaluation.comparaisons.filter(({ statut, leve }) => statut === "a_verifier" && !leve).length,
    documents: nonReconnus.length,
    fichiers: [...new Set([...aRegler, ...nonReconnus].map(({ id }) => id))],
    reponses: dossier.informations.filter(
      (information) =>
        (estIncertaine(information) && !reposees.has(information.code)) ||
        (information.code.startsWith("question:") &&
          information.origine !== "equipe" &&
          lues.get(cibleReponseLue(information.code)) !== information.updated_at)
    ).length,
    questions: evaluation.attentes.filter(({ statut, ouverte }) => statut === "a_determiner" && ouverte).length,
  };
}

const compte = (n: number, un: string, plusieurs: string) => (n > 1 ? `${n} ${plusieurs}` : `1 ${un}`);

export function lienActif(dossier: Pick<DossierSuivi, "liens_client">, now = new Date()): LienClient | null {
  return (
    dossier.liens_client.find(({ revoque_le, expire_le }) => !revoque_le && Date.parse(expire_le) > now.getTime()) ?? null
  );
}

/** Le premier document qui manque encore, dans l'ordre de l'étape. */
export const resteAFaire = (codes: readonly string[], { attentes }: EvaluationDossier) =>
  codes
    .flatMap((code) => attentes.find((attente) => attente.code === code) ?? [])
    .find(({ statut }) => !["trouvee", "sans_objet", "a_determiner"].includes(statut));

/**
 * Une question proposée n'est pas une demande : seules comptent celles qui sont parties. Le client n'a pu
 * répondre qu'à partir de son premier lien ; sans autorisation ou sans lien, il n'a rien reçu.
 */
function demandeSansReponse(dossier: DossierSuivi, attendus: readonly ElementSuivi[]): string | null {
  const instant = (date: string) => Date.parse(date);
  const premierLien = Math.min(...dossier.liens_client.map(({ created_at }) => instant(created_at)));
  const departs = attendus.flatMap(({ destinataire, created_at }) => {
    if (destinataire === "cabinet") return [instant(created_at)];
    return dossier.contact_autorise && Number.isFinite(premierLien) ? [Math.max(instant(created_at), premierLien)] : [];
  });
  return departs.length > 0 ? new Date(Math.min(...departs)).toISOString() : null;
}

export const alertesOuvertes = ({ alertes_courrier }: Pick<DossierSuivi, "alertes_courrier">) => (alertes_courrier ?? []).filter(({ reglee_le }) => !reglee_le);
const JOINDRE: Record<Alerte["genre"], (qui: string) => string> = {
  adresse_refusee: (qui) => `Adresse e-mail du ${qui} refusée`,
  indesirable: (qui) => `E-mail signalé comme indésirable par le ${qui}`,
  envoi_impossible: (qui) => `E-mail au ${qui} non parti`,
  envoi_incertain: (qui) => `Envoi au ${qui} interrompu`,
  relances_epuisees: (qui) => `Le ${qui} n'a pas répondu aux relances`,
  reponse_email: (qui) => `Réponse du ${qui} par e-mail à lire`,
  destinataire_absent: () => "Destinataire à désigner au cabinet",
  hors_essai: (qui) => `E-mail au ${qui} retenu par le mode essai`,
};

/** Une seule prochaine action par dossier, la plus urgente. */
export function suivre(dossier: DossierSuivi, evaluation: EvaluationDossier, now = new Date()): Suivi {
  const etape = etapeActuelle(dossier, evaluation);
  const attendus = suivreElements(dossier, evaluation).filter(({ etat }) => etat === "attendu");
  const client = attendus.filter(({ destinataire }) => destinataire === "client").length;
  const cabinet = attendus.length - client;
  const demandeLe = demandeSansReponse(dossier, attendus);
  const doutes = compterDoutes(dossier, evaluation);
  const aVerifier = doutes.points + doutes.documents + doutes.reponses;
  const aDemander = proposerDemande(dossier, evaluation).filter(({ enPlus, facultatif }) => !enPlus && !facultatif).length;

  const resultat = (attendu: Attendu, priorite: number, action: Action, libelle: string, nombre = 0): Suivi => ({
    attendu, priorite, action, libelle, nombre, etape: etape.label, demandes_cabinet: cabinet, demande_le: demandeLe,
  });

  if (doutes.contradictions > 0) {
    return resultat("equipe", 1, "trancher", compte(doutes.contradictions, "contradiction à trancher", "contradictions à trancher"), doutes.contradictions);
  }
  if (enLecture(evaluation)) return resultat("legalgo", 6, "lire", "Lecture des documents en cours");
  if (aVerifier > 0) return resultat("equipe", 2, "verifier", compte(aVerifier, "point à vérifier", "points à vérifier"), aVerifier);
  const [alerte] = alertesOuvertes(dossier);
  if (alerte) return resultat("equipe", 3, "joindre", JOINDRE[alerte.genre](alerte.destinataire === "client" ? "client" : "cabinet"), 1);
  if (aDemander > 0) return resultat("equipe", 3, "demander", compte(aDemander, "élément à demander", "éléments à demander"), aDemander);
  if (client > 0 && dossier.contact_autorise && !lienActif(dossier, now)) {
    return resultat("equipe", 3, "transmettre", "Lien sécurisé à transmettre au client", client);
  }
  if (client > 0 && dossier.contact_autorise) {
    return resultat("client", 5, "attendre_client", compte(client, "élément attendu du client", "éléments attendus du client"), client);
  }
  if (cabinet > 0) {
    return resultat("cabinet", 5, "attendre_cabinet", compte(cabinet, "élément attendu du cabinet", "éléments attendus du cabinet"), cabinet);
  }
  // L'autorisation a été retirée : la demande faite au client doit être refaite au cabinet.
  if (client > 0) return resultat("equipe", 3, "demander", "Demande à refaire au cabinet : contact du client non autorisé", client);
  if (doutes.questions > 0) {
    return resultat("equipe", 4, "decider", compte(doutes.questions, "question à trancher", "questions à trancher"), doutes.questions);
  }
  if (etape.terminee) return resultat("personne", 9, "termine", "Formalité terminée");

  const codes = formalite(dossier.formality_type)?.etapes[etape.rang - 1]?.attentes ?? [];
  const suite = resteAFaire(codes, evaluation);
  const verbe = suite?.statut === "a_signer" ? "À faire signer" : suite?.qui.startsWith("Légalgo") ? "À préparer" : "À obtenir";
  return resultat("equipe", 4, "avancer", suite ? `${verbe} : ${suite.label.toLowerCase()}` : "Étape à faire avancer");
}

/** Ce que voit la personne à qui l'on demande : ni les règles, ni ce qui a été lu, ni les réponses déjà données. */
export type ElementAffiche = Pick<ElementDemande, "id" | "genre" | "code" | "libelle" | "aide"> &
  Pick<InformationDefinition, "type" | "choix"> & {
    facultatif: boolean;
    etat: EtatElement;
    fichiers: number;
  };

export function afficherElements(formalityType: string, elements: readonly ElementSuivi[]): ElementAffiche[] {
  const definitions = formalite(formalityType)?.informations ?? [];
  return elements.map(({ id, genre, code, libelle, aide, etat, documents }) => {
    const definition = definitions.find((d) => genre === "information" && d.code === code);
    return {
      id, genre, code, libelle, aide, etat,
      type: definition?.type ?? "texte_long",
      choix: definition?.choix,
      facultatif: definition?.facultative === true,
      fichiers: documents.length,
    };
  });
}

/** Vérifie des réponses avant de les enregistrer : toutes sont valables, ou aucune n'est gardée. */
export function lireReponses(
  formalityType: string,
  brutes: unknown
): { valeurs: Record<string, string> } | { erreurs: Record<string, string> } {
  const definitions = formalite(formalityType)?.informations ?? [];
  const valeurs: Record<string, string> = {};
  const erreurs: Record<string, string> = {};
  for (const [code, brut] of Object.entries((brutes ?? {}) as Record<string, unknown>).slice(0, 60)) {
    const definition = definitions.find((d) => d.code === code) ?? null;
    if (!definition && !code.startsWith("question:")) erreurs[code] = "Question inconnue.";
    else {
      const lue = lireReponse(definition, String(brut));
      if ("erreur" in lue) erreurs[code] = lue.erreur;
      else valeurs[code] = lue.valeur;
    }
  }
  return Object.keys(erreurs).length > 0 ? { erreurs } : { valeurs };
}
