"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import shared from "@/app/shared.module.css";
import styles from "./page.module.css";
import {
  getDocumentSignedUrlAction,
  readDocumentAction,
  setDocumentTypeAction,
  type DocumentActionResult,
} from "./actions";
import type { DocumentEvalue, PieceEvaluee } from "@/lib/engine/evaluation";
import { formatFileSize } from "@/lib/engine/documents";
import { PIECE_CODES, pieceDefinition } from "@/lib/engine/pieces";
import { formatDate } from "@/lib/format";

export type DocumentRow = {
  id: string;
  original_filename: string;
  size_bytes: number | null;
  created_at: string;
  evaluation: DocumentEvalue;
};

function Piece({ piece }: { piece: PieceEvaluee }) {
  return (
    <div className={styles.piece}>
      <div
        className={`${styles.pieceLabel} ${piece.points.length > 0 ? styles.pieceLabelPoints : ""}`}
      >
        {piece.label}
      </div>
      {piece.points.length > 0 ? (
        <ul className={styles.points}>
          {piece.points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      ) : null}
      {piece.informations.length > 0 ? (
        <details className={styles.lues}>
          <summary>Informations lues ({piece.informations.length})</summary>
          <dl>
            {piece.informations.map(({ label, valeur }) => (
              <div key={label} style={{ display: "contents" }}>
                <dt>{label}</dt>
                <dd>{valeur}</dd>
              </div>
            ))}
          </dl>
        </details>
      ) : null}
    </div>
  );
}

function Statut({ evaluation, lectureActive }: { evaluation: DocumentEvalue; lectureActive: boolean }) {
  if (evaluation.lecture === "en_cours") {
    return (
      <p className={styles.docStatus} role="status">
        Lecture en cours…
      </p>
    );
  }
  if (evaluation.pieces.length > 0) return null;
  if (evaluation.lecture === "echouee") {
    return <p className={`${styles.docStatus} ${styles.docError}`}>{evaluation.erreur}</p>;
  }
  if (evaluation.lecture === "lue") {
    return <p className={styles.docStatus}>Aucune pièce connue reconnue dans ce document.</p>;
  }
  return lectureActive ? <p className={styles.docStatus}>Pas encore lu.</p> : null;
}

export function DocumentList({
  documents,
  lectureActive,
}: {
  documents: DocumentRow[];
  lectureActive: boolean;
}) {
  const router = useRouter();
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [failure, setFailure] = useState<{ id: string; message: string } | null>(null);

  async function run(id: string, action: () => Promise<DocumentActionResult>) {
    setPendingId(id);
    setFailure(null);
    try {
      const result = await action();
      if (!result.success) setFailure({ id, message: result.error });
      router.refresh();
    } catch {
      setFailure({ id, message: "Connexion interrompue. Réessayez." });
    } finally {
      setPendingId(null);
    }
  }

  async function download(id: string): Promise<DocumentActionResult> {
    const result = await getDocumentSignedUrlAction(id);
    if ("error" in result) return { success: false, error: result.error };
    // Réponse servie en pièce jointe : le navigateur télécharge sans quitter la page.
    window.location.assign(result.url);
    return { success: true };
  }

  if (documents.length === 0) {
    return <p className={styles.docEmpty}>Aucun document déposé pour l&apos;instant.</p>;
  }

  const nameCount = new Map<string, number>();
  for (const { original_filename: name } of documents) {
    nameCount.set(name, (nameCount.get(name) ?? 0) + 1);
  }

  return (
    <div className={styles.docList}>
      {documents.map((doc) => {
        const { evaluation } = doc;
        const pending = pendingId === doc.id;
        return (
          <div key={doc.id} className={styles.docRow}>
            <div className={styles.docHead}>
              <div style={{ minWidth: 0 }}>
                <div className={styles.docName}>{doc.original_filename}</div>
                <div className={styles.docMeta}>
                  Déposé le {formatDate(doc.created_at)}
                  {doc.size_bytes ? ` · ${formatFileSize(doc.size_bytes)}` : ""}
                  {(nameCount.get(doc.original_filename) ?? 0) > 1
                    ? " · un autre fichier porte le même nom"
                    : ""}
                </div>
              </div>
              <button
                type="button"
                className={styles.docAction}
                disabled={pending}
                aria-label={`Télécharger ${doc.original_filename}`}
                onClick={() => void run(doc.id, () => download(doc.id))}
              >
                Télécharger
              </button>
            </div>

            {evaluation.pieces.map((piece, index) => (
              <Piece key={`${piece.type}-${index}`} piece={piece} />
            ))}
            <Statut evaluation={evaluation} lectureActive={lectureActive} />

            {evaluation.lecture !== "en_cours" ? (
              <div className={styles.docFooter}>
                <select
                  className={styles.typeSelect}
                  aria-label={`Type de ${doc.original_filename}`}
                  disabled={pending}
                  value=""
                  onChange={(event) => {
                    const value = event.target.value;
                    void run(doc.id, () =>
                      setDocumentTypeAction(doc.id, value === "annuler" ? null : value)
                    );
                  }}
                >
                  <option value="" disabled>
                    {evaluation.pieces.length > 0 ? "Corriger le type" : "Indiquer le type"}
                  </option>
                  {evaluation.corrige ? <option value="annuler">Annuler ma correction</option> : null}
                  {PIECE_CODES.map((code) => (
                    <option key={code} value={code}>
                      {pieceDefinition(code).label}
                    </option>
                  ))}
                </select>
                {lectureActive && evaluation.relancable ? (
                  <button
                    type="button"
                    className={`${shared.button} ${shared.buttonGhost} ${shared.buttonSmall}`}
                    disabled={pending}
                    onClick={() => void run(doc.id, () => readDocumentAction(doc.id))}
                  >
                    {evaluation.lecture === "a_lire" ? "Lire ce document" : "Relancer la lecture"}
                  </button>
                ) : null}
                {evaluation.corrige ? (
                  <span className={styles.docMeta}>Type indiqué par le cabinet</span>
                ) : null}
              </div>
            ) : null}
            {failure?.id === doc.id ? (
              <p role="alert" className={`${styles.docStatus} ${styles.docError}`}>
                {failure.message}
              </p>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
