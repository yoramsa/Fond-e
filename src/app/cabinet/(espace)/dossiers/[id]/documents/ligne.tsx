"use client";

import { useState } from "react";
import { Icone } from "@/components/ui/icone";
import type { NomIcone } from "@/components/ui/noms";
import styles from "../page.module.css";

export type DocumentRange = {
  id: string;
  nom: string;
  icone: NomIcone;
  etat: string;
  alerte: boolean;
  fichier: string;
  contenu: string | null;
  par: string;
  le: string;
  octets: number | null;
};

const taille = (octets: number) =>
  octets < 1_000_000 ? `${Math.max(1, Math.round(octets / 1000))} Ko` : `${(octets / 1_000_000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} Mo`;

/** Un document sur une ligne : le nom l'ouvre, la flèche l'enregistre, le reste se demande. */
export function LigneDocument({ document: { id, nom, icone, etat, alerte, fichier, contenu, par, le, octets } }: { document: DocumentRange }) {
  const [detail, setDetail] = useState(false);
  return (
    <li className={styles.docRow}>
      <a href={`/fichiers/${id}`} target="_blank" rel="noreferrer">
        <Icone nom={icone} />
        <span>
          <b>{nom}</b>
          <small className={alerte ? styles.alerte : undefined}>{etat}</small>
        </span>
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
          <dt>Déposé par</dt>
          <dd>
            {par}, le {le}
          </dd>
          {octets ? (
            <>
              <dt>Taille</dt>
              <dd>{taille(octets)}</dd>
            </>
          ) : null}
        </dl>
      ) : null}
    </li>
  );
}
