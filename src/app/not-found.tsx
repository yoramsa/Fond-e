import Link from "next/link";
import styles from "./shared.module.css";

export default function NotFound() {
  return (
    <main className={styles.authShell}>
      <div className={styles.authCard}>
        <h1 className={styles.title}>Page introuvable</h1>
        <p className={styles.subtitle}>
          Cet élément n&apos;existe pas ou n&apos;est pas accessible depuis votre cabinet.
        </p>
        <Link href="/cabinet" className={`${styles.button} ${styles.buttonPrimary}`}>
          Retour aux dossiers
        </Link>
      </div>
    </main>
  );
}
