import { etapeActuelle } from "@/lib/engine/parcours";
import { ETAPES, rangEtape } from "@/components/ui/etapes";
import type { DossierEvalue } from "@/lib/dossiers";
import { codeEnvoi, estEnvoi, codeValidation, formalite } from "@/lib/engine/formalites";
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
  | "dossier_affecte"
  | "courriel_envoye"
  | "relance_envoyee"
  | "courriel_echec"
  | "adresse_client_corrigee"
  | "collaborateur_designe"
  | "depot_note"
  | "greffe_demande"
  | "greffe_reponse"
  | "depot_accepte"
  | "depot_rejete"
  | "dossier_cloture"
  | "dossier_rouvert";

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
  courriel_envoye: "envelope-simple",
  relance_envoyee: "envelope-simple",
  courriel_echec: "warning-circle",
  adresse_client_corrigee: "pencil-simple",
  collaborateur_designe: "user",
  depot_note: "bank",
  greffe_demande: "warning-circle",
  greffe_reponse: "paper-plane-tilt",
  depot_accepte: "seal-check",
  depot_rejete: "x-circle",
  dossier_cloture: "seal-check",
  dossier_rouvert: "arrow-counter-clockwise",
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
  /** Un événement qui compte pour le cabinet : le reste n'est montré que dans l'historique complet. */
  important: boolean;
  /** Le travail courant d'une journée, réuni en une ligne : chaque fait d'origine reste lisible ici. */
  travaux?: Fait[];
};

/** Les événements montrés d'abord. */
const RECENTS = 5;
export const essentiels = (faits: readonly Fait[]): Fait[] => faits.filter(({ important }) => important).slice(0, RECENTS);

/** Une page d'historique, et d'où reprendre pour la suivante. */
export type SuiteHistorique = { faits: Fait[]; suite: string | null };

/** Actes de l'équipe enregistrés comme des informations du dossier : ils ne sont pas des réponses. */
function raconterReponses(role: LigneHistorique["role"], codes: readonly string[], formalityType: string): Pick<Fait, "texte" | "suite" | "details"> {
  const qui = role === "client" ? "Votre client" : role === "cabinet" ? "Votre cabinet" : "Légalgo";
  if (codes.includes("statuts_conformes")) return { texte: "Légalgo a comparé les statuts signés au texte accepté", suite: null, details: [] };
  if (codes.includes("accord_recu_de")) return { texte: "Légalgo a noté l'accord reçu sur les statuts", suite: "Légalgo prépare la version à signer.", details: [] };
  if (codes.includes("statuts_valides")) return { texte: `${qui} a répondu sur les statuts`, suite: "Légalgo prépare la suite selon cette réponse.", details: [] };
  if (codes.includes("signature_envoi")) return { texte: "Légalgo a noté l'envoi des statuts à la signature", suite: "Légalgo attend la version signée.", details: [] };
  if (codes.includes(codeEnvoi("annonce_legale"))) return { texte: "Légalgo a noté l'envoi de l'annonce au journal", suite: "Légalgo attend l'attestation de parution.", details: [] };
  if (codes.some((code) => code.startsWith("envoi_"))) return { texte: "Légalgo a noté l'envoi d'un document à la signature", suite: "Légalgo attend la version signée.", details: [] };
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
        // Une demande au cabinet lui est visible aussitôt ; au client, elle passe par son lien : rien ne dit ici qu'il l'a reçue.
        texte: destinataire === "cabinet" ? `Légalgo vous a demandé ${nombre > 0 ? pluriel(nombre, "élément", "éléments") : "une réponse"}` : `Demande préparée pour votre client${nombre > 0 ? ` : ${pluriel(nombre, "élément", "éléments")}` : ""}`,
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
    case "courriel_envoye":
      return { texte: `E-mail envoyé à ${qui}`, suite: null, details: [] };
    case "relance_envoyee":
      return { texte: `Relance envoyée à ${qui}`, suite: null, details: [] };
    case "courriel_echec":
      return { texte: `Un e-mail à ${qui} n'a pas pu être remis`, suite: "Légalgo vérifie l'adresse.", details: [] };
    case "adresse_client_corrigee":
      return { texte: "L'adresse e-mail de votre client a été corrigée", suite: "Son ancien lien ne fonctionne plus.", details: [] };
    case "collaborateur_designe":
      return { texte: "Le destinataire des messages a changé dans votre cabinet", suite: null, details: [] };
    case "depot_note":
      return { texte: "La formalité a été déposée à l'INPI", suite: "Le greffe étudie le dossier.", details: [] };
    case "greffe_demande":
      return { texte: "Le greffe demande une correction", suite: "Légalgo prépare la réponse. Vous n'avez rien à faire, sauf demande de notre part.", details: [] };
    case "greffe_reponse":
      return { texte: "Légalgo a répondu au greffe", suite: "Le greffe reprend l'étude du dossier.", details: [] };
    case "depot_accepte":
      return { texte: "Le greffe a accepté le dossier", suite: "Légalgo récupère le Kbis.", details: [] };
    case "depot_rejete":
      return { texte: "Le greffe a rejeté le dépôt", suite: "Légalgo corrige le dossier et le dépose de nouveau.", details: [] };
    case "dossier_cloture":
      return { texte: "Tous les documents vous sont remis : la formalité est terminée", suite: null, details: [] };
    case "dossier_rouvert":
      return { texte: "Légalgo a rouvert la formalité", suite: null, details: [] };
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
      icone: ICONES[recent.type],
      de: groupe.at(-1)!.le,
      a: recent.le,
      auteur: recent.auteur ?? AUTEURS[recent.role],
      ...raconter(groupe, formalityType),
      documents: recent.type === "verification_humaine" ? [] : [...documents].map(([id, nom]) => ({ id, nom })),
      important: recent.type !== "demande_annulee",
    };
  });
}

