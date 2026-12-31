"use client";

import type { Route as Adresse } from "next";
import { useState } from "react";
import liste from "@/components/espace/liste.module.css";
import { ETAPES } from "@/components/ui/etapes";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import { Creee, MiniCreee, MiniRoute, Route } from "@/components/ui/route";
import { Badge, Etiquette } from "@/components/ui/signature";
import styles from "./apercu.module.css";

type Chez = "legalgo" | "client";
export type FormaliteEnCours = {
  id: string;
  nom: string;
  /** Quand la société donne son nom à la formalité. */
  client: string | null;
  ref: string;
  type: string;
  rang: number;
  creee: boolean;
  ton: Chez;
  label: string;
  /** Où en est le dossier, en une phrase. */
  phrase: string;
  motif: string | null;
  responsable: string;
  activite: string;
};
const NOMS: Record<Chez, string> = { legalgo: "Légalgo", client: "Votre client" };
const MONTREES = 6;

/**
 * Les formalités en cours, et l'essentiel de celle qu'on choisit. Tout vient de la page : choisir ou
 * filtrer ne demande rien au serveur. Sans la place pour l'aperçu, la ligne ouvre le dossier.
 */
export function ApercuFormalites({ titre, lignes, totaux }: { titre: string; lignes: readonly FormaliteEnCours[]; totaux: Record<Chez, number> }) {
  const [filtre, setFiltre] = useState<Chez | "toutes">("toutes");
  const [choisie, setChoisie] = useState(lignes[0]?.id);
  const visibles = lignes.filter(({ ton }) => filtre === "toutes" || ton === filtre).slice(0, MONTREES);
  const total = filtre === "toutes" ? totaux.legalgo + totaux.client : totaux[filtre];
  const ouverte = visibles.find(({ id }) => id === choisie) ?? visibles[0];
  return (
    <section className={styles.suivi}>
      <div className={styles.titre}>
        <h2>{titre}</h2>
        {totaux.legalgo > 0 && totaux.client > 0 ? (
          <div className={liste.onglets} role="group" aria-label="Filtrer les formalités">
            {(["toutes", "legalgo", "client"] as const).map((cle) => (
              <button key={cle} type="button" aria-pressed={filtre === cle} onClick={() => setFiltre(cle)}>
                {cle === "toutes" ? "Toutes" : NOMS[cle]}
              </button>
            ))}
          </div>
        ) : null}
      </div>
      <div className={styles.zones}>
        <div>
          <ul className={`${liste.lignes} ${styles.lignes}`}>
            {visibles.map(({ id, nom, client, ref, ton, label, motif, rang, creee }) => (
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
                    <small>
                      {client ? `${client}, ` : null}
                      <span className="uni">{ref}</span>
                    </small>
                  </span>
                  <span className={`${liste.filet} ${styles.etat}`}>
                    <Badge ton={ton}>{label}</Badge>
                    <small>{motif}</small>
                  </span>
                  <span className={styles.mini}>
                    {creee ? <MiniCreee /> : <MiniRoute rang={rang} />}
                  </span>
                  <Icone nom="arrow-right" />
                </Link>
              </li>
            ))}
          </ul>
          {total > visibles.length ? (
            <Link href={`/cabinet/formalites?etat=${filtre === "toutes" ? "encours" : filtre}` as Adresse} className={`lien ${styles.tout}`}>
              {filtre === "toutes" ? "Voir toutes les formalités en cours" : `Voir les ${total} formalités`}
            </Link>
          ) : null}
        </div>
        {ouverte ? (
          <div key={ouverte.id} className={styles.apercu} role="region" aria-label={`Aperçu : ${ouverte.nom}`}>
            <Etiquette>{ouverte.ton === "client" ? "Votre client a la main" : "Légalgo s'en occupe"}</Etiquette>
            <h3>{ouverte.nom}</h3>
            <p>
              {ouverte.type}, <span className="uni">{ouverte.ref}</span>
            </p>
            {ouverte.creee ? <Creee /> : <Route rang={ouverte.rang} sansNoms />}
            <dl>
              <div>
                <dt>En ce moment</dt>
                <dd>{ouverte.phrase}</dd>
              </div>
              <div>
                <dt>Ensuite</dt>
                <dd>{!ouverte.creee && ouverte.rang < ETAPES.length ? ETAPES[ouverte.rang] : "Fin de la formalité"}</dd>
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
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
