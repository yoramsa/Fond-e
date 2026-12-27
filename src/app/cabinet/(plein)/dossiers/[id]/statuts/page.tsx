import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { nomDossier } from "@/lib/adresses";
import { requireCabinetMember } from "@/lib/auth/guards";
import { chargerDossier } from "@/lib/dossiers";
import { preparerStatuts, relectureDemandee } from "@/lib/engine/statuts/preparer";
import { RelectureStatuts } from "./relecture";

export const metadata: Metadata = { title: "Relire les statuts" };

/** Le cabinet ne voit que le texte : ni les doutes du dossier, ni ce qui manque. */
export default async function RelirePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, cabinetId } = await requireCabinetMember();
  const charge = await chargerDossier(supabase, id, cabinetId);
  if (!charge) notFound();
  const { dossier, evaluation } = charge;
  const demande = relectureDemandee(dossier, evaluation);
  if (!demande) redirect(`/cabinet/dossiers/${id}`);
  const projet = preparerStatuts(dossier, evaluation);
  const attendu = demande.etat === "attendu";
  return (
    <RelectureStatuts
      dossierId={id}
      nom={nomDossier(dossier)}
      texte={attendu && projet.pret ? { paragraphes: projet.paragraphes, empreinte: projet.aValider } : null}
      reponse={attendu ? null : projet.validation?.remarque ? "correction" : "accord"}
    />
  );
}
