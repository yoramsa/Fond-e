"use client";

import { useState } from "react";
import Link from "@/components/ui/lien";
import styles from "./fiche.module.css";

export type Trait = {
  label: string;
  valeur: string;
  /** Page de l'application, e-mail ou téléphone. */
  lien?: string;
  source?: string;
  /** Le dossier dit autre chose que la fiche : toujours montré. */
  ecart?: string;
};

const Valeur = ({ valeur, lien }: Trait) =>
  lien?.startsWith("/") ? <Link href={lien as "/cabinet"}>{valeur}</Link> : lien ? <a href={lien}>{valeur}</a> : valeur;

/** L'essentiel d'une fiche. Le reste, et d'où vient chaque information, à la demande. */
export function Identite({ essentiel, complement = [], children }: { essentiel: readonly Trait[]; complement?: readonly Trait[]; children?: React.ReactNode }) {
  const [tout, setTout] = useState(false);
  const plus = complement.length > 0 || essentiel.some(({ source }) => source);
  // Un écart ne se cache pas, même sur une information secondaire.
  const montres = [...essentiel, ...(tout ? complement : complement.filter(({ ecart }) => ecart))];
  return (
    <div className={styles.identite}>
      {montres.length > 0 ? (
        <dl>
          {montres.map((trait) => (
            <div key={trait.label}>
              <dt>{trait.label}</dt>
              <dd>
                <Valeur {...trait} />
                {trait.ecart ? <small className={styles.ecart}>{trait.ecart}</small> : null}
                {tout && trait.source ? <small>{trait.source}</small> : null}
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
      <p>
        {plus ? (
          <button type="button" className="lien" aria-expanded={tout} onClick={() => setTout(!tout)}>
            {tout ? "Réduire" : "Toutes les informations"}
          </button>
        ) : null}
        {children}
      </p>
    </div>
  );
}
