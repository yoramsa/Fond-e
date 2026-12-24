import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import styles from "../shared.module.css";
import { InscriptionForm } from "./form";

export default async function InscriptionPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/cabinet");
  }

  return (
    <main className={styles.authShell}>
      <div className={styles.authCard}>
        <div className={styles.brand}>
          <span className={styles.brandMark}>L</span>
          <span className={styles.brandName}>Légalgo</span>
        </div>
        <h1 className={styles.title}>Créer votre cabinet</h1>
        <p className={styles.subtitle}>Quelques informations pour démarrer.</p>
        <InscriptionForm />
        <p className={styles.footerLink}>
          Déjà un compte ? <Link href="/connexion">Se connecter</Link>
        </p>
      </div>
    </main>
  );
}
