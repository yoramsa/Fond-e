"use client";

import { useEffect } from "react";
import { RepondreDemande } from "@/components/demande/repondre";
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

export function FormulaireClient({ jeton, elements }: { jeton: string; elements: readonly ElementAffiche[] }) {
  // Signalée par la page affichée, pour qu'un simple aperçu du lien ne compte pas comme une ouverture.
  useEffect(() => {
    void visiterAction(jeton).catch(() => undefined);
  }, [jeton]);

  return (
    <RepondreDemande
      elements={elements}
      depot={(elementId) => depotClient(jeton, elementId)}
      envoyer={(reponses) => repondreClientAction(jeton, reponses)}
    />
  );
}
