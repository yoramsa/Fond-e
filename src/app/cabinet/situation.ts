import type { NomIcone } from "@/components/ui/noms";
import type { Suivi } from "@/lib/engine/demandes";

/** Ce que le cabinet doit savoir, en une phrase : a-t-il quelque chose à faire, et sinon, qui s'en occupe. */
export function situation({ attendu, demandes_cabinet }: Pick<Suivi, "attendu" | "demandes_cabinet">): {
  ton: "vous" | "legalgo" | "client" | "termine";
  icone: NomIcone;
  label: string;
  titre: string;
  detail: string;
} {
  if (demandes_cabinet > 0) {
    return {
      ton: "vous",
      icone: "chat-centered-text",
      label: demandes_cabinet > 1 ? `À vous : ${demandes_cabinet} éléments` : "À vous : 1 élément",
      titre: "Nous avons besoin de vous",
      detail: demandes_cabinet > 1 ? `${demandes_cabinet} éléments, puis Légalgo reprend la suite.` : "Un seul élément, puis Légalgo reprend la suite.",
    };
  }
  if (attendu === "client") {
    return {
      ton: "client",
      icone: "hourglass",
      label: "Chez votre client",
      titre: "Votre client a la main. Vous n'avez rien à faire.",
      detail: "Légalgo lui a demandé des éléments et attend sa réponse.",
    };
  }
  if (attendu === "personne") {
    return {
      ton: "termine",
      icone: "seal-check",
      label: "Terminé",
      titre: "La formalité est terminée",
      detail: "Vous n'avez plus rien à faire.",
    };
  }
  return {
    ton: "legalgo",
    icone: "gear-six",
    label: "Légalgo s'en occupe",
    titre: "Tout avance. Vous n'avez rien à faire.",
    detail: "Légalgo s'en occupe. Si nous avons besoin de vous, ce sera affiché ici.",
  };
}
