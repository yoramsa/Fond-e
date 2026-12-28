"use client";

import { Parcours } from "@/components/demande/parcours";
import type { Suite } from "@/components/demande/fin";
import type { Depot, UploadItem } from "@/components/upload/use-uploads";
import type { ElementAffiche } from "@/lib/engine/demandes";
import { demanderLecture } from "@/lib/lecture-demande";
import { clientAnonyme } from "@/lib/supabase/anonyme";
import { autoriserDepotAction, deposerAction, repondreClientAction, visiterAction } from "./actions";

function depotClient(acces: string, elementId: string): Depot {
  const fichier = ({ id, file }: UploadItem) => ({ elementId, uploadId: id, nom: file.name, taille: file.size });
  return {
    preparer: (item) => autoriserDepotAction(acces, fichier(item)),
    stockage: clientAnonyme,
    enregistrer: (item) => deposerAction(acces, fichier(item)),
    lire: (documentId) => demanderLecture(documentId, "locale", acces),
  };
}

export function ParcoursClient({
  acces,
  prenom,
  societe,
  cabinet,
  ...reste
}: {
  acces: string;
  prenom: string;
  /** Absent si la société n'a pas encore de nom, ou si la formalité n'est pas une création. */
  societe: string | null;
  cabinet: string;
  elements: readonly ElementAffiche[];
  message: string | null;
  suite: Suite;
}) {
  return (
    <Parcours
      {...reste}
      // Signalée au premier geste : un outil de sécurité qui affiche la page ne compte pas comme une ouverture.
      onCommencer={() => void visiterAction(acces).catch(() => undefined)}
      titre={`Créons ${societe ?? "votre société"}`}
      accueil={
        <>
          Bonjour {prenom}, créons <mark>{societe ?? "votre société"}</mark>
        </>
      }
      origine={`${cabinet} nous a confié la création de votre société.`}
      depot={(elementId) => depotClient(acces, elementId)}
      envoyer={(reponses) => repondreClientAction(acces, reponses)}
    />
  );
}
