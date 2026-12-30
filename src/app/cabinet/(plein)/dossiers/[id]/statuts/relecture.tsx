"use client";

import type { Route } from "next";
import type { ComponentProps } from "react";
import { RelectureStatuts } from "@/components/demande/relecture";
import { relireStatutsAction } from "../../../../(espace)/dossiers/[id]/actions";

type Props = Pick<ComponentProps<typeof RelectureStatuts>, "nom" | "texte" | "reponse"> & { dossierId: string };

export function RelectureCabinet({ dossierId, ...reste }: Props) {
  return <RelectureStatuts {...reste} retour={`/cabinet/dossiers/${dossierId}` as Route} relire={(empreinte, correction) => relireStatutsAction(dossierId, empreinte, correction)} />;
}
