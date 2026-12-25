import Link from "next/link";
import { notFound } from "next/navigation";
import { requireCabinetMember } from "@/lib/auth/guards";
import { chargerDossier } from "@/lib/dossiers";
import { UploadWidget } from "@/components/upload/upload-widget";
import { Comparaisons } from "@/components/dossier/controles";
import { DocumentList } from "@/components/dossier/document-list";
import { DossierEtat } from "@/components/dossier/dossier-etat";
import { DossierInfos } from "@/components/dossier/dossier-infos";
import { PiecesAttendues } from "@/components/dossier/pieces-attendues";
import { ReprendreLectures, SuiviLecture } from "@/components/dossier/suivi-lecture";
import styles from "./page.module.css";

export default async function DossierPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, cabinetId } = await requireCabinetMember();
  const charge = await chargerDossier(supabase, id, cabinetId);
  if (!charge) notFound();
  const { dossier, evaluation } = charge;

  return (
    <div>
      <Link href="/cabinet" className={styles.back}>
        ← Tous les dossiers
      </Link>
      <DossierEtat dossier={dossier} state={evaluation.state} />
      <SuiviLecture actif={evaluation.state.code === "lecture_en_cours"} />
      <ReprendreLectures
        documentIds={evaluation.documents.filter(({ jamaisLu }) => jamaisLu).map(({ id }) => id)}
      />

      <div className={styles.grid}>
        <div className={styles.column}>
          <PiecesAttendues evaluation={evaluation} dossierId={dossier.id} />
          <Comparaisons comparaisons={evaluation.comparaisons} edition={{ dossierId: dossier.id }} />
          <div className={styles.card}>
            <h2 className={styles.cardTitle}>Documents reçus ({dossier.documents.length})</h2>
            <DocumentList dossier={dossier} documents={evaluation.documents} edition />
            <h2 className={styles.cardTitle}>Ajouter des documents</h2>
            <UploadWidget cabinetId={cabinetId} dossierId={dossier.id} />
          </div>
        </div>
        <DossierInfos dossier={dossier} />
      </div>
    </div>
  );
}
