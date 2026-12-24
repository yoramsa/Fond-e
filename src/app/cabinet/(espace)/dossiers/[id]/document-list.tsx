"use client";

import { useState } from "react";
import styles from "./page.module.css";
import { getDocumentSignedUrlAction } from "./actions";
import { formatFileSize } from "@/lib/engine/documents";
import { formatDate } from "@/lib/format";

export type DocumentRow = {
  id: string;
  original_filename: string;
  size_bytes: number | null;
  created_at: string;
};

export function DocumentList({ documents }: { documents: DocumentRow[] }) {
  const [pendingId, setPendingId] = useState<string | null>(null);
  const [errorId, setErrorId] = useState<string | null>(null);

  async function download(id: string) {
    setPendingId(id);
    setErrorId(null);
    try {
      const result = await getDocumentSignedUrlAction(id);
      if ("url" in result) {
        // Réponse servie en pièce jointe : le navigateur télécharge sans quitter la page.
        window.location.assign(result.url);
      } else {
        setErrorId(id);
      }
    } catch {
      setErrorId(id);
    } finally {
      setPendingId(null);
    }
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
      {documents.map((doc) => (
        <div key={doc.id} className={styles.docRow}>
          <div style={{ minWidth: 0 }}>
            <div className={styles.docName}>{doc.original_filename}</div>
            <div className={styles.docMeta}>
              Déposé le {formatDate(doc.created_at)}
              {doc.size_bytes ? ` · ${formatFileSize(doc.size_bytes)}` : ""}
              {(nameCount.get(doc.original_filename) ?? 0) > 1
                ? " · un autre fichier porte le même nom"
                : ""}
              {errorId === doc.id ? " · lien indisponible, réessayez" : ""}
            </div>
          </div>
          <button
            type="button"
            className={styles.docAction}
            disabled={pendingId === doc.id}
            aria-label={`Télécharger ${doc.original_filename}`}
            onClick={() => void download(doc.id)}
          >
            {pendingId === doc.id ? "Préparation…" : "Télécharger"}
          </button>
        </div>
      ))}
    </div>
  );
}
