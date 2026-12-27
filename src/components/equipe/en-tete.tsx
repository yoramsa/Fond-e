"use client";

import type { Route } from "next";
import Link from "@/components/ui/lien";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Avatar } from "@/components/ui/avatar";
import { Icone } from "@/components/ui/icone";
import liste from "@/components/espace/liste.module.css";
import { Affecter } from "./affecter";
import styles from "./en-tete.module.css";

const ONGLETS = [
  { suite: "", label: "Vue d'ensemble" },
  { suite: "/documents", label: "Documents" },
  { suite: "/demandes", label: "Demandes" },
  { suite: "/informations", label: "Informations" },
] as const;

export function EnTeteDossier({
  id,
  nom,
  detail,
  court,
  responsable,
  membres,
}: {
  id: string;
  nom: string;
  detail: string;
  court: string;
  responsable: string | null;
  membres: readonly { user_id: string; nom: string }[];
}) {
  const chemin = usePathname();
  const base = `/equipe/dossiers/${id}`;
  const onglets = useRef<HTMLElement>(null);
  const suivi = membres.find(({ user_id }) => user_id === responsable)?.nom ?? null;

  // Sur un téléphone, l'onglet ouvert reste visible.
  useEffect(() => {
    const actif = onglets.current?.querySelector<HTMLElement>("[aria-current]");
    if (actif && onglets.current) onglets.current.scrollTo({ left: actif.offsetLeft - 40, behavior: "smooth" });
  }, [chemin]);

  return (
    <header className={styles.entete}>
      <div className={styles.haut}>
        <Link href="/equipe" aria-label="Revenir aux dossiers" className={styles.retour}>
          <Icone nom="arrow-left" />
        </Link>
        <div>
          <h1>{nom}</h1>
          <p className="coupe">
            <span className="ordi">{detail}</span>
            <span className="tel">{court}</span>
          </p>
        </div>
        <div className={styles.suivi}>
          <span className="ordi">Suivi par</span>
          <label title={suivi ?? "Sans responsable"}>
            <Avatar nom={suivi} />
            <Affecter sujet="dossier" id={id} valeur={responsable} membres={membres} label="Responsable du dossier" />
          </label>
        </div>
      </div>
      <nav ref={onglets} aria-label="Dossier" className={liste.onglets}>
        {ONGLETS.map(({ suite, label }) => (
          <Link key={label} href={`${base}${suite}` as Route} aria-current={chemin === `${base}${suite}` ? "page" : undefined}>
            {label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
