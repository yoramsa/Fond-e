import { notFound } from "next/navigation";
import { Coherence } from "@/components/dossier/coherence";
import { Documents } from "@/components/dossier/documents";
import styles from "@/components/dossier/fiche.module.css";
import { DepotMembre } from "@/components/upload/upload-widget";
import { requireEquipe } from "@/lib/auth/guards";
import { lireDossier } from "@/lib/dossiers";
import { pluriel } from "@/lib/format";

export default async function DocumentsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireEquipe();
  const charge = await lireDossier(supabase, id);
  if (!charge) notFound();
  const { dossier, evaluation } = charge;
  return (
    <div className={styles.page}>
      <section className={styles.section} id="documents">
        <h2>{evaluation.documents.length === 0 ? "Documents" : pluriel(evaluation.documents.length, "document", "documents")}</h2>
        <Documents dossier={dossier} documents={evaluation.documents} edition />
      </section>
      <DepotMembre cabinetId={dossier.cabinet_id} dossierId={id} />
      <Coherence comparaisons={evaluation.comparaisons} dossierId={id} />
    </div>
  );
}
