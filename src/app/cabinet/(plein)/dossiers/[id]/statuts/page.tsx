import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { nomDossier } from "@/lib/adresses";
import { dossierCabinet } from "@/lib/dossiers";
import { preparerStatuts, relectureDemandee } from "@/lib/engine/statuts/preparer";
import { RelectureCabinet } from "./relecture";

export const metadata: Metadata = { title: "Relire les statuts" };

/** Le cabinet ne voit que le texte : ni les doutes du dossier, ni ce qui manque. */
export default async function RelirePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [charge] = await dossierCabinet(id);
  if (!charge) notFound();
  const { dossier, evaluation } = charge;
  const demande = relectureDemandee(dossier, evaluation, "cabinet");
  if (!demande) redirect(`/cabinet/dossiers/${id}`);
  const projet = preparerStatuts(dossier, evaluation);
  const attendu = demande.etat === "attendu";
  return (
    <RelectureCabinet
      dossierId={id}
      nom={`${nomDossier(dossier)}, ${dossier.ref}`}
      texte={attendu && projet.pret ? { paragraphes: projet.paragraphes, empreinte: projet.aValider } : null}
      reponse={attendu ? null : projet.validation?.remarque ? "correction" : "accord"}
    />
  );
}
