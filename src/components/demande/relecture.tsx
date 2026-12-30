"use client";

import type { Route } from "next";
import Link from "@/components/ui/lien";
import { useState } from "react";
import type { DocumentActionResult } from "@/components/dossier/actions";
import { useAction } from "@/components/dossier/use-action";
import { Feuille } from "@/components/ui/feuille";
import { Icone } from "@/components/ui/icone";
import type { Paragraphe } from "@/lib/engine/statuts/recueil";
import styles from "./relecture.module.css";

/** Le cabinet, ou le client avec son lien, lit le texte entier, puis donne son accord ou dit ce qui ne va pas. */
export function RelectureStatuts({
  nom,
  retour,
  texte,
  reponse,
  relire,
}: {
  nom: string;
  /** Où revenir. Absent sur le lien d'un client : il n'a que cette page. */
  retour?: Route;
  /** Absent : déjà répondu, ou texte en cours de modification chez Légalgo. */
  texte: { paragraphes: Paragraphe[]; empreinte: string } | null;
  reponse: "accord" | "correction" | null;
  /** `empreinte` : le texte lu. Sans correction, c'est un accord. */
  relire: (empreinte: string, correction?: string) => Promise<DocumentActionResult>;
}) {
  const { run, pending, error } = useAction();
  /** Le texte lu : s'il change, il faut le relire. */
  const [lu, setLu] = useState<string | null>(null);
  const [correction, setCorrection] = useState<string | null>(null);

  if (!texte) {
    return (
      <main className={styles.message}>
        <Icone nom={reponse ? "check-circle-fill" : "hourglass"} />
        <h1>{reponse === "accord" ? "Vous avez validé les statuts" : reponse ? "Votre correction est envoyée" : "Légalgo met ce texte à jour"}</h1>
        <p>
          {reponse === "accord"
            ? "Légalgo prépare la version à signer. Vous n'avez rien d'autre à faire."
            : reponse
              ? "Légalgo corrige les statuts, puis vous les présente de nouveau."
              : "Revenez un peu plus tard pour le relire."}
        </p>
        {retour ? (
          <Link href={retour} className="btn btn1">
            Revenir à la formalité
          </Link>
        ) : (
          <p>Gardez votre lien : si nous avons besoin de vous, ce sera affiché ici.</p>
        )}
      </main>
    );
  }
  const { empreinte, paragraphes } = texte;
  const repondre = (texteCorrection?: string) =>
    void run(() => relire(empreinte, texteCorrection)).then((ok) => {
      if (ok) window.scrollTo(0, 0);
    });

  return (
    <div className={styles.page}>
      <main>
        {retour ? (
          <Link href={retour} className={styles.retour}>
            <Icone nom="x" />
            {nom}
          </Link>
        ) : (
          <p className={styles.retour}>{nom}</p>
        )}
        <h1>Relisez les statuts</h1>
        <p className={styles.explication}>
          Légalgo les a remplis avec les informations du dossier, surlignées en vert. Le modèle est provisoire : après votre accord, les statuts passent en
          définitif et peuvent être signés.
        </p>
        <Feuille paragraphes={paragraphes} />
      </main>
      <footer className={styles.bas}>
        {error ? (
          <p role="alert" className="avis rouge">
            <Icone nom="warning-circle" />
            {error}
          </p>
        ) : null}
        {correction === null ? (
          <>
            <label>
              <input type="checkbox" checked={lu === empreinte} onChange={(event) => setLu(event.target.checked ? empreinte : null)} />
              J&apos;ai relu tout le texte
            </label>
            <button type="button" className="lien" onClick={() => setCorrection("")}>
              Demander une correction
            </button>
            <button type="button" className="btn btn1" disabled={lu !== empreinte || pending} aria-busy={pending} onClick={() => repondre()}>
              Valider les statuts
              <Icone nom="seal-check" />
            </button>
          </>
        ) : (
          <form
            onSubmit={(event) => {
              event.preventDefault();
              repondre(correction);
            }}
          >
            <label htmlFor="correction" className="etiquette">
              Que faut-il corriger ?
            </label>
            <textarea id="correction" className="champ" rows={3} maxLength={1500} value={correction} onChange={(event) => setCorrection(event.target.value)} />
            <button type="button" className="lien" onClick={() => setCorrection(null)}>
              Annuler
            </button>
            <button type="submit" className="btn btn1" disabled={!correction.trim() || pending} aria-busy={pending}>
              Envoyer à Légalgo
            </button>
          </form>
        )}
      </footer>
    </div>
  );
}
