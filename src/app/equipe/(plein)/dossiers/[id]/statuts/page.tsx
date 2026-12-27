import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StatutsPlein } from "@/components/equipe/statuts";
import { nomDossier } from "@/lib/adresses";
import { requireEquipe } from "@/lib/auth/guards";
import { lireDossier } from "@/lib/dossiers";
import { preparerStatuts, relectureDemandee } from "@/lib/engine/statuts/preparer";

export const metadata: Metadata = { title: "Préparer les statuts" };

export default async function StatutsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireEquipe();
  const charge = await lireDossier(supabase, id);
  // Le seul modèle disponible est celui de la création de SASU.
  if (charge?.dossier.formality_type !== "creation_sasu") notFound();
  const { dossier, evaluation } = charge;
  const existant = evaluation.documents.find(({ ecarte, pieces }) => !ecarte && pieces.some(({ type }) => type === "statuts"));
  const signes = evaluation.documents.find(
    ({ ecarte, pieces }) => !ecarte && pieces.some(({ type, signature }) => type === "statuts" && (signature === "oui" || signature === "electronique"))
  );
  return (
    <StatutsPlein
      dossierId={id}
      cabinetId={dossier.cabinet_id}
      nom={nomDossier(dossier)}
      projet={preparerStatuts(dossier, evaluation)}
      existant={existant ? { id: existant.id, nom: existant.nom } : null}
      signes={signes ? { id: signes.id, nom: signes.nom } : null}
      direct={dossier.contact_autorise === true}
      capitalDepose={evaluation.attentes.some(({ code, statut }) => code === "depot_fonds" && statut === "trouvee")}
      chezCabinet={relectureDemandee(dossier, evaluation)?.etat === "attendu"}
    />
  );
}
