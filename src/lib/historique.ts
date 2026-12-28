import { codeValidation, formalite } from "@/lib/engine/formalites";
import type { NomIcone } from "@/components/ui/noms";
import { pluriel } from "@/lib/format";
import type { LigneHistorique } from "@/lib/repertoire";

/** Les faits que la base montre au cabinet (fonction `historique_cabinet`). */
export type TypeHistorique =
  | "dossier_cree"
  | "contact_client_autorise"
  | "contact_client_refuse"
  | "document_depose"
  | "document_lu"
  | "verification_humaine"
  | "demande_validee"
  | "demande_annulee"
  | "lien_client_cree"
  | "lien_client_coupe"
  | "lien_client_ouvert"
  | "reponses_recues"
  | "dossier_affecte";

const ICONES: Record<TypeHistorique, NomIcone> = {
  dossier_cree: "folder-plus",
  contact_client_autorise: "chat-centered-text",
  contact_client_refuse: "buildings",
  document_depose: "file-text",
  document_lu: "scan",
  verification_humaine: "check-circle",
  demande_validee: "paper-plane-tilt",
  demande_annulee: "x-circle",
  lien_client_cree: "link-simple",
  lien_client_coupe: "link-break",
  lien_client_ouvert: "eye",
  reponses_recues: "chat-centered-text",
  dossier_affecte: "user",
};
const AUTEURS: Record<LigneHistorique["role"], string> = {
  cabinet: "Votre cabinet",
  equipe: "Équipe Légalgo",
  client: "Votre client",
  administration: "Légalgo",
  systeme: "Légalgo",
  utilisateur: "Légalgo",
};

export type Fait = {
  id: string;
  dossierId: string;
  nom: string;
  icone: NomIcone;
  /** Premier et dernier instants, quand plusieurs faits semblables se suivent. */
  de: string;
  a: string;
  texte: string;
  auteur: string;
  /** Ce que ce fait a déclenché. */
  suite: string | null;
  details: string[];
  documents: { id: string; nom: string }[];
};

/** Une page d'historique, et d'où reprendre pour la suivante. */
export type SuiteHistorique = { faits: Fait[]; suite: string | null };

/** Actes de l'équipe enregistrés comme des informations du dossier : ils ne sont pas des réponses. */
function raconterReponses(role: LigneHistorique["role"], codes: readonly string[], formalityType: string): Pick<Fait, "texte" | "suite" | "details"> {
  const qui = role === "client" ? "Votre client" : role === "cabinet" ? "Votre cabinet" : "Légalgo";
  if (codes.includes("statuts_valides")) return { texte: `${qui} a répondu sur les statuts`, suite: "Légalgo prépare la suite selon cette réponse.", details: [] };
  if (codes.includes("signature_envoi")) return { texte: "Légalgo a noté l'envoi des statuts à la signature", suite: "Légalgo attend la version signée.", details: [] };
  if (codes.some((code) => code.startsWith(codeValidation("")))) return { texte: "Un document préparé par Légalgo a été relu", suite: null, details: [] };
  const definitions = formalite(formalityType)?.informations ?? [];
  const questions = codes.flatMap((code) => {
    const definition = definitions.find((d) => d.code === code);
    return definition ? (definition.qui === "equipe" ? [] : [definition.question]) : code.startsWith("question:") ? ["Réponse à une question de Légalgo"] : [];
  });
  if (role === "client" || role === "cabinet") {
    return { texte: `${qui} a donné ${pluriel(codes.length, "réponse", "réponses")}`, suite: "Légalgo les compare aux documents du dossier.", details: questions };
  }
  return { texte: "Légalgo a complété le dossier", suite: null, details: questions };
}

