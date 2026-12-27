"use client";

import Link from "@/components/ui/lien";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/ui/logo";
import styles from "./entete.module.css";

/** En-tête de l'espace d'un cabinet : deux pages, son compte, et rien d'autre. */
export function Entete({ compte, children }: { compte: React.ReactNode; children: React.ReactNode }) {
  const chemin = usePathname();
  return (
    <div className={styles.app}>
      <header className={styles.entete}>
        <Link href="/cabinet" aria-label="Légalgo, accueil">
          <Logo />
        </Link>
        <nav aria-label="Principal">
          <Link href="/cabinet" aria-current={chemin === "/cabinet" ? "page" : undefined}>
            Accueil
          </Link>
          <Link href="/cabinet/formalites" aria-current={chemin === "/cabinet" ? undefined : "page"}>
            <span className="ordi">Mes formalités</span>
            <span className="tel">Formalités</span>
          </Link>
        </nav>
        {compte}
      </header>
      <main>{children}</main>
    </div>
  );
}
