import type { NomIcone } from "@/components/ui/noms";
import type { Suivi } from "@/lib/engine/demandes";
import { SIGNATURE_ATTENDUE } from "@/lib/engine/statuts/preparer";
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
};

/** Ce que le cabinet doit savoir, en une phrase : a-t-il quelque chose à faire, et sinon, qui s'en occupe. */
export function situation({
  attendu,
  demandes_cabinet,
  action,
  libelle,
  nombre = 0,
  depuis,
}: Pick<Suivi, "attendu" | "demandes_cabinet"> & Partial<Pick<Suivi, "action" | "libelle" | "nombre">> & { depuis?: string }): {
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
      motif: [libelle === SIGNATURE_ATTENDUE ? "Signature des statuts" : nombre > 1 ? `${nombre} éléments attendus` : nombre === 1 ? "1 élément attendu" : null, duree].filter(Boolean).join(", ") || null,
    };
  }
  if (attendu === "personne") {
    return {
      ton: "termine",
      icone: "seal-check",
      label: "À livrer et facturer",
      titre: "Il reste la livraison et la facturation",
      detail: "Les démarches sont faites. Vous n'avez rien à faire pour l'instant.",
      motif: null,
    };
  }
  return {
    ton: "legalgo",
    icone: "gear-six",
    label: "Légalgo s'en occupe",
    titre: "Tout avance. Vous n'avez rien à faire.",
    detail: "Légalgo s'en occupe. Si nous avons besoin de vous, ce sera affiché ici.",
    motif: action ? EN_COURS[action] ?? libelle ?? null : null,
  };
}
