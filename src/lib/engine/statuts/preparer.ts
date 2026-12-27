import { resteAFaire, suivreElements, type DossierSuivi, type ElementSuivi, type Suivi } from "../demandes";
import { cibleCondition, type EvaluationDossier } from "../evaluation";
import { APPORTS, formalite, PRESIDENT } from "../formalites";
import { estUtilisable, type Information } from "../informations";
import { sha } from "../regles";
import { presenter } from "../valeurs";
import { MODELE, VERSION_MODELE } from "./modele";
import {
  A_LA_MAIN, blocagesDuDossier, dateLongue, enDate, jourMois, ORIGINE, ouvrirRecueil, pourFichier, rediger,
  type Blocage, type CaseStatuts, type Dossier, type Paragraphe,
} from "./recueil";
import type { Signature } from "./signature";

/**
 * Prépare le projet de statuts : remplit les cases du modèle avec ce que le dossier contient.
 * Rien n'est deviné. Une case vide est demandée à l'équipe ; une valeur seulement probable lui est
 * proposée, et ne compte qu'une fois enregistrée. Aucune rédaction par IA, aucune clause ajoutée.
 */
/** Où en est la validation : l'empreinte du texte validé, ou la correction demandée par le cabinet. */
type ValidationStatuts = { empreinte: string | null; remarque: string | null; par: "equipe" | "cabinet"; le: string } | null;

export type ProjetStatuts = {
  cases: CaseStatuts[];
  manquantes: CaseStatuts[];
  /** Ce qui empêche de rédiger, à régler ailleurs dans le dossier. */
  blocages: Blocage[];
  paragraphes: Paragraphe[];
  /** Change dès que le texte change : ce qui est déposé est exactement ce qui a été relu. */
  empreinte: string;
  nomFichier: string;
  pret: boolean;
  /** `definitif` : une personne a confirmé que l'expert-comptable a validé ce texte exact. `perimee` : le texte a changé depuis. */
  version: "provisoire" | "perimee" | "definitif";
  /** Empreinte du texte provisoire : c'est lui qu'on valide, la ville et la date viennent ensuite. */
  aValider: string;
  validation: ValidationStatuts;
  signature: Signature;
};

const CORRECTION = "À corriger : ";
export const demanderCorrection = (texte: string) => `${CORRECTION}${texte.trim()}`;

export function validationStatuts(informations: readonly Information[]): ValidationStatuts {
  const reponse = informations.find(({ code }) => code === "statuts_valides");
  if (!reponse || !estUtilisable(reponse) || reponse.origine === "client") return null;
  const remarque = reponse.valeur.startsWith(CORRECTION) ? reponse.valeur.slice(CORRECTION.length) : null;
  return { empreinte: remarque === null ? reponse.valeur : null, remarque, par: reponse.origine, le: reponse.updated_at };
}

/** La relecture demandée au cabinet, tant que la demande existe. */
export const relectureDemandee = (dossier: DossierSuivi, evaluation: EvaluationDossier): ElementSuivi | undefined =>
  suivreElements(dossier, evaluation).find(({ code, destinataire }) => code === "statuts_valides" && destinataire === "cabinet");

