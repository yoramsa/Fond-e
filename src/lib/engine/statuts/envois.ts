import type { EvaluationDossier } from "../evaluation";
import { codeEnvoi } from "../formalites";
import { estActe, preparerActe } from "./actes";
import { preparerStatuts } from "./preparer";
import type { Dossier } from "./recueil";
import type { Envoi } from "./signature";

/** Où en est l'envoi d'un document. Le texte n'est recomposé que si un envoi a été noté. */
export function etatEnvoi(code: string, dossier: Dossier, evaluation: EvaluationDossier): Envoi["etat"] | null {
  if (!dossier.informations.some((information) => information.code === codeEnvoi(code))) return null;
  if (code === "statuts_signes") return preparerStatuts(dossier, evaluation).signature.etat;
  return estActe(code) ? preparerActe(code, dossier, evaluation).envoi.etat : null;
}
