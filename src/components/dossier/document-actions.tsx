"use client";

import { useState } from "react";
import {
  getDocumentSignedUrlAction,
  setDocumentTypeAction,
} from "@/app/cabinet/(espace)/dossiers/[id]/actions";
import shared from "@/app/shared.module.css";
import { PIECE_CODES, pieceDefinition } from "@/lib/engine/pieces";
import { demanderLecture } from "@/lib/lecture-demande";
import styles from "./document-actions.module.css";
import { useAction } from "./use-action";

const petit = `${shared.button} ${shared.buttonGhost} ${shared.buttonSmall}`;

export function Telecharger({ documentId, nom }: { documentId: string; nom: string }) {
  const { run, pending, error } = useAction();
  return (
    <span className={styles.telecharger}>
      <button
        type="button"
        className={styles.lien}
        disabled={pending}
        aria-label={`Télécharger ${nom}`}
        onClick={() =>
          void run(async () => {
            const result = await getDocumentSignedUrlAction(documentId);
            if ("error" in result) return { success: false, error: result.error };
            // Réponse servie en pièce jointe : le navigateur télécharge sans quitter la page.
            window.location.assign(result.url);
            return { success: true };
          })
        }
      >
        Télécharger
      </button>
      {error ? <span role="alert">{error}</span> : null}
    </span>
  );
}

export function DocumentActions({
  documentId,
  nom,
  identifie,
  corrige,
  relire,
  iaPossible,
}: {
  documentId: string;
  nom: string;
  identifie: boolean;
  corrige: boolean;
  /** Libellé du bouton de relecture, ou null si relire ne changerait rien. */
  relire: string | null;
  iaPossible: boolean;
}) {
  const { run, pending, error } = useAction();
  const [demandeIa, setDemandeIa] = useState(false);

  return (
    <div className={styles.actions}>
      <select
        className={styles.select}
        aria-label={`Type de ${nom}`}
        disabled={pending}
        value=""
        onChange={(event) => {
          const { value } = event.target;
          void run(async () => {
            const result = await setDocumentTypeAction(documentId, value === "annuler" ? null : value);
            // Le type choisi dit quelles informations chercher : le document est relu avec lui.
            // S'il n'y a rien de neuf à lire, le choix reste enregistré.
            if (result.success) await demanderLecture(documentId).catch(() => undefined);
            return result;
          });
        }}
      >
        <option value="" disabled>
          {identifie ? "Corriger le type" : "Indiquer le type"}
        </option>
        {corrige ? <option value="annuler">Annuler ma correction</option> : null}
        {PIECE_CODES.map((code) => (
          <option key={code} value={code}>
            {pieceDefinition(code).label}
          </option>
        ))}
      </select>
      {relire ? (
        <button
          type="button"
          className={petit}
          disabled={pending}
          onClick={() => void run(() => demanderLecture(documentId))}
        >
          {relire}
        </button>
      ) : null}
      {iaPossible && !demandeIa ? (
        <button type="button" className={petit} onClick={() => setDemandeIa(true)}>
          Demander l&apos;aide d&apos;une IA
        </button>
      ) : null}
      {demandeIa ? (
        <div className={styles.accord} role="group" aria-label="Accord avant envoi à une IA">
          <p>
            Le texte de ce document, avec ses données personnelles, sera envoyé à un fournisseur
            d&apos;IA extérieur. Ne le faites que si votre client l&apos;accepte.
          </p>
          <button
            type="button"
            className={petit}
            disabled={pending}
            onClick={() =>
              void run(() => demanderLecture(documentId, "ia")).then(() => setDemandeIa(false))
            }
          >
            Envoyer ce document
          </button>
          <button type="button" className={styles.lien} onClick={() => setDemandeIa(false)}>
            Annuler
          </button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className={styles.erreur}>
          {error}
        </p>
      ) : null}
    </div>
  );
}
