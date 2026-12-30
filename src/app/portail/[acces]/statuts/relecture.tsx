"use client";

import type { ComponentProps } from "react";
import { RelectureStatuts } from "@/components/demande/relecture";
import { relireStatutsClientAction } from "../actions";

type Props = Pick<ComponentProps<typeof RelectureStatuts>, "nom" | "texte" | "reponse"> & { acces: string };

export function RelectureClient({ acces, ...reste }: Props) {
  return <RelectureStatuts {...reste} relire={(empreinte, correction) => relireStatutsClientAction(acces, empreinte, correction)} />;
}
