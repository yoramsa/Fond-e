import type { Route } from "next";
import Link from "next/link";
import type { DossierCharge } from "@/lib/dossiers";
import { formatFileSize } from "@/lib/engine/documents";
import { demandeDuDocument } from "@/lib/engine/demandes";
import { CIBLE_HORS_SUJET, type DocumentEvalue } from "@/lib/engine/evaluation";
import { pieceDefinition, type PieceCode } from "@/lib/engine/pieces";
import { formatDate } from "@/lib/format";
import styles from "./dossier.module.css";
import { badge } from "./badge";
import { DocumentActions, Telecharger } from "./document-actions";
import { Verifier } from "./reponses";

export function pointsDuDocument(document: DocumentEvalue): string[] {
  return document.pieces.flatMap((piece) => piece.aVerifier);
}

export function LectureStatut({ document }: { document: DocumentEvalue }) {
  switch (document.lecture) {
    case "en_cours":
      return (
        <p className={styles.docStatus} role="status">
          Lecture en cours…
        </p>
      );
    case "echouee":
      return <p className={`${styles.docStatus} ${styles.docError}`}>{document.erreur}</p>;
    case "a_lire":
      return <p className={styles.docStatus}>Pas encore lu.</p>;
    case "lue":
      if (document.ecarte) return <p className={styles.docStatus}>Écarté : il ne compte plus dans le dossier.</p>;
      return document.pieces.length === 0 ? (
        <p className={styles.docStatus}>Document non reconnu. Indiquez son type.</p>
      ) : null;
  }
}

const PAR = { cabinet: "par le cabinet", equipe: "par l'équipe", client: "par le client" } as const;

/** Met de côté un document qui ne concerne pas la formalité, ou annule ce choix. */
export function HorsSujet({ dossierId, document }: { dossierId: string; document: DocumentEvalue }) {
  return (
    <Verifier
      cible={{ dossierId, documentId: document.id, cible: CIBLE_HORS_SUJET }}
      leve={document.ecarte}
      label="Écarter ce document"
      fait="Écarté par l'équipe"
      annuler="Le reprendre"
    />
  );
}

/** Type lu par Légalgo, seulement s'il contredit celui choisi par une personne. */
export function typeContredit({ corrige, reconnus, pieces }: DocumentEvalue): PieceCode | null {
  if (!corrige || pieces.some(({ type }) => reconnus.includes(type))) return null;
  return reconnus[0] ?? null;
}

/** `edition` absent : lecture seule, pour la supervision. */
export function DocumentList({
  dossier,
  documents,
  edition = false,
}: {
  dossier: DossierCharge;
  documents: readonly DocumentEvalue[];
  edition?: boolean;
}) {
  if (documents.length === 0) {
    return <p className={styles.docEmpty}>Aucun document déposé pour l&apos;instant.</p>;
  }
  const base = `/${edition ? "equipe" : "console"}/dossiers/${dossier.id}/documents`;

  return (
    <div className={styles.docList}>
      {documents.map((document) => {
        const fichier = dossier.documents.find(({ id }) => id === document.id)!;
        const points = document.ecarte ? 0 : pointsDuDocument(document).length;
        const homonyme = documents.some(({ id, nom }) => id !== document.id && nom === document.nom);
        const demande = demandeDuDocument(dossier, document.id);
        const contredit = edition && !document.ecarte ? typeContredit(document) : null;
        const agir = edition && document.lecture !== "en_cours" && document.pieces.length === 0;
        return (
          <div key={document.id} className={styles.docRow}>
            <div className={styles.docHead}>
              <div className={styles.retrecit}>
                <Link href={`${base}/${document.id}` as Route} className={styles.docLink}>
                  {document.pieces.length > 0
                    ? document.pieces.map(({ label }) => label).join(", ")
                    : document.nom}
                </Link>
                <div className={styles.docMeta}>
                  {document.pieces.length > 0 ? `${document.nom} · ` : ""}
                  Déposé {PAR[fichier.origine]} le {formatDate(fichier.created_at)}
                  {fichier.size_bytes ? ` · ${formatFileSize(fichier.size_bytes)}` : ""}
                  {homonyme ? " · un autre fichier porte le même nom" : ""}
                </div>
                {demande ? <div className={styles.docMeta}>En réponse à : {demande.libelle}</div> : null}
              </div>
              {edition ? <Telecharger documentId={document.id} nom={document.nom} /> : null}
            </div>
            {contredit ? (
              <p className={`${styles.docStatus} ${styles.docError}`}>
                Type à vérifier : Légalgo y lit plutôt « {pieceDefinition(contredit).label} ».
              </p>
            ) : null}
            {document.pieces.length > 0 && document.lecture !== "en_cours" && !document.ecarte ? (
              <div className={styles.docFooter}>
                <span className={`${badge.badge} ${points > 0 ? badge.attention : badge.succes}`}>
                  {points > 1 ? `${points} points à vérifier` : points === 1 ? "1 point à vérifier" : "Rien à vérifier"}
                </span>
                <Link href={`${base}/${document.id}` as Route} className={styles.docMeta}>
                  Voir le détail
                </Link>
              </div>
            ) : null}
            <LectureStatut document={document} />
            {agir ? (
              <div className={styles.docFooter}>
                <DocumentActions
                  documentId={document.id}
                  nom={document.nom}
                  actuel={null}
                  corrige={document.corrige}
                  attendus={demande?.accepte ?? []}
                  reconnu={null}
                  relire={libelleRelecture(document)}
                  iaPossible={false}
                />
                <HorsSujet dossierId={dossier.id} document={document} />
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

export function libelleRelecture(document: DocumentEvalue): string | null {
  if (!document.relancable) return null;
  return document.lecture === "a_lire" ? "Lire ce document" : "Relancer la lecture";
}
