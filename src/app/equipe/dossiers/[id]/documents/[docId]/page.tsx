import type { Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { badge } from "@/components/dossier/badge";
import { DocumentActions, Telecharger } from "@/components/dossier/document-actions";
import { DocumentDetail, Lecture } from "@/components/dossier/document-detail";
import {
  HorsSujet,
  LectureStatut,
  libelleRelecture,
  pointsDuDocument,
  typeContredit,
} from "@/components/dossier/document-list";
import { ReprendreLectures, SuiviLecture } from "@/components/dossier/suivi-lecture";
import { CarteConsigne, type Consigne } from "@/components/equipe/prochaine-action";
import { requireEquipe } from "@/lib/auth/guards";
import { chargerDossier } from "@/lib/dossiers";
import { lectureIncertaine } from "@/lib/engine/analyse";
import { demandeDuDocument } from "@/lib/engine/demandes";
import { enEcart, type DocumentEvalue } from "@/lib/engine/evaluation";
import { pieceDefinition } from "@/lib/engine/pieces";
import { iaActive } from "@/lib/ia";
import styles from "@/components/dossier/dossier.module.css";

function consigne(document: DocumentEvalue, dossierId: string, suite: string): Consigne {
  const retour = { href: `/equipe/dossiers/${dossierId}`, label: "Retour au dossier" };
  if (document.ecarte) {
    return { titre: "Document écarté", texte: `Il ne compte plus. Suite du dossier : ${suite.toLowerCase()}.`, lien: retour };
  }
  if (document.lecture !== "lue" && document.pieces.length === 0) {
    return { titre: "Dites quel est ce document", texte: "Légalgo n'a pas pu le lire. Ouvrez-le, puis choisissez son type." };
  }
  if (document.pieces.length === 0) {
    return { titre: "Dites quel est ce document", texte: "Légalgo ne l'a pas reconnu. Ouvrez-le, puis choisissez son type ou écartez-le." };
  }
  if (typeContredit(document)) {
    return {
      titre: "Vérifiez le type de ce document",
      texte: "Le type choisi à la main ne correspond pas à ce que Légalgo a lu. Tant qu'il est faux, les questions posées plus bas le sont aussi.",
    };
  }
  const ecarts = document.pieces
    .filter(enEcart)
    .flatMap(({ controles }) => controles.filter(({ statut, leve }) => statut === "ecart" && !leve));
  if (ecarts.length > 0) {
    return {
      titre: "Ce document ne convient pas",
      texte: `${ecarts.map(({ explication }) => explication).join(" ")} Redemandez-le depuis le dossier. S'il convient quand même, cliquez « J'ai vérifié » plus bas.`,
      lien: { href: `/equipe/dossiers/${dossierId}#demande`, label: "Voir la demande" },
    };
  }
  const points = pointsDuDocument(document).length;
  if (points > 0) {
    return {
      titre: points > 1 ? `Répondez aux ${points} points marqués « ? »` : "Répondez au point marqué « ? »",
      texte: "Ouvrez le document, regardez, puis répondez plus bas. Légalgo n'a pas pu conclure seul.",
    };
  }
  return { titre: "Rien à faire sur ce document", texte: `Suite du dossier : ${suite.toLowerCase()}.`, lien: retour };
}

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
  const enCours = document.lecture === "en_cours";
  const demande = demandeDuDocument(charge.dossier, docId);
  const contredit = typeContredit(document);
  const types = document.pieces.map(({ label }) => label).join(", ");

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
        {document.pieces.length > 0 && !document.ecarte ? (
          <span className={`${badge.badge} ${points > 0 ? badge.attention : badge.succes}`}>
            {points > 1 ? `${points} points à vérifier` : points === 1 ? "1 point à vérifier" : "Rien à vérifier"}
          </span>
        ) : null}
      </div>
      <SuiviLecture actif={enCours} />
      <ReprendreLectures documentIds={document.jamaisLu ? [docId] : []} />
      {enCours ? null : <CarteConsigne consigne={consigne(document, id, charge.suivi.libelle)} />}

      <div className={styles.grid}>
        <div className={styles.column}>
          {document.ecarte ? null : (
            <DocumentDetail
              document={document}
              comparaisons={charge.evaluation.comparaisons}
              edition={{ dossierId: id }}
              fichier={fichier}
            />
          )}
          {document.analyse ? <Lecture analyse={document.analyse} technique={false} /> : null}
        </div>
        <div className={`${styles.column} ${styles.columnActions}`}>
          <section className={styles.card}>
            <h2 className={styles.cardTitle}>Quel est ce document ?</h2>
            <div className={styles.fichierLiens}>
              <a href={fichier} target="_blank" rel="noreferrer" className={styles.docLink}>
                Ouvrir
              </a>
              <Telecharger documentId={docId} nom={document.nom} />
            </div>
            <dl className={styles.typeInfos}>
              {demande ? (
                <div>
                  <dt>Ce qui était demandé</dt>
                  <dd>{demande.libelle}</dd>
                </div>
              ) : null}
              {contredit ? (
                <div>
                  <dt>Lu par Légalgo</dt>
                  <dd>{pieceDefinition(contredit).label}</dd>
                </div>
              ) : null}
              {types ? (
                <div>
                  <dt>{document.corrige ? "Choisi par l'équipe" : "Reconnu par Légalgo"}</dt>
                  <dd className={contredit ? styles.docError : undefined}>{types}</dd>
                </div>
              ) : null}
            </dl>
            {enCours ? null : (
              <>
                {document.ecarte ? null : (
                  <DocumentActions
                    documentId={docId}
                    nom={document.nom}
                    actuel={document.pieces.length === 1 ? document.pieces[0]!.type : null}
                    corrige={document.corrige}
                    attendus={demande?.accepte ?? []}
                    reconnu={contredit}
                    relire={libelleRelecture(document)}
                    iaPossible={iaActive() && document.analyse !== null && lectureIncertaine(document.analyse)}
                  />
                )}
                <div className={styles.ecarter}>
                  <HorsSujet dossierId={id} document={document} />
                  {document.ecarte ? null : (
                    <p className={styles.docMeta}>
                      S&apos;il ne sert pas à ce dossier. Une pièce encore nécessaire reste à demander.
                    </p>
                  )}
                </div>
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