function raconter(faits: readonly LigneHistorique[], formalityType: string): Pick<Fait, "texte" | "suite" | "details"> {
  const { type, role, destinataire, elements } = faits[0]!;
  const n = faits.length;
  const qui = destinataire === "cabinet" ? "votre cabinet" : "votre client";
  switch (type) {
    case "dossier_cree":
      return { texte: "La formalité a été confiée à Légalgo", suite: "Légalgo prend le dossier en charge.", details: [] };
    case "contact_client_autorise":
      return { texte: "Légalgo peut s'adresser directement à votre client", suite: null, details: [] };
    case "contact_client_refuse":
      return { texte: "Légalgo passe par votre cabinet pour toute demande", suite: "Légalgo ne contacte pas votre client.", details: [] };
    case "document_depose":
      return { texte: n > 1 ? `${n} documents déposés` : "Un document déposé", suite: n > 1 ? "Légalgo les lit et les classe." : "Légalgo le lit et le classe.", details: [] };
    case "document_lu":
      return { texte: n > 1 ? `Légalgo a lu ${n} documents` : "Légalgo a lu un document", suite: "Les informations lues sont comparées au dossier.", details: [] };
    case "verification_humaine":
      return { texte: `L'équipe a vérifié ${pluriel(n, "point", "points")} du dossier`, suite: null, details: [] };
    case "demande_validee": {
      const nombre = elements?.length ?? 0;
      return {
        texte: nombre > 0 ? `Légalgo a préparé une demande de ${pluriel(nombre, "élément", "éléments")} pour ${qui}` : `Légalgo a préparé une demande pour ${qui}`,
        suite: destinataire === "cabinet" ? "Vous pouvez y répondre depuis la formalité." : "Il peut y répondre avec son lien sécurisé, sans compte.",
        details: elements ?? [],
      };
    }
    case "demande_annulee":
      return { texte: `Une demande faite à ${qui} a été annulée`, suite: "Ces éléments ne sont plus attendus.", details: elements ?? [] };
    case "lien_client_cree":
      return { texte: "Un lien sécurisé a été créé pour votre client", suite: "Il lui permet de répondre sans créer de compte.", details: [] };
    case "lien_client_coupe":
      return { texte: "Le lien de votre client a été désactivé", suite: null, details: [] };
    case "lien_client_ouvert":
      return { texte: "Votre client a ouvert son lien", suite: null, details: [] };
    case "reponses_recues":
      return raconterReponses(role, faits.flatMap(({ informations }) => informations ?? []), formalityType);
    case "dossier_affecte":
      return { texte: "Un responsable a été désigné chez Légalgo", suite: null, details: [] };
  }
}

/** Ces faits, à la suite et le même jour, se lisent mieux en une ligne. Aucun n'est caché : leur nombre est dit. */
const GROUPABLES = new Set<TypeHistorique>(["document_depose", "document_lu", "verification_humaine"]);
const jour = (iso: string) => new Date(iso).toLocaleDateString("sv-SE", { timeZone: "Europe/Paris" });

/** Du plus récent au plus ancien, dans les mots du cabinet. */
export function raconterHistorique(lignes: readonly LigneHistorique[], formalityType = "creation_sasu"): Fait[] {
  const groupes: LigneHistorique[][] = [];
  // Au même instant, l'ouverture du dossier vient avant le reste.
  const ordre = lignes.toSorted((a, b) => (a.le === b.le && a.dossier_id === b.dossier_id ? Number(a.type === "dossier_cree") - Number(b.type === "dossier_cree") : 0));
  for (const ligne of ordre) {
    const precedent = groupes.at(-1)?.[0];
    const suit =
      precedent &&
      GROUPABLES.has(ligne.type) &&
      precedent.type === ligne.type &&
      precedent.role === ligne.role &&
      precedent.dossier_id === ligne.dossier_id &&
      jour(precedent.le) === jour(ligne.le);
    if (suit) groupes.at(-1)!.push(ligne);
    else groupes.push([ligne]);
  }
  return groupes.map((groupe) => {
    const [recent] = groupe as [LigneHistorique, ...LigneHistorique[]];
    const documents = new Map(groupe.flatMap(({ document_id, document }) => (document_id && document ? [[document_id, document] as const] : [])));
    return {
      id: recent.id,
      dossierId: recent.dossier_id,
      nom: recent.nom,
      icone: ICONES[recent.type],
      de: groupe.at(-1)!.le,
      a: recent.le,
      auteur: recent.auteur ?? AUTEURS[recent.role],
      ...raconter(groupe, formalityType),
      documents: recent.type === "verification_humaine" ? [] : [...documents].map(([id, nom]) => ({ id, nom })),
    };
  });
}