/** Les pièces dont l'arrivée fait date. Le fait raconté est leur dépôt, à son heure ; rien n'est supposé au-delà. */
const REPERES: Record<string, string> = {
  projet_statuts: "Le projet de statuts est dans le dossier",
  depot_fonds: "L'attestation de dépôt du capital est arrivée",
  statuts_signes: "Les statuts signés sont arrivés",
  annonce_legale: "L'attestation de parution de l'annonce légale est arrivée",
  preuve_depot: "La preuve de dépôt à l'INPI est dans le dossier",
  statuts_enregistres: "Les statuts enregistrés sont arrivés",
  kbis: "Le Kbis est arrivé : la société est immatriculée",
};
export type Reperes = ReadonlyMap<string, { texte: string; suite: string | null }>;

/** Documents acceptés par le moteur pour une étape clé, avec l'étape que chacun a fait franchir. */
export function relever({ dossier, evaluation }: DossierEvalue): Reperes {
  const rang = rangEtape(dossier.formality_type, etapeActuelle(dossier, evaluation).label);
  const etapes = formalite(dossier.formality_type)?.etapes ?? [];
  return new Map(
    Object.entries(REPERES).flatMap(([code, texte]) => {
      const document = evaluation.attentes.find((attente) => attente.code === code && attente.statut === "trouvee")?.documentId;
      const seule = etapes.findIndex(({ attentes }) => attentes.length === 1 && attentes[0] === code);
      return document ? [[document, { texte, suite: seule >= 0 && seule + 1 < rang ? `Étape franchie : ${ETAPES[seule]}.` : null }] as const] : [];
    })
  );
}

/** Le dépôt, ce que dit le greffe et la remise : chaque fait compte, aucun ne se fond dans une journée. */
const FAIT_DATE = new Set<TypeHistorique>(["depot_note", "greffe_demande", "greffe_reponse", "depot_accepte", "depot_rejete", "dossier_cloture", "dossier_rouvert"]);
const porte = ({ informations }: LigneHistorique, code: string) => (informations ?? []).includes(code);
/** Ce qui mérite sa ligne, et ce qui s'y réunit dans la même journée. `null` : du travail courant. */
function sujet(ligne: LigneHistorique, reperes: Reperes): string | null {
  const { id, type, role, destinataire, document_id } = ligne;
  if (type === "dossier_cree" || FAIT_DATE.has(type)) return id;
  if (type === "document_depose") return reperes.has(document_id ?? "") ? id : null;
  if (type === "demande_validee" || type === "demande_annulee") return `${type}|${destinataire}`;
  // Ce qui est vraiment parti, ou n'a pas pu arriver : le cabinet le voit d'emblée.
  if (type === "courriel_envoye" || type === "relance_envoyee" || type === "courriel_echec" || type === "adresse_client_corrigee") return `${type}|${destinataire}`;
  if (type !== "reponses_recues") return null;
  if ((ligne.informations ?? []).some(estEnvoi)) return "signature";
  if (porte(ligne, "statuts_conformes") || porte(ligne, "accord_recu_de")) return id;
  // Une réponse saisie par l'équipe est son travail ; celle du client ou du cabinet est attendue.
  return role === "client" || role === "cabinet" ? `${porte(ligne, "statuts_valides") ? "statuts" : "reponses"}|${role}` : null;
}

