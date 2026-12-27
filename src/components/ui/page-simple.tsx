import Link from "@/components/ui/lien";
import { Icone } from "./icone";
import { Logo } from "./logo";
import type { NomIcone } from "./noms";
import styles from "./page-simple.module.css";

/** Une page, un message : lien fermé, erreur, page introuvable, connexion. */
export function PageSimple({
  icone,
  titre,
  accueil,
  children,
}: {
  icone?: NomIcone;
  titre: string;
  /** Le logo ramène à l'accueil ; pas sur le portail d'un client. */
  accueil?: boolean;
  children: React.ReactNode;
}) {
  return (
    <main className={styles.page}>
      <div className={styles.tete}>{accueil ? <Link href="/"><Logo /></Link> : <Logo />}</div>
      <div className={styles.corps}>
        {icone ? (
          <span className={styles.icone}>
            <Icone nom={icone} />
          </span>
        ) : null}
        <h1>{titre}</h1>
        {children}
      </div>
    </main>
  );
}
