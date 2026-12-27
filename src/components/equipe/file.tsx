"use client";

import Link from "@/components/ui/lien";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Icone } from "@/components/ui/icone";
import { adresseDossier } from "@/lib/adresses";
import { insecable } from "@/lib/format";
import type { Pas } from "@/lib/points";
import styles from "./file.module.css";

export type LigneATraiter = {
  id: string;
  nom: string;
  client: string;
  cabinet: string;
  age: string;
  responsable: string | null;
  /** Légalgo travaille dessus : rien à faire pour l'instant. */
  occupe: boolean;
  titre: string;
  fait: readonly string[];
} & Pick<Pas, "icone" | "raison" | "texte" | "lien" | "bloque" | "valeurs">;

/**
 * La file, et à côté de quoi décider sans ouvrir le dossier. Sur un grand écran, le premier appui
 * choisit une ligne ; sur un téléphone, il ouvre le dossier.
 */
export function FileATraiter({ lignes, children }: { lignes: readonly LigneATraiter[]; children: React.ReactNode }) {
  const [choisi, setChoisi] = useState<string | null>(null);
  const actuelle = lignes.find(({ id }) => id === choisi) ?? lignes[0];
  const premiere = actuelle !== undefined && actuelle === lignes[0];

  return (
    <div className={`${styles.cadre} ${actuelle ? "" : styles.seule}`}>
      <section className={styles.file} aria-label="À traiter">
        {children}
        <ul>
          {lignes.map((ligne) => (
            <li
              key={ligne.id}
              className={`${styles.ligne} ${ligne === actuelle ? styles.choisie : ""} ${ligne.bloque ? styles.bloque : ""}`}
            >
              <Link
                href={adresseDossier(ligne.id)}
                aria-current={ligne === actuelle ? "true" : undefined}
                onClick={(event) => {
                  const large = window.matchMedia("(min-width: 1101px)").matches;
                  if (!large || ligne === actuelle || event.metaKey || event.ctrlKey || event.shiftKey) return;
                  event.preventDefault();
                  setChoisi(ligne.id);
                }}
              >
                <span className={styles.icone}>
                  <Icone nom={ligne.icone} />
                </span>
                <span className={styles.quoi}>
                  <b>{insecable(ligne.titre)}</b>
                  <small className={styles.nomTel}>{ligne.nom}</small>
                  <small className={styles.raison}>{insecable(ligne.raison)}</small>
                </span>
                <span className={styles.qui}>
                  <b>{ligne.nom}</b>
                  <small>{ligne.client}</small>
                </span>
                <span className={styles.age}>{ligne.age}</span>
                <span className={styles.responsable} title={ligne.responsable ?? "Sans responsable"}>
                  <Avatar nom={ligne.responsable} />
                </span>
              </Link>
              {ligne === lignes[0] && ligne.lien ? (
                <Link href={ligne.lien.href} className={`btn btn1 ${styles.direct}`}>
                  {ligne.lien.label}
                </Link>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      {actuelle ? (
        <aside className={styles.apercu} aria-label="Dossier choisi">
          <div key={actuelle.id} className={styles.fiche}>
            <p className={styles.sur}>
              {actuelle.nom}, {actuelle.cabinet}
            </p>
            <h2>{insecable(actuelle.titre)}</h2>
            <div className={styles.pourquoi}>
              <b>{premiere && !actuelle.occupe ? "Pourquoi en premier" : "Pourquoi"}</b>
              {insecable(actuelle.raison && !actuelle.texte.startsWith(actuelle.raison) ? `${actuelle.raison.replace(/\.$/, "")}. ${actuelle.texte}` : actuelle.texte)}
            </div>
            {actuelle.valeurs.length > 0 ? (
              <div className={styles.duo}>
                {actuelle.valeurs.map(({ origine, valeur }) => (
                  <div key={origine}>
                    <small>{origine}</small>
                    <p>
                      <mark>{valeur}</mark>
                    </p>
                  </div>
                ))}
              </div>
            ) : null}
            {actuelle.lien ? (
              <Link href={actuelle.lien.href} className="btn btn1">
                {actuelle.lien.label}
                <Icone nom="arrow-right" />
              </Link>
            ) : null}
            <Link href={adresseDossier(actuelle.id)} className="lien">
              Ouvrir le dossier
            </Link>
            {actuelle.fait.length > 0 ? (
              <div className={styles.fait}>
                <h3>Fait par Légalgo</h3>
                <ul>
                  {actuelle.fait.map((texte) => (
                    <li key={texte}>
                      <Icone nom="check-circle-fill" />
                      {texte}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        </aside>
      ) : null}
    </div>
  );
}
