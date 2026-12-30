import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StatutsPlein } from "@/components/equipe/statuts";
import { nomDossier } from "@/lib/adresses";
import { avec } from "@/lib/auth/guards";
import { dossierEquipe } from "@/lib/dossiers";
import { isUuid } from "@/lib/engine/documents";
import { preparerStatuts, relectureDemandee } from "@/lib/engine/statuts/preparer";
import { createClient } from "@/lib/supabase/server";
import { lireVersions } from "@/lib/versions";

export const metadata: Metadata = { title: "Préparer les statuts" };

export default async function StatutsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const [[charge], gardees] = await avec(dossierEquipe(id), lireVersions(await createClient(), id));
  // Le seul modèle disponible est celui de la création de SASU.
  if (charge?.dossier.formality_type !== "creation_sasu") notFound();
  const { dossier, evaluation } = charge;
  const existant = evaluation.documents.find(({ ecarte, pieces }) => !ecarte && pieces.some(({ type }) => type === "statuts"));
  const attente = evaluation.attentes.find(({ code }) => code === "statuts_signes");
  const fichier = (cle: string | null | undefined) => {
    const document = cle ? evaluation.documents.find((d) => d.id === cle) : undefined;
    return document ? { id: document.id, nom: document.nom } : null;
  };
  const chez = (["cabinet", "client"] as const).find((destinataire) => relectureDemandee(dossier, evaluation, destinataire)?.etat === "attendu") ?? null;
  return (
    <StatutsPlein
      dossierId={id}
      cabinetId={dossier.cabinet_id}
      nom={nomDossier(dossier)}
      projet={preparerStatuts(dossier, evaluation)}
      existant={existant ? { id: existant.id, nom: existant.nom } : null}
      signes={fichier(attente?.documentId)}
      aComparer={fichier(attente?.aComparer)}
      direct={dossier.contact_autorise === true}
      capitalDepose={evaluation.attentes.some(({ code, statut }) => code === "depot_fonds" && statut === "trouvee")}
      chez={chez}
      {...gardees}
    />
  );
}
