import type { Metadata, Route } from "next";
import { redirect } from "next/navigation";
import { nomDossier } from "@/lib/adresses";
import { evaluer } from "@/lib/dossiers";
import { preparerStatuts, relectureDemandee } from "@/lib/engine/statuts/preparer";
import { ouvrirPortail } from "@/lib/portail";
import { RelectureClient } from "./relecture";

export const metadata: Metadata = { title: "Relire les statuts", robots: { index: false, follow: false }, referrer: "same-origin" };

/** Le client relit les statuts seulement si l'équipe le lui a demandé, et que le cabinet accepte le contact direct. */
export default async function RelirePage({ params }: { params: Promise<{ acces: string }> }) {
  const { acces } = await params;
  const ouvert = await ouvrirPortail(acces);
  if (ouvert.etat !== "ouvert") redirect(`/portail/${acces}` as Route);
  const { dossier } = ouvert;
  const { evaluation } = evaluer(dossier);
  const demande = relectureDemandee(dossier, evaluation, "client");
  if (!demande) redirect(`/portail/${acces}` as Route);
  const projet = preparerStatuts(dossier, evaluation);
  const attendu = demande.etat === "attendu";
  return (
    <RelectureClient
      acces={acces}
      nom={nomDossier(dossier)}
      texte={attendu && projet.pret ? { paragraphes: projet.paragraphes, empreinte: projet.aValider } : null}
      reponse={attendu ? null : projet.validation?.remarque ? "correction" : "accord"}
    />
  );
}
