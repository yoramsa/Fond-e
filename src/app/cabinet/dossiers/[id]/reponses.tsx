"use client";

import { renseignerAction } from "@/components/dossier/actions";
import { RepondreDemande } from "@/components/demande/repondre";
import { depotMembre } from "@/components/upload/use-uploads";
import type { ElementAffiche } from "@/lib/engine/demandes";

export function ReponsesCabinet({
  cabinetId,
  dossierId,
  elements,
}: {
  cabinetId: string;
  dossierId: string;
  elements: readonly ElementAffiche[];
}) {
  return (
    <RepondreDemande
      elements={elements}
      depot={(elementId) => depotMembre({ cabinetId, dossierId, elementId })}
      envoyer={(reponses) => renseignerAction(dossierId, reponses)}
    />
  );
}
