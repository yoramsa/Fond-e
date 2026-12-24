import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCabinetMember } from "@/lib/auth/guards";
import { DOCUMENT_EVALUATION_SELECT, toDocumentBrut } from "@/lib/dossiers";
import { evaluerDossier } from "@/lib/engine/evaluation";
import { lectureConfiguree } from "@/lib/lecture/lire";
import { badge, BADGE_STYLE } from "@/components/dossier/badge";
import styles from "./page.module.css";
import { UploadWidget } from "@/components/upload/upload-widget";
import { isUuid } from "@/lib/engine/documents";
import { DocumentList } from "./document-list";
import { PiecesAttendues } from "@/components/dossier/pieces-attendues";
import { SuiviLecture } from "@/components/dossier/suivi-lecture";
import { DossierInfos } from "@/components/dossier/dossier-infos";

// Laisse aux lectures lancées depuis cette page le temps d'aboutir.
export const maxDuration = 300;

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
    .select(`${DOCUMENT_EVALUATION_SELECT}, original_filename, size_bytes, created_at`)
    .eq("dossier_id", id)
    .order("created_at", { ascending: false });

  if (documentsError) {
    throw new Error(`Lecture des documents impossible : ${documentsError.message}`);
  }

  const evaluation = evaluerDossier(dossier.formality_type, documents.map(toDocumentBrut));
  const { state } = evaluation;
  const evaluationById = new Map(evaluation.documents.map((item) => [item.id, item]));
  const lectureActive = lectureConfiguree();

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
            className={`${badge.badge} ${
              BADGE_STYLE[state.code]
            }`}
          >
            {state.label}
          </span>
          <p className={styles.stateDescription}>{state.description}</p>
        </div>
      </div>

      <SuiviLecture actif={state.code === "lecture_en_cours"} />

      <div className={styles.grid}>
        <div className={styles.column}>
          <PiecesAttendues evaluation={evaluation} />

          <div className={styles.card}>
            <h2 className={styles.cardTitle}>Documents reçus ({documents.length})</h2>
            {!lectureActive && documents.length > 0 ? (
              <p className={styles.notice}>
                La lecture automatique n&apos;est pas encore activée. Indiquez vous-même le type de
                chaque document.
              </p>
            ) : null}
            <DocumentList
              lectureActive={lectureActive}
              documents={documents.map((row) => ({
                id: row.id,
                original_filename: row.original_filename,
                size_bytes: row.size_bytes,
                created_at: row.created_at,
                evaluation: evaluationById.get(row.id)!,
              }))}
            />
            <h2 className={styles.cardTitle}>Ajouter des documents</h2>
            <UploadWidget cabinetId={cabinetId} dossierId={dossier.id} />
          </div>
        </div>

        <DossierInfos dossier={dossier} />
      </div>
    </div>
  );
}
