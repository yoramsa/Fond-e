import type { Route } from "next";
import Link from "next/link";
import { badge } from "@/components/dossier/badge";
import { lirePage, Pagination } from "@/components/espace/pagination";
import { Recherche } from "@/components/espace/recherche";
import { requireCabinetMember } from "@/lib/auth/guards";
import { formaliteLabel } from "@/lib/engine/formalites";
import { lireFile, PAR_PAGE, rafraichirSuivi } from "@/lib/suivi";
import shared from "../shared.module.css";
import { situation } from "./situation";
import styles from "./page.module.css";

export default async function CabinetPage({ searchParams }: { searchParams: Promise<{ q?: string; page?: string }> }) {
  const personne = await requireCabinetMember();
  const parametres = await searchParams;
  const q = String(parametres.q ?? "").slice(0, 100);
  const page = lirePage(parametres.page);
  await rafraichirSuivi(personne);
  // Les dossiers où le cabinet a quelque chose à faire viennent en premier.
  const { lignes, total } = await lireFile(personne, { cabinet: personne.cabinetId, recherche: q, page }, "cabinet");

  return (
    <div>
      <div className={styles.topRow}>
        <h1 className={styles.h1}>Vos formalités</h1>
        <Link href="/cabinet/dossiers/nouveau" className={`${shared.button} ${shared.buttonPrimary}`}>
          Confier une formalité
        </Link>
      </div>
      {q || total > 10 ? (
        <div className={styles.recherche}>
          <Recherche valeur={q} placeholder="Client, société ou référence" />
        </div>
      ) : null}
      {lignes.length === 0 ? (
        <div className={styles.empty}>
          <p>{q ? `Aucun dossier ne correspond à « ${q} ».` : "Confiez votre première formalité : Légalgo s'occupe de la suite."}</p>
        </div>
      ) : (
        <div className={styles.list}>
          {lignes.map((ligne) => {
            const { label, style } = situation(ligne);
            return (
              <Link key={ligne.id} href={`/cabinet/dossiers/${ligne.id}`} className={styles.row}>
                <div className={styles.rowLeft}>
                  <span className={styles.client}>{ligne.client_full_name}</span>
                  <span className={styles.company}>
                    {formaliteLabel(ligne.formality_type)}
                    {ligne.company_name ? ` · ${ligne.company_name}` : ""}
                  </span>
                  <span className={styles.ref}>
                    {ligne.ref} · {ligne.etape}
                  </span>
                </div>
                <span className={`${badge.badge} ${style}`}>{label}</span>
              </Link>
            );
          })}
        </div>
      )}
      <Pagination
        page={page}
        total={total}
        parPage={PAR_PAGE}
        lien={(cible) => `/cabinet?${new URLSearchParams({ ...(q ? { q } : {}), page: String(cible) })}` as Route}
      />
    </div>
  );
}
