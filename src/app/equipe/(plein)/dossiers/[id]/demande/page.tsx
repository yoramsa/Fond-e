import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Composeur } from "@/components/equipe/composeur";
import { dossierEquipe } from "@/lib/dossiers";
import { lienActif, proposerDemande } from "@/lib/engine/demandes";

export const metadata: Metadata = { title: "Préparer une demande" };

export default async function DemandePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ question?: string }>;
}) {
  const [{ id }, { question }] = await Promise.all([params, searchParams]);
  const [charge] = await dossierEquipe(id);
  if (!charge) notFound();
  const { dossier, evaluation } = charge;
  return (
    <Composeur
      dossierId={id}
      client={dossier.client_full_name}
      societe={dossier.company_name}
      cabinet={dossier.cabinet?.name ?? "Le cabinet"}
      proposes={proposerDemande(dossier, evaluation)}
      contactAutorise={dossier.contact_autorise === true}
      dejaVenu={lienActif(dossier) !== null}
      questionPosee={String(question ?? "").slice(0, 300)}
    />
  );
}
