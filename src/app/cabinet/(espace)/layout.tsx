import Link from "next/link";
import { requireCabinetMember } from "@/lib/auth/guards";
import { signOutAction } from "@/app/actions";
import styles from "./layout.module.css";

export default async function EspaceCabinetLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { supabase, user, cabinetId } = await requireCabinetMember();

  const [{ data: cabinet }, { data: admin }] = await Promise.all([
    supabase.from("cabinets").select("name").eq("id", cabinetId).single(),
    supabase.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle(),
  ]);

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/cabinet" className={styles.brand}>
            <span className={styles.brandMark}>L</span>
            <span className={styles.brandName}>Légalgo</span>
            <span className={styles.cabinetName}>{cabinet?.name ?? ""}</span>
          </Link>
          <div className={styles.right}>
            <span className={styles.who}>{user.email}</span>
            {admin ? (
              <Link href="/console" className={styles.navLink}>
                Supervision
              </Link>
            ) : null}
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
