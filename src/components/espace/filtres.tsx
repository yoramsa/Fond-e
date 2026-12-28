"use client";

import type { Route } from "next";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useTransition } from "react";
import { Icone } from "@/components/ui/icone";
import styles from "./filtres.module.css";

export type Choix = { nom: string; label: string; valeur: string; options: readonly { valeur: string; label: string }[] };

/** Recherche et filtres par simple adresse : ils se partagent et survivent au retour en arrière. */
export function Filtres({
  valeur,
  placeholder,
  gardes = {},
  choix = [],
  date,
  page,
  children,
}: {
  valeur: string;
  placeholder: string;
  /** Filtres posés ailleurs dans la page, à conserver. */
  gardes?: Record<string, string | undefined>;
  choix?: readonly Choix[];
  /** Filtre par jour, « AAAA-MM-JJ » ou vide. */
  date?: string;
  /** La liste à filtrer, si une fiche est ouverte à côté d'elle. */
  page?: Route;
  /** Filtres qui ne sont pas de simples listes. */
  children?: React.ReactNode;
}) {
  const router = useRouter();
  const chemin = usePathname();
  const [enCours, lancer] = useTransition();
  const attente = useRef<ReturnType<typeof setTimeout>>(undefined);
  const form = useRef<HTMLFormElement>(null);

  function appliquer() {
    clearTimeout(attente.current);
    if (!form.current) return;
    const entrees = [...new FormData(form.current)].filter((entree): entree is [string, string] => typeof entree[1] === "string" && entree[1].trim() !== "");
    lancer(() => router.replace(`${page ?? chemin}${entrees.length ? `?${new URLSearchParams(entrees)}` : ""}` as Route, { scroll: false }));
  }

  return (
    <form
      ref={form}
      role="search"
      className={styles.filtres}
      onSubmit={(event) => {
        event.preventDefault();
        appliquer();
      }}
    >
      {Object.entries(gardes).map(([nom, garde]) => (garde ? <input key={nom} type="hidden" name={nom} value={garde} /> : null))}
      <label className={styles.recherche}>
        {enCours ? <span className="tourne" /> : <Icone nom="magnifying-glass" />}
        <input
          type="search"
          name="q"
          defaultValue={valeur}
          placeholder={placeholder}
          aria-label={placeholder}
          maxLength={100}
          autoComplete="off"
          onChange={() => {
            clearTimeout(attente.current);
            attente.current = setTimeout(appliquer, 350);
          }}
        />
      </label>
      {date === undefined ? null : (
        <label className={`${styles.choix} ${styles.date}`}>
          <span aria-hidden="true">Jour</span>
          <input type="date" name="jour" aria-label="Jour" defaultValue={date} onChange={appliquer} />
        </label>
      )}
      {children}
      {choix.map(({ nom, label, valeur: actuel, options }) => (
        <select key={nom} name={nom} aria-label={label} defaultValue={actuel} className={actuel ? styles.actif : undefined} onChange={appliquer}>
          <option value="">{label}</option>
          {options.map((option) => (
            <option key={option.valeur} value={option.valeur}>
              {option.label}
            </option>
          ))}
        </select>
      ))}
    </form>
  );
}
