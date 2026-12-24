import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCabinetMember } from "@/lib/auth/guards";
import { deriveDossierState } from "@/lib/engine/dossierState";
import styles from "./page.module.css";
import { UploadWidget } from "@/components/upload/upload-widget";
import { isUuid } from "@/lib/engine/documents";
import { DocumentList } from "./document-list";
import { DossierInfos } from "@/components/dossier/dossier-infos";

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

  const { data: documents, error: documentsError } = await supabase
    .from("documents")
    .select("id, original_filename, size_bytes, created_at")
    .eq("dossier_id", id)
    .order("created_at", { ascending: false });

  if (documentsError) {
    throw new Error(`Lecture des documents impossible : ${documentsError.message}`);
  }

  const state = deriveDossierState(documents.length);

  return (
    <div>
      <Link href="/cabinet" className={styles.back}>
        ← Tous les dossiers
      </Link>

      <div className={styles.header}>
        <div>
          <div className={styles.ref}>{dossier.ref}</div>
          <h1 className={styles.client}>{dossier.client_full_name}</h1>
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
          <h2 className={styles.cardTitle}>Documents reçus ({documents.length})</h2>
          <DocumentList documents={documents} />
          <h2 className={styles.cardTitle}>Ajouter des documents</h2>
          <UploadWidget cabinetId={cabinetId} dossierId={dossier.id} />
        </div>

        <DossierInfos dossier={dossier} />
      </div>
    </div>
  );
}
