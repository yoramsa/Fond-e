import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import styles from "../shared.module.css";
import { ConnexionForm } from "./form";

export default async function ConnexionPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (user) {
    redirect("/cabinet");
  }

  const { next } = await searchParams;

  return (
    <main className={styles.authShell}>
      <div className={styles.authCard}>
        <div className={styles.brand}>
          <span className={styles.brandMark}>L</span>
          <span className={styles.brandName}>Légalgo</span>
        </div>
        <h1 className={styles.title}>Connexion</h1>
        <p className={styles.subtitle}>Accédez à l&apos;espace de votre cabinet.</p>
        <ConnexionForm next={next} />
        <p className={styles.footerLink}>
          Pas encore de compte ? <Link href="/inscription">Créer un cabinet</Link>
        </p>
      </div>
    </main>
  );
}
