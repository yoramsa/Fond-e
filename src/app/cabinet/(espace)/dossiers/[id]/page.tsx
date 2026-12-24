import { notFound } from "next/navigation";
import { requireCabinetMember } from "@/lib/auth/guards";
import { deriveDossierState } from "@/lib/engine/dossierState";
import { formaliteLabel } from "@/lib/engine/formalites";
import styles from "./page.module.css";
import { UploadWidget } from "@/components/upload/upload-widget";
import { isUuid } from "@/lib/engine/documents";
import { DocumentList } from "./document-list";
import { Journal } from "@/components/journal/journal";

export default async function DossierPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, cabinetId } = await requireCabinetMember();

  if (!isUuid(id)) {
    notFound();
  }

  const { data: dossier, error } = await supabase
    .from("dossiers")
    .select("id, ref, formality_type, client_full_name, client_email, company_name, created_at")
    .eq("id", id)
    .eq("cabinet_id", cabinetId)
    .maybeSingle();

  if (error) {
    throw new Error(`Lecture du dossier impossible : ${error.message}`);
  }

  if (!dossier) {
    notFound();
  }

  const [documentsResult, eventsResult] = await Promise.all([
    supabase
      .from("documents")
      .select("id, original_filename, size_bytes, created_at")
      .eq("dossier_id", id)
      .order("created_at", { ascending: false }),
    supabase
      .from("dossier_events")
      .select("id, category, message_human, detail, created_at")
      .eq("dossier_id", id)
      .order("created_at", { ascending: false }),
  ]);

  if (documentsResult.error || eventsResult.error) {
    throw new Error("Lecture des documents ou du journal impossible.");
  }

  const documentRows = documentsResult.data;
  const state = deriveDossierState(documentRows.length);

  return (
    <div>
      <div className={styles.header}>
        <div>
          <div className={styles.ref}>{dossier.ref}</div>
          <h1 className={styles.client}>{dossier.client_full_name}</h1>
          <div className={styles.meta}>
            <span>{formaliteLabel(dossier.formality_type)}</span>
            {dossier.company_name ? <span>{dossier.company_name}</span> : null}
            <span>{dossier.client_email}</span>
          </div>
        </div>
        <div>
          <span
            className={`${styles.badge} ${
              state.code === "nouveau" ? styles.badgeNouveau : styles.badgeDocuments
            }`}
          >
            {state.label}
          </span>
          <p className={styles.stateDescription}>{state.description}</p>
        </div>
      </div>

      <div className={styles.grid}>
        <div className={styles.card}>
          <h2 className={styles.cardTitle}>Documents</h2>
          <DocumentList documents={documentRows} />
          <UploadWidget cabinetId={cabinetId} dossierId={dossier.id} />
        </div>

        <div className={styles.card}>
          <h2 className={styles.cardTitle}>Journal</h2>
          <Journal events={eventsResult.data} />
        </div>
      </div>
    </div>
  );
}