/** Une journée de travail courant, en une ligne. */
function resumer(lignes: readonly LigneHistorique[], formalityType: string): Fait {
  const travaux = raconterHistorique(lignes, formalityType);
  const [recent] = travaux as [Fait, ...Fait[]];
  if (travaux.length === 1) return { ...recent, important: lignes[0]!.type === "document_depose" };
  const distincts = (...types: TypeHistorique[]) => new Set(lignes.flatMap(({ type, document_id }) => (types.includes(type) && document_id ? [document_id] : [])));
  const recus = distincts("document_depose");
  const examines = distincts("document_lu", "verification_humaine");
  const depots = new Set(lignes.filter(({ type }) => type === "document_depose").map(({ role, auteur }) => auteur ?? AUTEURS[role]));
  const tous = [...recus].every((id) => examines.has(id));
  const texte =
    recus.size > 0
      ? `${pluriel(recus.size, "document reçu", "documents reçus")}${examines.size === 0 ? "" : tous ? (recus.size > 1 ? " et examinés" : " et examiné") : `, ${pluriel(examines.size, "examiné", "examinés")}`}`
      : examines.size > 0
        ? `${pluriel(examines.size, "document examiné", "documents examinés")} par Légalgo`
        : "Légalgo a mis à jour le suivi du dossier";
  return {
    ...recent,
    icone: recus.size + examines.size > 0 ? "files" : recent.icone,
    de: travaux.at(-1)!.de,
    texte,
    auteur: depots.size === 1 ? [...depots][0]! : "",
    suite: null,
    details: [],
    documents: [],
    important: recus.size > 0,
    travaux,
  };
}

/**
 * Le suivi que lit le cabinet : demandes, réponses et étapes clés, réunies par journée ; le reste du travail en une
 * seule ligne. Aucun fait n'est retiré, il se déplie.
 */
export function raconterSuivi(lignes: readonly LigneHistorique[], reperes: Reperes = new Map(), formalityType = "creation_sasu"): Fait[] {
  const groupes = new Map<string, LigneHistorique[]>();
  for (const ligne of lignes) {
    const cle = `${ligne.dossier_id}|${jour(ligne.le)}|${sujet(ligne, reperes) ?? "courant"}`;
    groupes.set(cle, [...(groupes.get(cle) ?? []), ligne]);
  }
  return [...groupes.values()].map((groupe) => {
    const [recent] = groupe as [LigneHistorique, ...LigneHistorique[]];
    if (sujet(recent, reperes) === null) return { ...resumer(groupe, formalityType), suite: null };
    const [fait] = raconterHistorique([recent], formalityType) as [Fait, ...Fait[]];
    const repere = recent.type === "document_depose" ? reperes.get(recent.document_id ?? "") : undefined;
    if (repere) return { ...fait, ...repere, icone: "seal-check" as const };
    const seul = { ...fait, suite: null };
    if (groupe.length === 1) return seul;
    // Les mêmes demandes ou réponses de la journée : une ligne, et le détail de chacune.
    const elements = groupe.flatMap(({ elements: demandes }) => demandes ?? []);
    const informations = [...new Set(groupe.flatMap(({ informations: codes }) => codes ?? []))];
    const [ensemble] = raconterHistorique([{ ...recent, elements, informations }], formalityType) as [Fait, ...Fait[]];
    return { ...ensemble, suite: null, de: groupe.at(-1)!.le, details: [], travaux: raconterHistorique(groupe, formalityType) };
  });
}
