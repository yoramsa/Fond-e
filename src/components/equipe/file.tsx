"use client";

import Link from "@/components/ui/lien";
import { useState } from "react";
import { Avatar } from "@/components/ui/avatar";
import liste from "@/components/espace/liste.module.css";
import { Icone } from "@/components/ui/icone";
import { Route } from "@/components/ui/route";
import { Panneau } from "@/components/ui/signature";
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
  rang: number;
  titre: string;
  fait: readonly string[];
} & Pick<Pas, "raison" | "texte" | "lien" | "bloque" | "valeurs">;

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
        <ul className={`${liste.lignes} ${styles.lignes}`}>
          {lignes.map((ligne) => (
            <li key={ligne.id}>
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
                <span className={liste.nom}>
                  <b>{ligne.nom}</b>
                  <small className="coupe">
                    {ligne.client}, {ligne.cabinet}
                  </small>
                </span>
                <span className={`${liste.filet} ${styles.quoi}`}>
                  <b>{insecable(ligne.titre)}</b>
                  {ligne.raison ? (
                    <small className={ligne.bloque ? styles.bloque : undefined}>
                      {ligne.bloque ? <Icone nom="warning-circle" /> : null}
                      {insecable(ligne.raison)}
                    </small>
                  ) : null}
                </span>
                <span className={styles.age}>
                  <Icone nom="clock" />
                  <span className="masque">Attend depuis : </span>
                  {ligne.age}
                </span>
                <span className={styles.responsable} title={ligne.responsable ?? "Sans responsable"}>
                  <Avatar nom={ligne.responsable} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </section>

      {actuelle ? (
        <aside className={styles.apercu} aria-label="Dossier choisi">
          <div key={actuelle.id} className={styles.fiche}>
            <div className={styles.tete}>
              <h2>{actuelle.nom}</h2>
              <p>
                {actuelle.cabinet}, {actuelle.responsable ? `suivi par ${actuelle.responsable}` : "sans responsable"}
              </p>
              <Link href={adresseDossier(actuelle.id)} className="lien">
                Ouvrir le dossier
              </Link>
            </div>
            <Panneau
              etiquette={actuelle.occupe ? "En cours" : actuelle.bloque ? "Dossier bloqué" : premiere ? "À faire en premier" : "Action nécessaire"}
              calme={actuelle.occupe}
              titre={insecable(actuelle.titre)}
              gestes={
                actuelle.lien ? (
                  <Link href={actuelle.lien.href} className="btn btna">
                    {actuelle.lien.label}
                    <Icone nom="arrow-right" />
                  </Link>
                ) : null
              }
            >
              <p>{insecable(actuelle.raison && !actuelle.texte.startsWith(actuelle.raison) ? `${actuelle.raison.replace(/\.$/, "")}. ${actuelle.texte}` : actuelle.texte)}</p>
              {actuelle.valeurs.length > 0 ? (
                <dl className={styles.duo}>
                  {actuelle.valeurs.map(({ origine, valeur }) => (
                    <div key={origine}>
                      <dt>{origine}</dt>
                      <dd>{valeur}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
            </Panneau>
            <Route rang={actuelle.rang} sansNoms />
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
