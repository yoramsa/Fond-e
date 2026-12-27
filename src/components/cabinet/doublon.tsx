"use client";

import type { Route } from "next";
import Link from "@/components/ui/lien";
import { distinguerFichesAction, reunirFichesAction, type Genre } from "@/app/cabinet/actions";
import { useAction } from "@/components/dossier/use-action";
import styles from "./fiche.module.css";

/** Deux fiches se ressemblent : une personne décide. Rien n'est réuni sans elle. */
export function Doublon({ genre, fiche, autre, raison }: { genre: Genre; fiche: { id: string; nom: string }; autre: { id: string; nom: string; detail: string | null }; raison: string }) {
  const { run, pending, error } = useAction();
  const client = genre === "client";
  const adresse = `/cabinet/${client ? "clients" : "societes"}/${autre.id}` as Route;
  return (
    <aside className={styles.doublon} aria-label="Doublon possible">
      <div>
        <h3>{client ? "Est-ce la même personne ?" : "Est-ce la même société ?"}</h3>
        <p>
          <Link href={adresse} className="lien">
            {autre.nom}
          </Link>
          {autre.detail ? `, ${autre.detail}` : ""}. {raison}
        </p>
        <p className="doux petit">Réunir garde tout : formalités, documents et notes passent sur cette fiche. Ce choix est définitif.</p>
        {error ? (
          <p role="alert" className="erreur">
            {error}
          </p>
        ) : null}
      </div>
      <div>
        <button type="button" className="btn btn1 btnp" disabled={pending} aria-busy={pending} onClick={() => void run(() => reunirFichesAction(genre, fiche.id, autre.id))}>
          Oui, réunir
        </button>
        <button type="button" className="btn btn2 btnp" disabled={pending} onClick={() => void run(() => distinguerFichesAction(fiche.id, autre.id))}>
          Non
        </button>
      </div>
    </aside>
  );
}
