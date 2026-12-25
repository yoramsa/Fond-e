"use client";

import { useEffect } from "react";
import { Parcours } from "@/components/demande/parcours";
import type { Suite } from "@/components/demande/fin";
import type { Depot, UploadItem } from "@/components/upload/use-uploads";
import type { ElementAffiche } from "@/lib/engine/demandes";
import { demanderLecture } from "@/lib/lecture-demande";
import { clientAnonyme } from "@/lib/supabase/anonyme";
import { autoriserDepotAction, deposerAction, repondreClientAction, visiterAction } from "./actions";

function depotClient(jeton: string, elementId: string): Depot {
  const fichier = ({ id, file }: UploadItem) => ({ elementId, uploadId: id, nom: file.name, taille: file.size });
  return {
    preparer: (item) => autoriserDepotAction(jeton, fichier(item)),
    stockage: clientAnonyme,
    enregistrer: (item) => deposerAction(jeton, fichier(item)),
    lire: (documentId) => demanderLecture(documentId, "locale", jeton),
  };
}

export function ParcoursClient({
  jeton,
  prenom,
  societe,
  cabinet,
  ...reste
}: {
  jeton: string;
  prenom: string;
  /** Absent si la société n'a pas encore de nom, ou si la formalité n'est pas une création. */
  societe: string | null;
  cabinet: string;
  elements: readonly ElementAffiche[];
  message: string | null;
  suite: Suite;
}) {
  // Signalée par la page affichée, pour qu'un simple aperçu du lien ne compte pas comme une ouverture.
  useEffect(() => {
    void visiterAction(jeton).catch(() => undefined);
  }, [jeton]);

  return (
    <Parcours
      {...reste}
      titre={`Créons ${societe ?? "votre société"}`}
      accueil={
        <>
          Bonjour {prenom}, créons <mark>{societe ?? "votre société"}</mark>
        </>
      }
      origine={`${cabinet} nous a confié la création de votre société.`}
      depot={(elementId) => depotClient(jeton, elementId)}
      envoyer={(reponses) => repondreClientAction(jeton, reponses)}
    />
  );
}
