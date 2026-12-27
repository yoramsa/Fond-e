import type { ElementAffiche } from "@/lib/engine/demandes";
import type { NomIcone } from "@/components/ui/noms";

/** Nom court d'un élément, pour les listes. La question complète reste celle du moteur. */
const COURTS: Record<string, string> = {
  "information:denomination": "Le nom de la société",
  "information:sigle": "Le sigle",
  "information:activite": "L'activité",
  "information:siege_occupation": "Le siège de la société",
  "information:siege_adresse": "L'adresse du siège",
  "information:capital": "Le capital",
  "information:capital_verse": "La somme versée",
  "information:nombre_actions": "Le nombre d'actions",
  "information:apports": "Les apports",
  "information:president": "Le président",
  "information:pere": "Le père du président",
  "information:mere": "La mère du président",
  "information:situation_matrimoniale": "La situation matrimoniale",
  "information:cloture": "Le premier exercice",
  "information:regime_fiscal": "Le régime fiscal",
  "information:tva": "La TVA",
  "information:remuneration": "La rémunération",
};
export const titreCourt = ({ genre, code, libelle }: Pick<ElementAffiche, "genre" | "code" | "libelle">) =>
  COURTS[`${genre}:${code}`] ?? libelle;

/** « Le capital, le siège de la société ». */
export const enumerer = (elements: readonly Pick<ElementAffiche, "genre" | "code" | "libelle">[], suite = false): string =>
  elements
    .map(titreCourt)
    .map((titre, i) => (i > 0 || suite ? titre.replace(/^(Le|La|Les|L') ?/, (article) => article.toLowerCase()) : titre))
    .join(", ");

const CHOIX: Record<string, NomIcone> = {
  "Au domicile du président": "house-simple",
  "Dans un local loué": "storefront",
  "Dans une société de domiciliation": "buildings",
  "Chez un tiers": "handshake",
};
export const iconeChoix = (choix: string): NomIcone | null => CHOIX[choix] ?? null;

/** Le document déjà envoyé ne convient pas : le moteur le dit au début de l'aide. */
export const estARemplacer = ({ genre, aide }: Pick<ElementAffiche, "genre" | "aide">) =>
  genre === "document" && aide?.startsWith("Le document déjà reçu ne convient pas") === true;
