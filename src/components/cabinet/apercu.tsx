"use client";

import type { Route as Adresse } from "next";
import { useState } from "react";
import liste from "@/components/espace/liste.module.css";
import { ETAPES } from "@/components/ui/etapes";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import { MiniRoute, Route } from "@/components/ui/route";
import { Badge, Etiquette } from "@/components/ui/signature";
import styles from "./apercu.module.css";

type Chez = "vous" | "legalgo" | "client";
export type FormaliteEnCours = {
  id: string;
  nom: string;
  sous: string;
  type: string;
  rang: number;
  ton: Chez;
  label: string;
  /** Où en est le dossier, en une phrase. */
  phrase: string;
  motif: string | null;
  responsable: string;
  activite: string;
};
const NOMS: Record<Chez, string> = { vous: "À vous", legalgo: "Légalgo", client: "Votre client" };
const ETATS: Record<Chez | "toutes", string> = { toutes: "encours", vous: "vous", legalgo: "legalgo", client: "client" };
const MONTREES = 6;

/**
 * Les formalités en cours, et l'essentiel de celle qu'on choisit. Tout vient de la page : choisir ou
 * filtrer ne demande rien au serveur. Sans la place pour l'aperçu, la ligne ouvre le dossier.
 */
export function ApercuFormalites({ lignes, totaux }: { lignes: readonly FormaliteEnCours[]; totaux: Record<Chez | "toutes", number> }) {
  const [filtre, setFiltre] = useState<Chez | "toutes">("toutes");
  const [choisie, setChoisie] = useState(lignes[0]?.id);
  const visibles = lignes.filter(({ ton }) => filtre === "toutes" || ton === filtre).slice(0, MONTREES);
  const ouverte = visibles.find(({ id }) => id === choisie) ?? visibles[0];
  return (
    <section className={styles.suivi}>
      <div className={styles.titre}>
        <h2>Formalités en cours</h2>
        <div className={liste.onglets} role="group" aria-label="Filtrer les formalités">
          {(["toutes", "vous", "legalgo", "client"] as const).map((cle) =>
            cle === "toutes" || totaux[cle] > 0 ? (
              <button key={cle} type="button" aria-pressed={filtre === cle} onClick={() => setFiltre(cle)}>
                {cle === "toutes" ? "Toutes" : NOMS[cle]}
              </button>
            ) : null
          )}
        </div>
      </div>
      <div className={styles.zones}>
        <div>
          <ul className={`${liste.lignes} ${styles.lignes}`}>
            {visibles.map(({ id, nom, sous, ton, label, motif, rang }) => (
              <li key={id}>
                <Link
                  href={`/cabinet/dossiers/${id}`}
                  aria-current={id === ouverte?.id ? "true" : undefined}
                  onClick={(event) => {
                    // La ligne déjà choisie ouvre le dossier ; un nouvel onglet reste possible.
                    if (id === ouverte?.id || event.metaKey || event.ctrlKey || event.shiftKey || !window.matchMedia("(min-width: 1201px)").matches) return;
                    event.preventDefault();
                    setChoisie(id);
                  }}
                >
                  <span className={liste.nom}>
                    <b>{nom}</b>
                    <small className="coupe">{sous}</small>
                  </span>
                  <span className={`${liste.filet} ${styles.etat}`}>
                    <Badge ton={ton}>{label}</Badge>
                    <small>{motif}</small>
                  </span>
                  <span className={styles.mini}>
                    <MiniRoute rang={rang} />
                  </span>
                  <Icone nom="arrow-right" />
                </Link>
              </li>
            ))}
          </ul>
          {totaux[filtre] > visibles.length ? (
            <Link href={`/cabinet/formalites?etat=${ETATS[filtre]}` as Adresse} className={`lien ${styles.tout}`}>
              Voir les {totaux[filtre]} formalités
            </Link>
          ) : null}
        </div>
        {ouverte ? (
          <div key={ouverte.id} className={styles.apercu} role="region" aria-label={`Aperçu : ${ouverte.nom}`}>
            <Etiquette>{ouverte.ton === "vous" ? "Votre cabinet doit répondre" : ouverte.ton === "client" ? "Votre client a la main" : "Légalgo s'en occupe"}</Etiquette>
            <h3>{ouverte.nom}</h3>
            <p>{ouverte.type}</p>
            <Route rang={ouverte.rang} sansNoms />
            <dl>
              <div>
                <dt>En ce moment</dt>
                <dd>{ouverte.phrase}</dd>
              </div>
              <div>
                <dt>Ensuite</dt>
                <dd>{ouverte.rang < ETAPES.length ? ETAPES[ouverte.rang] : "Fin de la formalité"}</dd>
              </div>
              <div>
                <dt>Chez Légalgo</dt>
                <dd>{ouverte.responsable}</dd>
              </div>
              <div>
                <dt>Dernière activité</dt>
                <dd>{ouverte.activite}</dd>
              </div>
            </dl>
            <div>
              <Link href={`/cabinet/dossiers/${ouverte.id}`} className="btn btn1">
                Ouvrir le dossier
                <Icone nom="arrow-right" />
              </Link>
              {ouverte.ton === "vous" ? (
                <Link href={`/cabinet/dossiers/${ouverte.id}/repondre`} className="lien">
                  Répondre
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
