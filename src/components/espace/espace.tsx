import type { Route } from "next";
import Link from "next/link";
import { signOutAction } from "@/app/actions";
import type { Personne } from "@/lib/auth/guards";
import styles from "./espace.module.css";

type Lien = { href: Route; label: string };

/** Cadre commun aux espaces cabinet, équipe et supervision. */
export function Espace({
  personne,
  accueil,
  titre,
  liens = [],
  children,
}: {
  personne: Personne;
  accueil: Route;
  titre: string;
  liens?: readonly Lien[];
  children: React.ReactNode;
}) {
  // Une même personne peut avoir plusieurs rôles : elle passe d'un espace à l'autre.
  const espaces: Lien[] = [
    ...(personne.equipe ? [{ href: "/equipe" as Route, label: "Espace Légalgo" }] : []),
    ...(personne.cabinetId ? [{ href: "/cabinet" as Route, label: "Mon cabinet" }] : []),
    ...(personne.admin ? [{ href: "/console" as Route, label: "Supervision" }] : []),
  ];
  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href={accueil} className={styles.brand}>
            <span className={styles.brandMark}>L</span>
            <span className={styles.brandName}>Légalgo</span>
            <span className={`${styles.cabinetName} ${liens.length > 0 ? styles.titreAccessoire : ""}`}>{titre}</span>
          </Link>
          <div className={styles.right}>
            {[...liens, ...espaces.filter(({ href }) => href !== accueil)].map(({ href, label }) => (
              <Link key={href} href={href} className={styles.navLink}>
                {label}
              </Link>
            ))}
            <span className={styles.who}>{personne.user.email}</span>
            <form action={signOutAction}>
              <button type="submit" className={styles.signOut}>
                Se déconnecter
              </button>
            </form>
          </div>
        </div>
      </header>
      <main className={styles.main}>{children}</main>
    </div>
  );
}
