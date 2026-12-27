"use client";

import type { Route } from "next";
import { useLinkStatus } from "next/link";
import { useParams, useSearchParams, useSelectedLayoutSegment } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icone } from "@/components/ui/icone";
import Link from "@/components/ui/lien";
import styles from "./zones.module.css";

/**
 * Une liste, et la fiche ouverte à côté. Passer d'une fiche à l'autre ne recharge que la fiche : la liste
 * garde sa place, sa recherche et son défilement. Sans la largeur pour deux, chacune a son écran.
 */
export function Zones({ liste, nom, children }: { liste: React.ReactNode; nom: string; children: React.ReactNode }) {
  const ouverte = useSelectedLayoutSegment();
  const [seule, setSeule] = useState(false);
  return (
    <div className={`${styles.zones} ${ouverte ? styles.ouverte : ""} ${ouverte && seule ? styles.seule : ""}`}>
      <section className={styles.liste} aria-label={nom}>
        {liste}
      </section>
      {ouverte ? (
        <div key={ouverte} className={styles.fiche}>
          <button type="button" className={styles.agrandir} onClick={() => setSeule(!seule)}>
            <Icone nom={seule ? "list" : "arrows-out-simple"} />
            {seule ? "Revoir la liste" : "Fiche en grand"}
          </button>
          {children}
        </div>
      ) : null}
    </div>
  );
}

/** L'appui se voit tout de suite, avant que la fiche n'arrive. */
function Ouverture() {
  return <i className={`${styles.appui} ${useLinkStatus().pending ? styles.arrive : ""}`} aria-hidden="true" />;
}

/** Une ligne de la liste. Les filtres restent dans l'adresse, pour y revenir. */
export function LienFiche({ page, id, className, children }: { page: "/cabinet/clients" | "/cabinet/societes"; id: string; className?: string; children: React.ReactNode }) {
  const filtres = useSearchParams().toString();
  const ouverte = useParams().id === id;
  const ligne = useRef<HTMLAnchorElement>(null);
  // La fiche ouverte par son adresse se retrouve dans la liste, sans la chercher.
  useEffect(() => {
    if (ligne.current?.ariaCurrent === "true") ligne.current.scrollIntoView({ block: "nearest" });
  }, []);
  return (
    <Link ref={ligne} href={`${page}/${id}${filtres ? `?${filtres}` : ""}` as Route} className={className} aria-current={ouverte ? "true" : undefined}>
      <Ouverture />
      {children}
    </Link>
  );
}

/** Retour à la liste, telle qu'on l'avait laissée. Inutile quand elle est déjà à côté. */
export function RetourListe({ page, label }: { page: "/cabinet/clients" | "/cabinet/societes"; label: string }) {
  const filtres = new URLSearchParams(useSearchParams().toString());
  filtres.delete("avant");
  return (
    <Link href={`${page}${filtres.size > 0 ? `?${filtres}` : ""}` as Route} className={styles.retour}>
      <Icone nom="arrow-left" />
      {label}
    </Link>
  );
}
