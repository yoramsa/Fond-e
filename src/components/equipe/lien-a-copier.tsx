"use client";

import { useState } from "react";
import shared from "@/app/shared.module.css";
import styles from "./equipe.module.css";

/** Lien secret, montré une seule fois. Aucun e-mail ne part : l'équipe le transmet elle-même. */
export function LienACopier({ chemin, consigne }: { chemin: string; consigne: string }) {
  const [etat, setEtat] = useState<"" | "copie" | "echec">("");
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
      <button
        type="button"
        className={`${shared.button} ${shared.buttonPrimary} ${shared.buttonSmall}`}
        onClick={() =>
          void navigator.clipboard.writeText(lien).then(
            () => setEtat("copie"),
            () => setEtat("echec")
          )
        }
      >
        {etat === "copie" ? "Lien copié" : "Copier le lien"}
      </button>
      {etat === "echec" ? <p className={styles.texte}>Copie impossible : sélectionnez le lien ci-dessus.</p> : null}
    </div>
  );
}
