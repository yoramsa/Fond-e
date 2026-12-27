"use client";

import type { Route } from "next";
import Link from "@/components/ui/lien";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/ui/logo";
import styles from "./entete.module.css";

const PAGES: { href: Route; label: string; aussi?: string }[] = [
  { href: "/cabinet/formalites", label: "Formalités", aussi: "/cabinet/dossiers" },
  { href: "/cabinet/clients", label: "Clients" },
  { href: "/cabinet/societes", label: "Sociétés" },
  { href: "/cabinet/documents", label: "Documents" },
];

/** En-tête de l'espace d'un cabinet. Sur un téléphone, le logo mène à l'accueil et les pages passent dessous. */
export function Entete({ compte, children }: { compte: React.ReactNode; children: React.ReactNode }) {
  const chemin = usePathname();
  return (
    <div className={styles.app}>
      <header className={styles.entete}>
        <Link href="/cabinet" aria-label="Légalgo, accueil">
          <Logo />
        </Link>
        <nav aria-label="Principal">
          <Link href="/cabinet" className="ordi" aria-current={chemin === "/cabinet" ? "page" : undefined}>
            Accueil
          </Link>
          {PAGES.map(({ href, label, aussi }) => (
            <Link key={href} href={href} aria-current={chemin.startsWith(href) || (aussi && chemin.startsWith(aussi)) ? "page" : undefined}>
              {label}
            </Link>
          ))}
        </nav>
        {compte}
      </header>
      <main>{children}</main>
    </div>
  );
}
