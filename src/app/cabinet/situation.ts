import { SIGNATURE_ATTENDUE, type Suivi } from "@/lib/engine/parcours";
import type { NomIcone } from "@/components/ui/noms";
import { depuis as dureeDepuis } from "@/lib/format";

/** Le travail de Légalgo vu du cabinet. Une étape qui dépend d'un organisme garde le libellé du moteur. */
const EN_COURS: Partial<Record<Suivi["action"], string>> = {
  a_calculer: "Prise en charge du dossier",
  lire: "Lecture des documents",
  trancher: "Vérification des documents",
  verifier: "Vérification des documents",
  demander: "Préparation d'une demande",
  joindre: "Reprise de contact",
  transmettre: "Lien du client à transmettre",
  decider: "Étude du dossier",
  regulariser: "Réponse au greffe en préparation",
  deposer: "Dépôt à l'INPI",
  cloturer: "Remise de vos documents",
};

/** Ce que le cabinet doit savoir, en une phrase : a-t-il quelque chose à faire, et sinon, qui s'en occupe. */
export function situation({
  attendu,
  demandes_cabinet,
  action,
  libelle,
  nombre = 0,
  depuis,
  creee = false,
}: Pick<Suivi, "attendu" | "demandes_cabinet"> & Partial<Pick<Suivi, "action" | "libelle" | "nombre">> & { depuis?: string; /** Le Kbis est accepté, le dossier pas encore clos. */ creee?: boolean }): {
  ton: "vous" | "legalgo" | "client" | "termine";
  icone: NomIcone;
  label: string;
  titre: string;
  detail: string;
  /** Ce qui retient le dossier en ce moment, dans une liste. Vide quand le reste suffit. */
  motif: string | null;
} {
  const duree = depuis ? dureeDepuis(depuis).toLowerCase() : null;
  if (demandes_cabinet > 0) {
    return {
      ton: "vous",
      icone: "chat-centered-text",
      label: demandes_cabinet > 1 ? `À vous : ${demandes_cabinet} éléments` : "À vous : 1 élément",
      titre: "Nous avons besoin de vous",
      detail: demandes_cabinet > 1 ? `${demandes_cabinet} éléments, puis Légalgo reprend la suite.` : "Un seul élément, puis Légalgo reprend la suite.",
      motif: attendu === "cabinet" ? duree && `Demandé ${duree}` : "Légalgo avance sur le reste",
    };
  }
  if (attendu === "client") {
    return {
      ton: "client",
      icone: "hourglass",
      label: "Chez votre client",
      titre: "Votre client a la main. Vous n'avez rien à faire.",
      detail: "Légalgo lui a demandé des éléments et attend sa réponse.",
      motif: [libelle === SIGNATURE_ATTENDUE ? "Signature en cours" : nombre > 1 ? `${nombre} éléments attendus` : nombre === 1 ? "1 élément attendu" : null, duree].filter(Boolean).join(", ") || null,
    };
  }
  if (attendu === "personne") {
    return {
      ton: "termine",
      icone: "seal-check",
      label: "Terminée",
      titre: "La formalité est terminée",
      detail: "Vos documents sont à télécharger. Vous n'avez plus rien à faire.",
      motif: null,
    };
  }
  return {
    ton: "legalgo",
    icone: "gear-six",
    label: "Légalgo s'en occupe",
    titre: "Tout avance. Vous n'avez rien à faire.",
    detail: "Légalgo s'en occupe. Si nous avons besoin de vous, ce sera affiché ici.",
    motif: creee ? "Société créée, dernières vérifications" : action ? EN_COURS[action] ?? libelle ?? null : null,
  };
}
