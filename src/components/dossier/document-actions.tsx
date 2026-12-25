"use client";

import { useState } from "react";
import {
  getDocumentSignedUrlAction,
  setDocumentTypeAction,
} from "./actions";
import shared from "@/app/shared.module.css";
import { PIECE_CODES, pieceDefinition, type PieceCode } from "@/lib/engine/pieces";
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
  actuel,
  corrige,
  attendus,
  reconnu,
  relire,
  iaPossible,
}: {
  documentId: string;
  nom: string;
  /** Type retenu aujourd'hui ; null si le document n'est pas identifié ou en contient plusieurs. */
  actuel: PieceCode | null;
  corrige: boolean;
  /** Types qui répondent à ce qui était demandé : proposés en premier. */
  attendus: readonly PieceCode[];
  /** Type lu par Légalgo quand il contredit celui choisi par une personne. */
  reconnu: PieceCode | null;
  /** Libellé du bouton de relecture, ou null si relire ne changerait rien. */
  relire: string | null;
  iaPossible: boolean;
}) {
  const { run, pending, error } = useAction();
  const [demandeIa, setDemandeIa] = useState(false);
  const [choisi, setChoisi] = useState("");

  const changer = (type: string | null) =>
    void run(async () => {
      const result = await setDocumentTypeAction(documentId, type);
      // Le type choisi dit quelles informations chercher : le document est relu avec lui.
      // S'il n'y a rien de neuf à lire, le choix reste enregistré.
      if (result.success) await demanderLecture(documentId).catch(() => undefined);
      return result;
    });
  const options = (codes: readonly PieceCode[]) =>
    codes.map((code) => (
      <option key={code} value={code}>
        {pieceDefinition(code).label}
      </option>
    ));

  return (
    <div className={styles.actions}>
      {reconnu ? (
        <button
          type="button"
          className={`${shared.button} ${shared.buttonPrimary} ${shared.buttonSmall}`}
          disabled={pending}
          onClick={() => {
            setChoisi("");
            changer(null);
          }}
        >
          C&apos;est bien : {pieceDefinition(reconnu).label}
        </button>
      ) : null}
      <select
        className={styles.select}
        aria-label={`Type de ${nom}`}
        disabled={pending}
        value={pending && choisi ? choisi : (actuel ?? "")}
        onChange={(event) => {
          const { value } = event.target;
          setChoisi(value);
          changer(value === "annuler" ? null : value);
        }}
      >
        {actuel ? null : (
          <option value="" disabled>
            Choisir le type
          </option>
        )}
        {corrige ? <option value="annuler">Laisser Légalgo reconnaître</option> : null}
        {attendus.length > 0 ? (
          <>
            <optgroup label="Ce qui était demandé">{options(attendus)}</optgroup>
            <optgroup label="Autre document">{options(PIECE_CODES.filter((code) => !attendus.includes(code)))}</optgroup>
          </>
        ) : (
          options(PIECE_CODES)
        )}
      </select>
      {pending ? <span role="status">Enregistrement…</span> : null}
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
            d&apos;IA extérieur. Ne le faites que si le client l&apos;accepte.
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
