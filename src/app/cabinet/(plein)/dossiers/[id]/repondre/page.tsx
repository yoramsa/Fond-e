import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { SuiviLecture } from "@/components/dossier/suivi-lecture";
import { rangEtape } from "@/components/ui/etapes";
import { nomDossier } from "@/lib/adresses";
import { requireCabinetMember } from "@/lib/auth/guards";
import { chargerDossier } from "@/lib/dossiers";
import { afficherElements, etapeActuelle, suivreElements } from "@/lib/engine/demandes";
import { documentsEnLecture } from "@/lib/engine/evaluation";
import { ReponsesCabinet } from "./reponses";

export const metadata: Metadata = { title: "Répondre à Légalgo" };

export default async function RepondrePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, cabinetId } = await requireCabinetMember();
  const charge = await chargerDossier(supabase, id, cabinetId);
  if (!charge) notFound();
  const { dossier, evaluation } = charge;
  const toutes = suivreElements(dossier, evaluation).filter(({ destinataire }) => destinataire === "cabinet");
  // Les statuts se relisent en entier, sur leur page.
  const demandes = toutes.filter(({ code }) => code !== "statuts_valides");
  const reste = (liste: typeof toutes) => liste.some(({ etat }) => etat === "attendu");
  if (reste(toutes) && !reste(demandes)) redirect(`/cabinet/dossiers/${id}/statuts`);
  if (demandes.length === 0) redirect(`/cabinet/dossiers/${id}`);
  const etape = etapeActuelle(dossier, evaluation);
  const lecture = evaluation.state.code === "lecture_en_cours";
  const message =
    dossier.demandes
      .filter((demande) => demande.destinataire === "cabinet" && !demande.annulee_le && demande.message)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))[0]?.message ?? null;
  return (
    <>
      <SuiviLecture documentIds={documentsEnLecture(evaluation)} />
      <ReponsesCabinet
        cabinetId={cabinetId}
        dossierId={id}
        nom={nomDossier(dossier)}
        elements={afficherElements(dossier.formality_type, demandes)}
        message={message}
        suite={{ etape: etape.label, rang: rangEtape(dossier.formality_type, etape.label), terminee: etape.terminee, lecture, pour: "cabinet" }}
      />
    </>
  );
}
