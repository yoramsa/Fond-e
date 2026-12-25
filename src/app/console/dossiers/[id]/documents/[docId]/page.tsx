import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { DocumentDetail, Lecture } from "@/components/dossier/document-detail";
import { LectureStatut } from "@/components/dossier/document-list";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { chargerDossier } from "@/lib/dossiers";
import styles from "../../../../../cabinet/(espace)/dossiers/[id]/page.module.css";

/** La supervision voit ce que le moteur a fait et pourquoi, pas le fichier du client. */
export default async function ConsoleDocumentPage({
  params,
}: {
  params: Promise<{ id: string; docId: string }>;
}) {
  const { id, docId } = await params;
  const { supabase } = await requirePlatformAdmin();
  const charge = await chargerDossier(supabase, id);
  const document = charge?.evaluation.documents.find((item) => item.id === docId);
  if (!charge || !document) notFound();

  return (
    <div>
      <Link href={`/console/dossiers/${id}` as Route} className={styles.back}>
        ← {charge.dossier.client_full_name}
      </Link>
      <div className={styles.header}>
        <div className={styles.retrecit}>
          <h1 className={styles.docTitre}>{document.nom}</h1>
          <LectureStatut document={document} />
        </div>
      </div>
      <div className={styles.grid}>
        <div className={styles.column}>
          <DocumentDetail
            document={document}
            comparaisons={charge.evaluation.comparaisons}
            edition={null}
            fichier={null}
          />
        </div>
        {document.analyse ? <Lecture analyse={document.analyse} technique /> : null}
      </div>
    </div>
  );
}
