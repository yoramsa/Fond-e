import type { Route } from "next";
import Link from "next/link";
import styles from "./pagination.module.css";

/** `lien` : adresse de la page demandée, filtres conservés. */
export function Pagination({
  page,
  total,
  parPage,
  lien,
}: {
  page: number;
  total: number;
  parPage: number;
  lien: (page: number) => Route;
}) {
  const pages = Math.max(1, Math.ceil(total / parPage));
  if (pages === 1) return null;
  return (
    <nav className={styles.pagination} aria-label="Pages">
      {page > 1 ? <Link href={lien(page - 1)}>← Précédente</Link> : <span />}
      <span>
        Page {page} sur {pages}
      </span>
      {page < pages ? <Link href={lien(page + 1)}>Suivante →</Link> : <span />}
    </nav>
  );
}

/** Numéro de page lu dans l'adresse. */
export function lirePage(valeur: string | undefined): number {
  const page = Number(valeur);
  return Number.isInteger(page) && page > 0 && page < 10_000 ? page : 1;
}
