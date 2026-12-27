import type { Route } from "next";
import Link from "@/components/ui/lien";
import { Icone } from "@/components/ui/icone";
import styles from "./pagination.module.css";

/** `lien` : adresse de la page demandée, filtres conservés. */
export function Pagination({ page, total, parPage, lien }: { page: number; total: number; parPage: number; lien: (page: number) => Route }) {
  const pages = Math.max(1, Math.ceil(total / parPage));
  if (pages === 1) return null;
  return (
    <nav className={styles.pagination} aria-label="Pages">
      {page > 1 ? (
        <Link href={lien(page - 1)}>
          <Icone nom="caret-left" /> Précédents
        </Link>
      ) : (
        <span />
      )}
      <span>
        Page {page} sur {pages}
      </span>
      {page < pages ? (
        <Link href={lien(page + 1)}>
          Suivants <Icone nom="caret-right" />
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

/** Numéro de page lu dans l'adresse. */
export function lirePage(valeur: string | undefined): number {
  const page = Number(valeur);
  return Number.isInteger(page) && page > 0 && page < 10_000 ? page : 1;
}

/** Adresse d'une page avec ses filtres ; les filtres vides n'y figurent pas. */
export function adresse(chemin: string, parametres: Record<string, string | undefined>): Route {
  const entrees = Object.entries(parametres).filter((entree): entree is [string, string] => Boolean(entree[1]));
  return `${chemin}${entrees.length > 0 ? `?${new URLSearchParams(entrees)}` : ""}` as Route;
}
