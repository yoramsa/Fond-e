"use client";

import type { Route } from "next";
import Link from "@/components/ui/lien";
import { useState } from "react";
import { setDocumentTypeAction } from "@/components/dossier/actions";
import { useAction } from "@/components/dossier/use-action";
import { Icone } from "@/components/ui/icone";
import { DepotMembre } from "@/components/upload/upload-widget";
import type { PieceCode } from "@/lib/engine/pieces";
import type { DocumentEvalue } from "@/lib/engine/evaluation";
import { adresseDossier } from "@/lib/adresses";
import { insecable } from "@/lib/format";
import styles from "./deposer.module.css";

type Depose = Pick<DocumentEvalue, "id" | "nom" | "lecture"> & {
  /** Ce que la lecture a reconnu, vide si rien. */
  reconnu: string;
  /** La lecture ne connaît pas ce document : une personne dit que c'est bien lui. */
  aConfirmer: PieceCode | null;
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
  /** Un clic de plus reste à faire : comparer les statuts signés au texte accepté. */
  comparer: Route | null;
  /** Le document attendu est dans le dossier et accepté. */
  recu: boolean;
  /** Où continuer une fois le document accepté. */
  suite: Route;
  documents: Depose[];
};

/** Ce que Légalgo a fait d'un fichier déposé ici, tant que le document attendu n'est pas accepté. */
function Resultat({ document: { id, nom, lecture, reconnu, attendu, confusion, suite, aConfirmer } }: { document: Depose }) {
  const { run, pending, error } = useAction();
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
  if (aConfirmer && !attendu) {
    return (
      <div className="avis ambre" role="status">
        <Icone nom="question" />
        <div>
          <b className="coupe">{nom}</b>
          <p>{insecable("Légalgo ne reconnaît pas seul ce type de document. Ouvrez-le, puis confirmez.")}</p>
          <p>
            <Link href={suite}>Ouvrir le document</Link>
          </p>
          <button type="button" className="btn btn1" disabled={pending} aria-busy={pending} onClick={() => void run(() => setDocumentTypeAction(id, aConfirmer))}>
            C&apos;est bien ce document
          </button>
          {error ? <span className="erreur">{error}</span> : null}
        </div>
      </div>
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
export function Deposer({ dossierId, cabinetId, nom, titre, utilite, qui, etapes, verifier, preparer, comparer, recu, suite, documents }: Props) {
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
        <Link href={suite} className="btn btn1">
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
        {comparer ? (
          <p className="avis ambre" role="status">
            <Icone nom="scales" />
            <span>
              Les statuts signés sont arrivés. <Link href={comparer}>Comparez-les au texte accepté</Link>
            </span>
          </p>
        ) : null}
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
