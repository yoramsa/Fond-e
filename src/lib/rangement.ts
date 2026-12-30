import type { NomIcone } from "@/components/ui/noms";
import type { DocumentClasse } from "@/lib/engine/classement";
import type { DocumentEvalue, EvaluationDossier } from "@/lib/engine/evaluation";
import { formalite } from "@/lib/engine/formalites";
import type { PieceCode } from "@/lib/engine/pieces";

/** Les documents d'un dossier, rangés pour qui les consulte. L'ordre est celui de l'affichage. */
export const RUBRIQUES = {
  transmis: { label: "Documents transmis", icone: "file-text" },
  prepares: { label: "Actes préparés", icone: "pencil-simple" },
  signes: { label: "Documents signés", icone: "pen-nib" },
  officiels: { label: "Documents officiels et livrables", icone: "seal-check" },
} as const satisfies Record<string, { label: string; icone: NomIcone }>;
export type Rubrique = keyof typeof RUBRIQUES;

const ACTES: ReadonlySet<PieceCode> = new Set([
  "statuts", "liste_souscripteurs", "declaration_non_condamnation", "acte_nomination", "procuration", "liste_beneficiaires_effectifs", "texte_annonce_legale", "lettre_mission",
]);
const OFFICIELS: ReadonlySet<PieceCode> = new Set(["attestation_depot_fonds", "attestation_annonce_legale", "extrait_kbis", "preuve_depot", "statuts_enregistres", "justificatif_beneficiaires"]);

/** Dans la bibliothèque, tous dossiers mêlés, la nature se lit sur le seul type reconnu. */
export const NATURES = {
  officiels: { label: "Documents officiels", icone: "seal-check" },
  actes: { label: "Actes", icone: "pen-nib" },
  pieces: { label: "Pièces fournies", icone: "file-text" },
  autres: { label: "Type à préciser", icone: "file" },
} as const satisfies Record<string, { label: string; icone: NomIcone }>;
export type Nature = keyof typeof NATURES;
export const natureDe = (type: PieceCode | null): Nature => (!type ? "autres" : OFFICIELS.has(type) ? "officiels" : ACTES.has(type) ? "actes" : "pieces");

/** La rubrique vient du type reconnu et de la signature constatée ; sans type, le document est seulement « transmis ». */
export function rubriqueDe(document: DocumentEvalue, formalityType: string, { attentes }: Pick<EvaluationDossier, "attentes">): Rubrique {
  const piece = document.ecarte ? undefined : document.pieces[0];
  if (!piece) return "transmis";
  const roles = attentes.filter(({ documentId }) => documentId === document.id).map(({ code }) => code);
  // Le Kbis d'une société présidente est une pièce fournie, pas le résultat de la formalité.
  if (OFFICIELS.has(piece.type)) return roles.includes("president_societe") ? "transmis" : "officiels";
  if (!ACTES.has(piece.type)) return "transmis";
  const attendusSignes = formalite(formalityType)?.attentes.filter(({ signee }) => signee).map(({ code }) => code) ?? [];
  const signe = piece.signature === "oui" || piece.signature === "electronique" || roles.some((code) => attendusSignes.includes(code));
  return signe ? "signes" : "prepares";
}

/** Un nom qui se comprend sans ouvrir le fichier. */
export const nomLisible = ({ type, libelle }: Pick<DocumentClasse, "type" | "libelle">, rubrique: Rubrique, fichier: string): string =>
  type === "statuts" ? (rubrique === "signes" ? "Statuts signés" : "Projet de statuts") : (libelle ?? fichier);
