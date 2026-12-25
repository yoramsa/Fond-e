"use client";

import { useState } from "react";
import { Copier } from "./copier";
import styles from "./lien-unique.module.css";

/** Lien secret, montré une seule fois. Aucun e-mail ne part : l'équipe le transmet elle-même. */
export function LienUnique({ chemin, consigne, message }: { chemin: string; consigne: string; /** Message prêt à envoyer, lien compris. */ message?: (lien: string) => string }) {
  const [lien] = useState(() => `${window.location.origin}${chemin}`);
  return (
    <div className={styles.lien} role="status">
      <p>{consigne}</p>
      {message ? (
        <>
          <p className={styles.message}>{message(lien)}</p>
          <Copier texte={message(lien)} label="Copier ce message" className="btn btn1" />
        </>
      ) : null}
      <input className="champ" readOnly value={lien} aria-label="Lien à transmettre" onFocus={(event) => event.target.select()} />
      <Copier texte={lien} label="Copier le lien seul" className={message ? "btn btn2" : "btn btn1"} />
    </div>
  );
}
