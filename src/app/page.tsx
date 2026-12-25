import { redirect } from "next/navigation";
import { signOutAction } from "@/app/actions";
import { identifier } from "@/lib/auth/guards";
import styles from "./shared.module.css";

/** Mène chacun à son espace. */
export default async function HomePage() {
  const personne = await identifier();
  if (!personne) redirect("/connexion");
  if (personne.equipe) redirect("/equipe");
  if (personne.cabinetId) redirect("/cabinet");
  if (personne.admin) redirect("/console");
  return (
    <main className={styles.authShell}>
      <div className={styles.authCard}>
        <h1 className={styles.title}>Aucun espace ouvert</h1>
        <p className={styles.subtitle}>
          Votre compte n&apos;a plus d&apos;accès. Contactez votre interlocuteur Légalgo.
        </p>
        <form action={signOutAction}>
          <button type="submit" className={`${styles.button} ${styles.buttonPrimary}`}>
            Se déconnecter
          </button>
        </form>
      </div>
    </main>
  );
}