export function preparerStatuts(dossier: Dossier, evaluation: EvaluationDossier): ProjetStatuts {
  const recueil = ouvrirRecueil(dossier, evaluation);
  const { cases, valeurs, options, repondue, demander } = recueil;

  // La société
  const denomination = recueil.denomination();
  if (valeurs.sigle) options.add("sigle");
  recueil.objet();
  recueil.siege();
  recueil.tribunal();
  const cloture = demander("La société", "cloture");

  // Le capital
  const apports = demander("Le capital", "apports");
  const { c, v, n, unitaire } = recueil.capital();

  // L'associé et le président
  const qualite = recueil.qualite();
  const nomination = evaluation.attentes.find(({ code }) => code === "nomination");
  const separe = nomination?.reponse ?? null;
  cases.push({
    saisie: { genre: "condition", cible: cibleCondition("nomination") },
    groupe: "Le président",
    question: nomination?.question ?? "",
    type: "oui_non",
    connue: separe ? { valeur: separe === "oui" ? "Oui" : "Non", source: ORIGINE.equipe } : null,
    proposition: null,
  });
  // Quand le président est quelqu'un d'autre, sa date de naissance est celle que le moteur compare à la pièce d'identité.
  recueil.associe(qualite === PRESIDENT.autre);
  if (separe === "oui") options.add("separe");
  if (separe === "non" && qualite) {
    options.add("nomme");
    recueil.president();
  }
  const annees = recueil.mandat();
  if (options.has("nomme")) recueil.remuneration();

  valeurs.mandataire_nom_complet = demander("Avant l'immatriculation", "mandataire");
  valeurs.actes_accomplis = demander("Avant l'immatriculation", "actes_accomplis", null, { valeur: "Néant", source: "S'il n'y en a aucun" });

  const fin = cloture ? enDate(cloture) : null;
  const lendemain = fin && new Date(fin.getTime() + 86_400_000);
  const finFevrier = lendemain?.getUTCMonth() === 2 && lendemain.getUTCDate() === 1;
  valeurs.exercice_fin = fin && (finFevrier ? "dernier jour de février" : jourMois(fin));
  valeurs.exercice_debut = lendemain && jourMois(lendemain);
  valeurs.premier_exercice_cloture = fin && dateLongue(fin);

  // Blocages
  const blocages = blocagesDuDossier(dossier, evaluation);
  const informations = (texte: string) => blocages.push({ texte, suite: "/informations", label: "Corriger" });
  if (apports === APPORTS.biens) blocages.push({ texte: "Ce modèle ne prévoit que des apports en argent. Avec des biens, les statuts sont à rédiger à part.", suite: "/informations", label: "Voir la réponse" });
  if (c !== null && (c === 0 || c % 100 !== 0)) informations("Ce modèle demande un capital en euros entiers.");
  if (c && v !== null && (v > c || v * 2 < c)) informations(v > c ? "La somme à verser dépasse le capital." : "La somme à verser est inférieure à la moitié du capital.");
  if (n !== null && n < 2) informations("Ce modèle est écrit pour au moins deux actions.");
  else if (c && n && !unitaire) informations(`Le capital ne se divise pas en ${presenter("entier", String(n))} actions de même valeur.`);
  if (annees === 0) informations("La durée du mandat du président doit être d'au moins un an.");

  const manquantes = cases.filter(({ connue }) => connue === null);
  const pret = blocages.length === 0 && manquantes.length === 0;
  const projet = rediger(MODELE, valeurs, new Set([...options, "provisoire"]));
  const aValider = sha(JSON.stringify([VERSION_MODELE, projet]));

  // La version à signer : le même texte, sans ses mentions provisoires.
  const validation = validationStatuts(dossier.informations);
  const valide = validation?.empreinte ?? null;
  const version: ProjetStatuts["version"] = !valide ? "provisoire" : valide === aValider && pret ? "definitif" : "perimee";
  const [ville, date] = [repondue("signature_ville")?.valeur ?? "", repondue("signature_date")?.valeur ?? ""];
  const jour = enDate(date);
  valeurs.signature_ville = ville || A_LA_MAIN;
  valeurs.signature_date = jour ? dateLongue(jour) : A_LA_MAIN;
  const paragraphes = version === "definitif" ? rediger(MODELE, valeurs, new Set([...options, "definitif"])) : projet;
  const empreinte = sha(JSON.stringify([VERSION_MODELE, paragraphes]));
  const envoi = dossier.informations.find((information) => information.code === "signature_envoi" && estUtilisable(information));
  const signes = evaluation.attentes.some(({ code, statut }) => code === "statuts_signes" && statut === "trouvee");
  const signature: Signature = {
    ville,
    date,
    etat: signes ? "signee" : !envoi ? "a_envoyer" : version === "definitif" && envoi.valeur === empreinte ? "envoyee" : "a_renvoyer",
    lieu: envoi ? (repondue("signature_lieu")?.valeur ?? null) : null,
    envoyeeLe: envoi?.updated_at ?? null,
  };
  return {
    cases,
    manquantes,
    blocages,
    paragraphes,
    empreinte,
    nomFichier: `${version === "definitif" ? "Statuts à signer" : "Projet de statuts"} - ${pourFichier(denomination)}.docx`,
    pret,
    version,
    aValider,
    validation,
    signature,
  };
}

export const SIGNATURE_ATTENDUE = "Statuts envoyés, signature attendue";

/** Une fois les statuts envoyés à la signature, l'équipe n'a plus rien à faire sur eux : elle attend, ou passe au reste de l'étape. */
export function suivreSignature(dossier: Dossier, evaluation: EvaluationDossier, suivi: Suivi): Suivi {
  if (suivi.action !== "avancer" || suivi.etape !== "Signatures") return suivi;
  // Le texte n'est recomposé que si un envoi a été noté.
  if (!dossier.informations.some(({ code }) => code === "signature_envoi")) return suivi;
  if (preparerStatuts(dossier, evaluation).signature.etat !== "envoyee") return suivi;
  const codes = formalite(dossier.formality_type)!.etapes.find(({ label }) => label === suivi.etape)!.attentes;
  const reste = resteAFaire(codes.filter((code) => code !== "statuts_signes"), evaluation);
  return reste
    ? { ...suivi, libelle: `À préparer : ${reste.label.toLowerCase()}` }
    : { ...suivi, attendu: "client", priorite: 5, action: "attendre_client", libelle: SIGNATURE_ATTENDUE, nombre: 1 };
}
