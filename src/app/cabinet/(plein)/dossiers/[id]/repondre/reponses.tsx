"use client";

import type { Route } from "next";
import type { Suite } from "@/components/demande/fin";
import { Parcours } from "@/components/demande/parcours";
import { renseignerAction } from "@/components/dossier/actions";
import { depotMembre } from "@/components/upload/use-uploads";
import type { ElementAffiche } from "@/lib/engine/demandes";

export function ReponsesCabinet({
  cabinetId,
  dossierId,
  nom,
  reference,
  ...reste
}: {
  cabinetId: string;
  dossierId: string;
  nom: string;
  reference: string;
  elements: readonly ElementAffiche[];
  message: string | null;
  suite: Suite;
}) {
  return (
    <Parcours
      {...reste}
      titre={`${nom}, ${reference}`}
      accueil={
        <>
          Quelques réponses pour <mark>{nom}</mark>
        </>
      }
      origine="Vous avez choisi que Légalgo passe par vous, ou vous seul avez la réponse."
      quitter={`/cabinet/dossiers/${dossierId}` as Route}
      depot={(elementId) => depotMembre({ cabinetId, dossierId, elementId })}
      envoyer={(reponses) => renseignerAction(dossierId, reponses)}
    />
  );
}
