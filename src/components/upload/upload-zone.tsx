"use client";

import { useRef } from "react";
import shared from "@/app/shared.module.css";
import { ALLOWED_EXTENSIONS, formatFileSize } from "@/lib/engine/documents";
import type { UploadItem } from "./use-uploads";
import styles from "./upload.module.css";

const ACCEPT = ALLOWED_EXTENSIONS.map((ext) => `.${ext}`).join(",");

function statusText(item: UploadItem): string {
  switch (item.status) {
    case "en_attente":
      return "prêt à envoyer";
    case "envoi":
      return "envoi en cours…";
    case "ok":
      return item.duplicate ? "déposé (un fichier du même nom existait déjà)" : "déposé";
    default:
      return item.error ?? "échec";
  }
}

export function UploadZone({
  items,
  onFiles,
  onRemove,
  onRetry,
  compact = false,
}: {
  items: UploadItem[];
  onFiles: (files: FileList | null) => void;
  onRemove: (id: string) => void;
  onRetry?: (item: UploadItem) => void;
  /** Un seul bouton, sans rappel des formats : plusieurs dépôts sur la même page. */
  compact?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const small = `${shared.button} ${shared.buttonGhost} ${shared.buttonSmall}`;

  return (
    <div>
      <div
        className={compact ? styles.compact : styles.zone}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          onFiles(event.dataTransfer.files);
        }}
      >
        {compact ? null : <p className={styles.dragHint}>Glissez-déposez des fichiers ici, ou</p>}
        <button type="button" className={small} onClick={() => inputRef.current?.click()}>
          {compact ? "Ajouter un fichier ou une photo" : "Choisir des fichiers"}
        </button>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          accept={ACCEPT}
          aria-label="Documents"
          onChange={(event) => {
            onFiles(event.target.files);
            event.target.value = "";
          }}
        />
        {compact ? null : <p>PDF, JPG, PNG, HEIC, DOC, DOCX — 20 Mo maximum par fichier.</p>}
      </div>

      {items.length > 0 ? (
        <ul className={styles.list} aria-live="polite">
          {items.map((item) => (
            <li key={item.id} className={styles.row}>
              <div className={styles.info}>
                <div className={styles.name}>{item.file.name}</div>
                <div
                  className={
                    item.status === "erreur" || item.status === "refuse" ? styles.error : styles.meta
                  }
                >
                  {formatFileSize(item.file.size)} · {statusText(item)}
                </div>
              </div>
              {item.status === "erreur" && onRetry ? (
                <button type="button" className={small} onClick={() => onRetry(item)}>
                  Réessayer
                </button>
              ) : null}
              {item.status === "refuse" || item.status === "en_attente" ? (
                <button type="button" className={small} onClick={() => onRemove(item.id)}>
                  Retirer
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
