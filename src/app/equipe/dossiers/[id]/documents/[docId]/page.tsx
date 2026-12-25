import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { badge } from "@/components/dossier/badge";
import { DocumentActions, Telecharger } from "@/components/dossier/document-actions";
import { DocumentDetail, Lecture } from "@/components/dossier/document-detail";
import { HorsSujet, LectureStatut, libelleRelecture, pointsDuDocument } from "@/components/dossier/document-list";
import { ReprendreLectures, SuiviLecture } from "@/components/dossier/suivi-lecture";
import { requireEquipe } from "@/lib/auth/guards";
import { chargerDossier } from "@/lib/dossiers";
import { lectureIncertaine } from "@/lib/engine/analyse";
import { iaActive } from "@/lib/ia";
import styles from "@/components/dossier/dossier.module.css";

export default async function DocumentPage({
  params,
}: {
  params: Promise<{ id: string; docId: string }>;
}) {
  const { id, docId } = await params;
  const { supabase } = await requireEquipe();
  const charge = await chargerDossier(supabase, id);
  const document = charge?.evaluation.documents.find((item) => item.id === docId);
  if (!charge || !document) notFound();

  const fichier = `/fichiers/${docId}`;
  const points = pointsDuDocument(document).length;

  return (
    <div>
      <Link href={`/equipe/dossiers/${id}` as Route} className={styles.back}>
        ← {charge.dossier.client_full_name}
      </Link>
      <div className={styles.header}>
        <div className={styles.retrecit}>
          <h1 className={styles.docTitre}>{document.nom}</h1>
          <LectureStatut document={document} />
        </div>
        {document.pieces.length > 0 ? (
          <span className={`${badge.badge} ${points > 0 ? badge.attention : badge.succes}`}>
            {points > 1 ? `${points} points à vérifier` : points === 1 ? "1 point à vérifier" : "Rien à vérifier"}
          </span>
        ) : null}
      </div>
      <SuiviLecture actif={document.lecture === "en_cours"} />
      <ReprendreLectures documentIds={document.jamaisLu ? [docId] : []} />

      <div className={styles.grid}>
        <div className={styles.column}>
          <DocumentDetail
            document={document}
            comparaisons={charge.evaluation.comparaisons}
            edition={{ dossierId: id }}
            fichier={fichier}
          />
        </div>
        <div className={`${styles.column} ${styles.columnActions}`}>
          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Document</h2>
            <div className={styles.fichierLiens}>
              <a href={fichier} target="_blank" rel="noreferrer" className={styles.docLink}>
                Ouvrir
              </a>
              <Telecharger documentId={docId} nom={document.nom} />
            </div>
            {document.lecture !== "en_cours" ? (
              <>
                <DocumentActions
                  documentId={docId}
                  nom={document.nom}
                  identifie={document.pieces.length > 0}
                  corrige={document.corrige}
                  relire={libelleRelecture(document)}
                  iaPossible={iaActive() && document.analyse !== null && lectureIncertaine(document.analyse)}
                />
                <HorsSujet dossierId={id} document={document} />
              </>
            ) : null}
          </section>
          {document.analyse ? <Lecture analyse={document.analyse} technique={false} /> : null}
        </div>
      </div>
    </div>
  );
}
