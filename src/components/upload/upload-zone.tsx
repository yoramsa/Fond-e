"use client";

import { useRef, useState } from "react";
import { Icone } from "@/components/ui/icone";
import { ALLOWED_EXTENSIONS, formatFileSize } from "@/lib/engine/documents";
import styles from "./upload.module.css";
import type { UploadItem } from "./use-uploads";

const ACCEPT = ALLOWED_EXTENSIONS.map((ext) => `.${ext}`).join(",");

function statut(item: UploadItem): string {
  switch (item.status) {
    case "en_attente":
      return "Prêt à envoyer";
    case "envoi":
      return "Envoi en cours";
    case "ok":
      return item.duplicate ? "Déposé. Un fichier du même nom existait déjà" : "Déposé";
    default:
      return item.error ?? "Envoi interrompu";
  }
}

export function UploadZone({
  items,
  onFiles,
  onRemove,
  onRetry,
}: {
  items: UploadItem[];
  onFiles: (files: FileList | null) => void;
  onRemove: (id: string) => void;
  onRetry?: (item: UploadItem) => void;
}) {
  const champ = useRef<HTMLInputElement>(null);
  const [survol, setSurvol] = useState(false);

  return (
    <div className={styles.depot}>
      <div
        className={`${styles.zone} ${survol ? styles.survol : ""}`}
        onDragOver={(event) => {
          event.preventDefault();
          setSurvol(true);
        }}
        onDragLeave={() => setSurvol(false)}
        onDrop={(event) => {
          event.preventDefault();
          setSurvol(false);
          onFiles(event.dataTransfer.files);
        }}
      >
        <button type="button" onClick={() => champ.current?.click()}>
          <Icone nom="upload-simple" />
          <b>
            <span className="ordi">Glissez vos fichiers ici, ou choisissez-les</span>
            <span className="tel">Photo ou fichier</span>
          </b>
          <small>PDF, photo ou Word, 20 Mo au plus par fichier</small>
        </button>
        <input
          ref={champ}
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
      </div>

      {items.length > 0 ? (
        <ul className={styles.liste} aria-live="polite">
          {items.map((item) => {
            const echec = item.status === "erreur" || item.status === "refuse";
            return (
              <li key={item.id} className={echec ? styles.echec : undefined}>
                {item.status === "envoi" ? <span className="tourne" /> : <Icone nom={echec ? "warning-circle" : item.status === "ok" ? "check-circle-fill" : "files"} />}
                <span>
                  <b className="coupe">{item.file.name}</b>
                  <small>
                    {statut(item)}
                    {echec ? "" : `, ${formatFileSize(item.file.size)}`}
                  </small>
                </span>
                {item.status === "erreur" && onRetry ? (
                  <button type="button" className="btn btn2 btnp" onClick={() => onRetry(item)}>
                    Réessayer
                  </button>
                ) : null}
                {item.status === "refuse" || item.status === "en_attente" ? (
                  <button type="button" className={styles.retirer} aria-label={`Retirer ${item.file.name}`} onClick={() => onRemove(item.id)}>
                    <Icone nom="x" />
                  </button>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
