"use client";

import type { Route } from "next";
import Link from "@/components/ui/lien";
import { usePathname } from "next/navigation";
import { Icone } from "@/components/ui/icone";
import { Logo } from "@/components/ui/logo";
import type { NomIcone } from "@/components/ui/noms";
import styles from "./cadre.module.css";

export type Entree = {
  href: Route;
  label: string;
  /** Nom plus court, en bas de l'écran d'un téléphone. */
  court?: string;
  icone: NomIcone;
  nombre?: number;
  /** Adresses qui appartiennent aussi à cette entrée. */
  aussi?: string;
  /** Absente de la barre d'un téléphone, où cinq entrées suffisent. */
  secondaire?: boolean;
};

/** Menu sur le côté, ou en bas d'un téléphone. Sombre pour l'équipe, clair pour la supervision. */
export function Cadre({
  ton,
  accueil,
  entrees,
  compte,
  note,
  children,
}: {
  ton: "equipe" | "supervision";
  accueil: Route;
  entrees: readonly Entree[];
  compte: React.ReactNode;
  note?: React.ReactNode;
  children: React.ReactNode;
}) {
  const chemin = usePathname();
  const actif = ({ href, aussi }: Entree) =>
    href === accueil ? chemin === href : chemin.startsWith(href) || (aussi !== undefined && chemin.startsWith(aussi));
  const equipe = ton === "equipe";
  return (
    <div className={`${styles.app} ${equipe ? styles.equipe : styles.supervision}`}>
      <div className={styles.rail}>
        <Link href={accueil} className={styles.logo} aria-label="Légalgo, accueil">
          <Logo clair={equipe} />
        </Link>
        {equipe ? null : <p className={styles.espace}>Supervision</p>}
        <nav aria-label="Principal">
          {entrees.map((entree) => (
            <Link key={entree.href} href={entree.href} className={entree.secondaire ? "ordi" : undefined} aria-current={actif(entree) ? "page" : undefined}>
              <Icone nom={entree.icone} />
              <span className={entree.court ? styles.long : undefined}>{entree.label}</span>
              {entree.court ? <span className={styles.court}>{entree.court}</span> : null}
              {entree.nombre ? <b className={styles.nombre}>{entree.nombre > 99 ? "99+" : entree.nombre}</b> : null}
            </Link>
          ))}
        </nav>
        {note}
        <div className={styles.compte}>{compte}</div>
      </div>
      <main className={styles.zone}>{children}</main>
    </div>
  );
}
