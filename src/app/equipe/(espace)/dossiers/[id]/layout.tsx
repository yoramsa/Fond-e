import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LecturesOubliees } from "@/components/dossier/lectures-oubliees";
import { SuiviLecture } from "@/components/dossier/suivi-lecture";
import { EnTeteDossier } from "@/components/equipe/en-tete";
import { nomDossier } from "@/lib/adresses";
import { avec } from "@/lib/auth/guards";
import { dossierEquipe } from "@/lib/dossiers";
import { documentsEnLecture } from "@/lib/engine/evaluation";
import { formaliteLabel } from "@/lib/engine/formalites";
import { createClient } from "@/lib/supabase/server";

type Props = { children: React.ReactNode; params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Pick<Props, "params">): Promise<Metadata> {
  const { id } = await params;
  const [charge] = await dossierEquipe(id);
  return { title: charge ? nomDossier(charge.dossier) : "Dossier" };
}

export default async function DossierLayout({ children, params }: Props) {
  const { id } = await params;
  const supabase = await createClient();
  const [[charge], membres] = await avec(
    dossierEquipe(id),
    (async () => supabase.from("equipe_legalgo").select("user_id, nom").eq("actif", true).order("nom"))()
  );
  if (!charge) notFound();
  const { dossier, evaluation } = charge;
  const formalite = formaliteLabel(dossier.formality_type);
  return (
    <>
      <EnTeteDossier
        id={id}
        nom={nomDossier(dossier)}
        detail={`${dossier.company_name ? `${dossier.client_full_name}, ` : ""}${formalite.charAt(0).toLowerCase()}${formalite.slice(1)}, ${dossier.ref}`}
        court={dossier.company_name ? dossier.client_full_name : dossier.ref}
        responsable={dossier.responsable}
        membres={membres.data ?? []}
      />
      <SuiviLecture documentIds={documentsEnLecture(evaluation)} />
      <LecturesOubliees seul documentIds={evaluation.documents.filter(({ jamaisLu }) => jamaisLu).map((document) => document.id)} />
      {children}
    </>
  );
}
