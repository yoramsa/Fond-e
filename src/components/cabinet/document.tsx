"use client";

import { useState } from "react";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import type { NomIcone } from "@/components/ui/noms";
import { ETATS_DOCUMENT, type EtatDocument } from "@/lib/engine/classement";
import { formatDate } from "@/lib/format";
import styles from "./document.module.css";

export type DocumentRange = {
  id: string;
  nom: string;
  icone: NomIcone;
  etat: EtatDocument;
  fichier: string;
  origine: "cabinet" | "equipe" | "client";
  le: string;
  octets: number | null;
  /** Ce que le fichier contient, quand son nom ne le dit pas. */
  contenu?: string | null;
  /** Hors de sa formalité, un document dit à laquelle il appartient. */
  dossier?: { id: string; ref: string };
};

const PAR = { cabinet: "Votre cabinet", equipe: "Légalgo", client: "Votre client" } as const;
const taille = (octets: number) =>
  octets < 1_000_000 ? `${Math.max(1, Math.round(octets / 1000))} Ko` : `${(octets / 1_000_000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;

/** Un document, une ligne : le nom l'ouvre, la flèche l'enregistre, le reste se demande. « Vérifié » est l'ordinaire : il ne se répète pas. */
export function LigneDocument({ document, distinction }: { document: DocumentRange; /** Ce qui le sépare d'un autre document du même nom. */ distinction?: string | null }) {
  const { id, nom, icone, etat, fichier, origine, le, octets, contenu, dossier } = document;
  const [detail, setDetail] = useState(false);
  const precision = [etat === "valide" ? null : ETATS_DOCUMENT[etat], distinction].filter(Boolean).join(", ");
  return (
    <li className={styles.ligne}>
      <a href={`/fichiers/${id}`} target="_blank" rel="noreferrer">
        <Icone nom={icone} />
        <span>
          <b>{nom}</b>
          {precision ? <small className={etat === "a_remplacer" ? styles.alerte : undefined}>{precision}</small> : null}
        </span>
        <time dateTime={le}>{formatDate(le)}</time>
      </a>
      <button type="button" aria-expanded={detail} aria-label={`Détails de ${fichier}`} onClick={() => setDetail(!detail)}>
        <Icone nom="info" />
      </button>
      <a href={`/fichiers/${id}?telecharger`} aria-label={`Télécharger ${fichier}`}>
        <Icone nom="download-simple" />
      </a>
      {detail ? (
        <dl>
          <dt>Fichier</dt>
          <dd>{fichier}</dd>
          {contenu && contenu !== nom ? (
            <>
              <dt>Contenu</dt>
              <dd>{contenu}</dd>
            </>
          ) : null}
          <dt>État</dt>
          <dd>{ETATS_DOCUMENT[etat]}</dd>
          <dt>Déposé par</dt>
          <dd>
            {PAR[origine]}, le {formatDate(le)}
          </dd>
          {octets ? (
            <>
              <dt>Taille</dt>
              <dd>{taille(octets)}</dd>
            </>
          ) : null}
          {dossier ? (
            <>
              <dt>Formalité</dt>
              <dd>
                <Link href={`/cabinet/dossiers/${dossier.id}`}>{dossier.ref}</Link>
              </dd>
            </>
          ) : null}
        </dl>
      ) : null}
    </li>
  );
}
