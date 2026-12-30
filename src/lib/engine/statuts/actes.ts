import type { EvaluationDossier } from "../evaluation";
import { codeValidation } from "../formalites";
import { sha } from "../regles";
import { MODELES, VERSION_ACTES } from "./modeles-actes";
import {
  blocagesDuDossier, dateLongue, enDate, lireDans, lireEnvoi, ouvrirRecueil, piecesDe, pourFichier, rediger,
  type Blocage, type CaseStatuts, type Dossier, type Paragraphe,
} from "./recueil";
import type { Envoi } from "./signature";

/**
 * Les autres documents que Légalgo prépare, comme les statuts : un modèle, les valeurs du dossier, et rien de deviné.
 * Chacun porte le code du document attendu auquel il répond.
 */
export type CodeActe = keyof typeof MODELES;
export const estActe = (code: string): code is CodeActe => Object.hasOwn(MODELES, code);

export type ProjetActe = {
  code: CodeActe;
  cases: CaseStatuts[];
  manquantes: CaseStatuts[];
  blocages: Blocage[];
  paragraphes: Paragraphe[];
  /** Change dès que le texte change : ce qui est téléchargé est exactement ce qui a été relu. */
  empreinte: string;
  /** Empreinte du texte provisoire : c'est lui qu'on valide. */
  aValider: string;
  nomFichier: string;
  pret: boolean;
  /** `definitif` : une personne a confirmé que l'expert-comptable a validé ce texte exact. `perimee` : il a changé depuis. */
  version: "provisoire" | "perimee" | "definitif";
  /** Parti à la signature, ou au journal pour l'annonce. */
  envoi: Envoi;
};

const NOMS: Record<CodeActe, string> = {
  souscripteurs: "Liste des souscripteurs",
  nomination: "Acte de nomination du président",
  non_condamnation: "Déclaration de non-condamnation",
  procuration: "Procuration",
  annonce_legale: "Texte de l'annonce légale",
};

export function preparerActe(code: CodeActe, dossier: Dossier, evaluation: EvaluationDossier): ProjetActe {
  const recueil = ouvrirRecueil(dossier, evaluation);
  const { cases, valeurs, options, repondue, demander } = recueil;
  const statut = (attendu: string) => evaluation.attentes.find((attente) => attente.code === attendu)?.statut;

  const blocages = blocagesDuDossier(dossier, evaluation);
  if (statut(code) === "sans_objet") {
    blocages.push({ texte: "Ce document n'est pas nécessaire dans ce dossier.", suite: "", label: "Voir le dossier" });
  } else if (blocages.length === 0) {
    if (code === "annonce_legale" && statut("statuts_signes") !== "trouvee") {
      blocages.push({ texte: "L'annonce se publie après la signature des statuts.", suite: "/statuts", label: "Voir les statuts" });
    } else if (statut("projet_statuts") !== "trouvee") {
      blocages.push({ texte: "Préparez d'abord les statuts.", suite: "/statuts", label: "Préparer les statuts" });
    }
  }

  const denomination = recueil.denomination();
  recueil.siege();
  const qualite = code === "souscripteurs" || code === "procuration" ? null : recueil.qualite();
  if (code !== "non_condamnation") {
    const { c, n, unitaire } = recueil.capital();
    if (c && n && !unitaire) blocages.push({ texte: "Le capital ne se divise pas en actions de même valeur.", suite: "/informations", label: "Corriger" });
  }

  switch (code) {
    case "souscripteurs":
      recueil.associe();
      break;
    case "nomination":
      recueil.associe();
      recueil.president();
      if (recueil.mandat() === 0) blocages.push({ texte: "La durée du mandat du président doit être d'au moins un an.", suite: "/informations", label: "Corriger" });
      recueil.remuneration("par les statuts");
      break;
    case "non_condamnation":
      if (qualite) recueil.declarant();
      break;
    case "procuration":
      recueil.associe();
      valeurs.formaliste_nom = demander("La formalité", "formaliste_nom");
      valeurs.formaliste_adresse = demander("La formalité", "formaliste_adresse");
      break;
    case "annonce_legale": {
      if (valeurs.sigle) options.add("sigle");
      // Dans un avis, l'objet tient sur une ligne.
      valeurs.objet = recueil.objet()?.replace(/\s*\n+\s*/g, " ").replace(/[\s.;]+$/, "");
      recueil.tribunal();
      recueil.president();
      // La date lue dans les statuts signés fait foi ; écrite à la main et illisible, elle est demandée.
      const date = lireDans(piecesDe(evaluation, "statuts"), "date_document")?.valeur ?? demander("Les statuts signés", "signature_date");
      valeurs.date_statuts = date ? dateLongue(enDate(date)!) : null;
      break;
    }
  }

  const manquantes = cases.filter(({ connue }) => connue === null);
  const pret = blocages.length === 0 && manquantes.length === 0;
  const projet = rediger(MODELES[code], valeurs, new Set([...options, "provisoire"]));
  const aValider = sha(JSON.stringify([code, VERSION_ACTES, projet]));
  const valide = repondue(codeValidation(code))?.valeur;
  const version = !valide ? "provisoire" : valide === aValider && pret ? "definitif" : "perimee";
  const paragraphes = version === "definitif" ? rediger(MODELES[code], valeurs, options) : projet;
  const empreinte = sha(JSON.stringify([code, VERSION_ACTES, paragraphes]));
  return {
    code, cases, manquantes, blocages, paragraphes, aValider, pret, version, empreinte,
    envoi: lireEnvoi(dossier.informations, code, statut(code) === "trouvee", version === "definitif", empreinte),
    nomFichier: `${NOMS[code]}${version === "definitif" ? "" : " (provisoire)"} - ${pourFichier(denomination)}.docx`,
  };
}
