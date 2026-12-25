import { badge } from "@/components/dossier/badge";
import type { Suivi } from "@/lib/engine/demandes";

/** Ce que le cabinet doit savoir, en une phrase : a-t-il quelque chose à faire, et sinon, qui s'en occupe. */
export function situation({ attendu, demandes_cabinet }: Pick<Suivi, "attendu" | "demandes_cabinet">): {
  label: string;
  detail: string;
  style: string | undefined;
} {
  if (demandes_cabinet > 0) {
    return {
      label: demandes_cabinet > 1 ? `À vous : ${demandes_cabinet} éléments` : "À vous : 1 élément",
      detail: "Légalgo a besoin de vous pour continuer : répondez ci-dessous.",
      style: badge.attention,
    };
  }
  if (attendu === "client") {
    return {
      label: "Chez votre client",
      detail: "Légalgo a demandé des éléments à votre client et attend sa réponse. Vous n'avez rien à faire.",
      style: badge.neutre,
    };
  }
  if (attendu === "personne") {
    return { label: "Terminé", detail: "La formalité est terminée.", style: badge.succes };
  }
  return {
    label: "Légalgo s'en occupe",
    detail: "Légalgo traite le dossier. Vous n'avez rien à faire : si nous avons besoin de vous, ce sera affiché ici.",
    style: badge.neutre,
  };
}
