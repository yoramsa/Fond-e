"use client";

import { useState } from "react";
import { useAction } from "@/components/dossier/use-action";
import { Icone } from "@/components/ui/icone";
import { cloturerAction, rouvrirAction } from "./actions";
import styles from "./cloture.module.css";

type Fichier = { id: string; label: string };

/** Les documents remis au cabinet. Le bouton n'existe que quand le moteur a tout trouvé, et le serveur revérifie. */
export function Remettre({ dossierId, fichiers }: { dossierId: string; fichiers: readonly Fichier[] }) {
  const { run, pending, error } = useAction();
  const [verifie, setVerifie] = useState(false);
  return (
    <section className={styles.bloc} aria-label="Remise au cabinet">
      <h2>Remettre au cabinet</h2>
      <ul>
        {fichiers.map(({ id, label }) => (
          <li key={id}>
            <Icone nom="file-text" />
            <span>{label.charAt(0).toUpperCase() + label.slice(1)}</span>
            <a href={`/fichiers/${id}`} className="lien" aria-label={`Ouvrir ${label}`}>
              Ouvrir
            </a>
          </li>
        ))}
      </ul>
      <label>
        <input type="checkbox" checked={verifie} onChange={(event) => setVerifie(event.target.checked)} />
        J&apos;ai ouvert et vérifié ces documents
      </label>
      <button type="button" className="btn btn1" disabled={!verifie || pending} aria-busy={pending} onClick={() => void run(() => cloturerAction(dossierId))}>
        Remettre et clore le dossier
        <Icone nom="seal-check" />
      </button>
      {error ? <span className="erreur">{error}</span> : null}
    </section>
  );
}

export function Rouvrir({ dossierId }: { dossierId: string }) {
  const { run, pending, error } = useAction();
  const [motif, setMotif] = useState("");
  return (
    <details className={styles.rouvrir}>
      <summary className="lien">Rouvrir ce dossier</summary>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void run(() => rouvrirAction(dossierId, motif));
        }}
      >
        <label htmlFor="motif-reouverture" className="etiquette">
          Pourquoi le rouvrir ?
        </label>
        <textarea id="motif-reouverture" className="champ" rows={2} maxLength={500} value={motif} onChange={(event) => setMotif(event.target.value)} />
        <button type="submit" className="btn btn2" disabled={!motif.trim() || pending} aria-busy={pending}>
          Rouvrir
        </button>
        {error ? <span className="erreur">{error}</span> : null}
      </form>
    </details>
  );
}
