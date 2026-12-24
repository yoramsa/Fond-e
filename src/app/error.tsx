"use client";

import styles from "./shared.module.css";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className={styles.authShell}>
      <div className={styles.authCard}>
        <h1 className={styles.title}>Impossible d&apos;afficher cette page</h1>
        <p className={styles.subtitle}>
          Le service n&apos;a pas répondu. Vos données enregistrées ne sont pas affectées.
        </p>
        <button
          type="button"
          className={`${styles.button} ${styles.buttonPrimary}`}
          onClick={() => reset()}
        >
          Réessayer
        </button>
      </div>
    </main>
  );
}
