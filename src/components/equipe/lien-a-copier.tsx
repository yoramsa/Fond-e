"use client";

import { useState } from "react";
import shared from "@/app/shared.module.css";
import styles from "./equipe.module.css";

/** Copie un texte et le dit. `principal` : l'action attendue ; sinon, une solution de rechange. */
export function Copier({ texte, label, principal = false }: { texte: string; label: string; principal?: boolean }) {
  const [etat, setEtat] = useState<"" | "copie" | "echec">("");
  return (
    <>
      <button
        type="button"
        className={principal ? `${shared.button} ${shared.buttonPrimary} ${shared.buttonSmall}` : styles.bouton}
        onClick={() =>
          void navigator.clipboard.writeText(texte).then(
            () => setEtat("copie"),
            () => setEtat("echec")
          )
        }
      >
        {etat === "copie" ? "Copié" : label}
      </button>
      {etat === "echec" ? (
        <p role="alert" className={styles.texte}>
          Copie impossible : sélectionnez le texte ci-dessus.
        </p>
      ) : null}
    </>
  );
}

/** Lien secret, montré une seule fois. Aucun e-mail ne part : l'équipe le transmet elle-même. */
export function LienACopier({
  chemin,
  consigne,
  message,
}: {
  chemin: string;
  consigne: string;
  /** Message prêt à envoyer, lien compris. */
  message?: (lien: string) => string;
}) {
  const lien = `${window.location.origin}${chemin}`;
  return (
    <div className={styles.lien}>
      <p className={styles.texte}>{consigne}</p>
      <input
        className={shared.input}
        readOnly
        value={lien}
        aria-label="Lien à transmettre"
        onFocus={(event) => event.target.select()}
      />
      <Copier texte={lien} label="Copier le lien" principal />
      {message ? <Copier texte={message(lien)} label="Copier un message prêt à envoyer" /> : null}
    </div>
  );
}
