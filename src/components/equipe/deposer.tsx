"use client";

import type { Route } from "next";
import Link from "@/components/ui/lien";
import { useState } from "react";
import { Icone } from "@/components/ui/icone";
import { DepotMembre } from "@/components/upload/upload-widget";
import type { DocumentEvalue } from "@/lib/engine/evaluation";
import { adresseDossier } from "@/lib/adresses";
import { insecable } from "@/lib/format";
import styles from "./deposer.module.css";

type Depose = Pick<DocumentEvalue, "id" | "nom" | "lecture"> & {
  /** Ce que la lecture a reconnu, vide si rien. */
  reconnu: string;
  /** C'est bien le document demandé sur cette page. */
  attendu: boolean;
  /** Ce que c'est, quand on le confond souvent avec le document demandé. */
  confusion?: string;
  /** Où régler ce qui reste à vérifier. */
  suite: Route;
};

type Props = {
  dossierId: string;
  cabinetId: string;
  nom: string;
  titre: string;
  utilite: string;
  qui: string;
  etapes: readonly string[];
  verifier: readonly string[];
  /** La page où Légalgo prépare ce document, ou le texte qui permet de l'obtenir. */
  preparer: Route | null;
  /** Le document attendu est dans le dossier et accepté. */
  recu: boolean;
  documents: Depose[];
};

/** Ce que Légalgo a fait d'un fichier déposé ici, tant que le document attendu n'est pas accepté. */
function Resultat({ document: { nom, lecture, reconnu, attendu, confusion, suite } }: { document: Depose }) {
  // Sa lecture n'a jamais été demandée : la page le dit déjà, et propose de la lancer.
  if (lecture === "a_lire") return null;
  if (lecture === "en_cours") {
    return (
      <p className="avis" role="status">
        <span className="tourne" />
        <span>Légalgo lit « {nom} ». Quelques secondes.</span>
      </p>
    );
  }
  const constat = attendu
    ? "C'est le bon document. Il reste un point à vérifier."
    : confusion
      ? confusion
      : reconnu
      ? `Légalgo a reconnu : ${reconnu}. Ce n'est pas le document demandé ici.`
      : "Légalgo n'a pas reconnu ce document.";
  return (
    <p className="avis ambre" role="status">
      <Icone nom="warning-circle" />
      <span>
        <b className="coupe">{nom}</b>
        {insecable(constat)} <Link href={suite}>{attendu ? "Vérifier" : reconnu ? "Ouvrir le document" : "Dire ce que c'est"}</Link>
      </span>
    </p>
  );
}

/** Une page par document demandé : ce que c'est, qui le donne, ce qu'il faut vérifier, et le dépôt. */
export function Deposer({ dossierId, cabinetId, nom, titre, utilite, qui, etapes, verifier, preparer, recu, documents }: Props) {
  const [avant] = useState(() => new Set(documents.map(({ id }) => id)));
  const [dejaRecu] = useState(recu);
  const deposes = documents.filter(({ id }) => !avant.has(id));
  const base = adresseDossier(dossierId);

  if (recu) {
    return (
      <main className={styles.fait}>
        <Icone nom="check-circle-fill" />
        <h1>{dejaRecu ? "Ce document est déjà dans le dossier" : "C'est bon, il convient"}</h1>
        <p>{titre}</p>
        <Link href={base} className="btn btn1">
          {dejaRecu ? "Revenir au dossier" : "Voir la suite"}
          <Icone nom="arrow-right" />
        </Link>
        <Link href={adresseDossier(dossierId, "/documents")} className="lien">
          Voir les documents
        </Link>
      </main>
    );
  }

  return (
    <main className={styles.page}>
      <header>
        <Link href={base} className={styles.retour}>
          <Icone nom="x" />
          {nom}
        </Link>
        <h1>{titre}</h1>
        <p>{insecable(utilite)}</p>
        <p className={styles.qui}>
          <Icone nom="user" />
          <span>
            <small>Qui le donne</small>
            {qui}
          </span>
        </p>
        {preparer ? (
          <Link href={preparer} className="btn btn1">
            Préparer avec Légalgo
            <Icone nom="arrow-right" />
          </Link>
        ) : null}
      </header>

      <section className={styles.depot} aria-label="Déposer le document">
        {preparer ? <h2>Vous l&apos;avez déjà ? Déposez-le</h2> : null}
        <DepotMembre cabinetId={cabinetId} dossierId={dossierId} />
        {deposes.map((document) => (
          <Resultat key={document.id} document={document} />
        ))}
      </section>

      <div className={styles.details}>
        {etapes.length > 0 ? (
          <section>
            <h2>Comment l&apos;obtenir</h2>
            <ol>
              {etapes.map((etape) => (
                <li key={etape}>{insecable(etape)}</li>
              ))}
            </ol>
          </section>
        ) : null}
        {verifier.length > 0 ? (
          <section>
            <h2>À vérifier avant de le déposer</h2>
            <ul>
              {verifier.map((point) => (
                <li key={point}>
                  <Icone nom="circle" />
                  {point}
                </li>
              ))}
            </ul>
          </section>
        ) : null}
      </div>
    </main>
  );
}
