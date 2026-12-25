import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Composeur } from "@/components/equipe/composeur";
import { requireEquipe } from "@/lib/auth/guards";
import { lireDossier } from "@/lib/dossiers";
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
  const { supabase } = await requireEquipe();
  const charge = await lireDossier(supabase, id);
  if (!charge) notFound();
  const { dossier, evaluation } = charge;
  const cabinet = await supabase.from("cabinets").select("name").eq("id", dossier.cabinet_id).maybeSingle();
  return (
    <Composeur
      dossierId={id}
      client={dossier.client_full_name}
      societe={dossier.company_name}
      cabinet={cabinet.data?.name ?? "Le cabinet"}
      proposes={proposerDemande(dossier, evaluation)}
      contactAutorise={dossier.contact_autorise === true}
      dejaVenu={lienActif(dossier) !== null}
      questionPosee={String(question ?? "").slice(0, 300)}
    />
  );
}
