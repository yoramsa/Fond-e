import {
  alertesOuvertes, collecteTerminee, compte, compterDoutes, enLecture, lienActif, proposerDemande, resteAFaire, suivreElements,
  type Alerte, type DossierSuivi, type ElementSuivi,
} from "./demandes";
import { clotureActive, demandeDuGreffe, depotActif } from "./depot";
import type { EvaluationDossier } from "./evaluation";
import { formalite, type FaitEtape } from "./formalites";
import { accordStatuts } from "./statuts/preparer";
import { etatEnvoi } from "./statuts/envois";
import type { Dossier } from "./statuts/recueil";

/** Où en est un dossier dans les sept étapes, et la seule prochaine action. Tout est déduit des faits enregistrés. */
export type Etape = { rang: number; total: number; label: string; terminee: boolean };

const FAITS: Record<FaitEtape, (dossier: Dossier, evaluation: EvaluationDossier) => boolean> = {
  accord_statuts: accordStatuts,
  depot: (dossier) => depotActif(dossier) !== null,
  acceptation: (dossier) => depotActif(dossier)?.etat === "accepte",
  cloture: (dossier) => clotureActive(dossier) !== null,
};

/** Étape de l'organigramme où se trouve le dossier : la première dont un document ou un fait manque encore. */
export function etapeActuelle(dossier: Dossier, evaluation: EvaluationDossier): Etape {
  const etapes = formalite(dossier.formality_type)?.etapes ?? [];
  // Un dossier remis ne revient pas en arrière tant que personne ne l'a rouvert.
  const index = clotureActive(dossier)
    ? -1
    : etapes.findIndex(
        ({ attentes, faits = [] }, rang) =>
          (rang === 0 && !collecteTerminee(dossier, evaluation)) ||
          resteAFaire(attentes, evaluation) !== undefined ||
          !faits.every((fait) => FAITS[fait](dossier, evaluation))
      );
  const rang = index < 0 ? etapes.length : index;
  return { rang: Math.min(rang + 1, etapes.length), total: etapes.length, label: etapes[rang]?.label ?? "Terminé", terminee: index < 0 };
}

/**
 * Par qui le dossier avance. « legalgo » : traitement en cours, personne n'a rien à faire. « organisme » : le
 * journal ou le greffe a la main, l'équipe surveille.
 */
export type Attendu = "equipe" | "client" | "cabinet" | "legalgo" | "organisme" | "personne";

export const ACTIONS = {
  regulariser: "Demandes du greffe",
  trancher: "Contradictions à trancher",
  verifier: "Points à vérifier",
  demander: "Demandes à préparer",
  joindre: "Personnes à joindre",
  transmettre: "Liens à transmettre",
  decider: "Questions à trancher",
  avancer: "Étape à faire avancer",
  deposer: "Dépôts à faire à l'INPI",
  cloturer: "Dossiers à remettre",
  attendre_client: "En attente du client",
  attendre_cabinet: "En attente du cabinet",
  attendre_organisme: "En attente d'un organisme",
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

export const SIGNATURE_ATTENDUE = "Signature attendue";
export const PARUTION_ATTENDUE = "Parution de l'annonce attendue";
const GREFFE_ATTENDU = "Décision du greffe attendue";
export const ACCORD_A_OBTENIR = "À faire valider : projet de statuts";

/** Une seule prochaine action par dossier, la plus urgente. */
export function suivre(dossier: Dossier, evaluation: EvaluationDossier, now = new Date()): Suivi {
  const etape = etapeActuelle(dossier, evaluation);
  const attendus = suivreElements(dossier, evaluation).filter(({ etat }) => etat === "attendu");
  const client = attendus.filter(({ destinataire }) => destinataire === "client").length;
  const cabinet = attendus.length - client;
  const demandeLe = demandeSansReponse(dossier, attendus);

  const resultat = (attendu: Attendu, priorite: number, action: Action, libelle: string, nombre = 0): Suivi => ({
    attendu, priorite, action, libelle, nombre, etape: etape.label, demandes_cabinet: cabinet, demande_le: demandeLe,
  });
  if (clotureActive(dossier)) return { ...resultat("personne", 9, "termine", "Formalité terminée"), demandes_cabinet: 0, demande_le: null };
  // Le délai du greffe court : rien ne passe avant.
  if (demandeDuGreffe(dossier)) return resultat("equipe", 1, "regulariser", "Demande du greffe à traiter", 1);

  const doutes = compterDoutes(dossier, evaluation);
  const aVerifier = doutes.points + doutes.documents + doutes.reponses;
  const aDemander = proposerDemande(dossier, evaluation).filter(({ enPlus, facultatif }) => !enPlus && !facultatif).length;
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

  const { attentes: codes = [], faits = [] } = formalite(dossier.formality_type)?.etapes[etape.rang - 1] ?? {};
  // Personne ne va à la banque ni à la signature avec un texte que personne n'a accepté.
  if (faits.includes("accord_statuts") && !accordStatuts(dossier, evaluation)) return resultat("equipe", 4, "avancer", ACCORD_A_OBTENIR);

  const manquants = codes.filter((code) => resteAFaire([code], evaluation));
  const envois = new Map(manquants.map((code) => [code, etatEnvoi(code, dossier, evaluation)]));
  const suite = resteAFaire(manquants.filter((code) => envois.get(code) !== "envoyee"), evaluation);
  const partis = manquants.filter((code) => envois.get(code) === "envoyee");
  if (partis.includes("annonce_legale")) return resultat("organisme", 6, "attendre_organisme", PARUTION_ATTENDUE);
  if (suite?.code === "preuve_depot") return resultat("equipe", 3, "deposer", "Formalité à déposer à l'INPI");
  if (suite) {
    const verbe =
      suite.aComparer ? "À comparer au texte validé"
      : envois.get(suite.code) === "a_renvoyer" ? "À renvoyer"
      : suite.statut === "a_signer" ? "À faire signer"
      : suite.qui.startsWith("Légalgo") ? "À préparer"
      : "À obtenir";
    // Le Kbis ne se cherche qu'une fois le dossier accepté.
    if (faits.includes("acceptation") && depotActif(dossier)?.etat !== "accepte") return resultat("organisme", 6, "attendre_organisme", GREFFE_ATTENDU);
    return resultat("equipe", 4, "avancer", `${verbe} : ${suite.label.toLowerCase()}`);
  }
  if (partis.length > 0) return resultat("client", 5, "attendre_client", SIGNATURE_ATTENDUE, partis.length);
  if (faits.includes("depot")) return resultat("equipe", 3, "deposer", "Dépôt à l'INPI à noter");
  if (faits.includes("acceptation")) return resultat("organisme", 6, "attendre_organisme", GREFFE_ATTENDU);
  return resultat("equipe", 3, "cloturer", "Dossier à remettre au cabinet");
}
