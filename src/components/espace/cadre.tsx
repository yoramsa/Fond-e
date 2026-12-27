"use client";

import Form from "next/form";
import type { Route } from "next";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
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
  /** Rangée dans le menu du compte dès que la place manque. */
  secondaire?: boolean;
};

/** L'en-tête commun à tous les espaces. Sur un téléphone, les pages passent en bas, sous le pouce. */
export function Cadre({
  lieu,
  accueil,
  entrees,
  recherche,
  compte,
  children,
}: {
  /** Nom du cabinet, « Espace équipe » ou « Supervision ». */
  lieu: string;
  accueil: Route;
  entrees: readonly Entree[];
  /** La page qui sait chercher, et ce qu'elle cherche. */
  recherche: { page: Route; quoi: string };
  compte: React.ReactNode;
  children: React.ReactNode;
}) {
  const chemin = usePathname();
  const chercher = useRef<HTMLDetailsElement>(null);
  const actif = ({ href, aussi }: Entree) =>
    href === accueil ? chemin === href : chemin.startsWith(href) || (aussi !== undefined && chemin.startsWith(aussi));
  const fermer = () => chercher.current?.removeAttribute("open");
  return (
    <div className={styles.app}>
      <header className={styles.entete}>
        <Link href={accueil} className={styles.logo} aria-label="Légalgo, accueil">
          <Logo clair />
        </Link>
        <p className={`coupe ${styles.lieu}`}>{lieu}</p>
        <nav aria-label="Principal">
          {entrees.map((entree) => (
            <Link key={entree.href} href={entree.href} className={entree.secondaire ? styles.secondaire : undefined} aria-current={actif(entree) ? "page" : undefined}>
              <Icone nom={entree.icone} />
              <span className={entree.court ? styles.long : undefined}>{entree.label}</span>
              {entree.court ? <span className={styles.court}>{entree.court}</span> : null}
              {entree.nombre ? <b className={styles.nombre}>{entree.nombre > 99 ? "99+" : entree.nombre}</b> : null}
            </Link>
          ))}
        </nav>
        <details
          ref={chercher}
          className={styles.recherche}
          onToggle={(event) => {
            if (event.currentTarget.open) event.currentTarget.querySelector("input")?.focus();
          }}
          onKeyDown={(event) => {
            if (event.key !== "Escape") return;
            fermer();
            event.currentTarget.querySelector("summary")?.focus();
          }}
        >
          <summary aria-label="Rechercher">
            <Icone nom="magnifying-glass" />
          </summary>
          <Form action={recherche.page} prefetch={false} role="search" onSubmit={fermer}>
            <Icone nom="magnifying-glass" />
            <input type="search" name="q" placeholder={recherche.quoi} aria-label={recherche.quoi} maxLength={100} autoComplete="off" required />
            <button type="submit" className="btn btn1 btnp">
              Chercher
            </button>
          </Form>
        </details>
        {compte}
      </header>
      <main className={styles.corps}>{children}</main>
    </div>
  );
}
