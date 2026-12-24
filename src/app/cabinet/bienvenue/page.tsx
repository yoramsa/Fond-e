import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import styles from "../../shared.module.css";
import { BienvenueForm } from "./form";

export default async function BienvenuePage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/connexion");
  }

  const { data: existing } = await supabase
    .from("cabinet_members")
    .select("cabinet_id")
    .eq("user_id", user.id)
    .maybeSingle();

  if (existing) {
    redirect("/cabinet");
  }

  return (
    <main className={styles.authShell}>
      <div className={styles.authCard}>
        <div className={styles.brand}>
          <span className={styles.brandMark}>L</span>
          <span className={styles.brandName}>Légalgo</span>
        </div>
        <h1 className={styles.title}>Configuration de votre espace…</h1>
        <p className={styles.subtitle}>Un instant, nous préparons votre cabinet.</p>
        <BienvenueForm />
      </div>
    </main>
  );
}
