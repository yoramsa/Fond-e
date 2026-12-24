import Link from "next/link";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { signOutAction } from "@/app/actions";
import styles from "../cabinet/(espace)/layout.module.css";

export default async function ConsoleLayout({ children }: { children: React.ReactNode }) {
  const { user } = await requirePlatformAdmin();

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.headerInner}>
          <Link href="/console" className={styles.brand}>
            <span className={styles.brandMark}>L</span>
            <span className={styles.brandName}>Légalgo</span>
            <span className={styles.cabinetName}>Console de supervision</span>
          </Link>
          <div className={styles.right}>
            <span className={styles.who}>{user.email}</span>
            <Link href="/console/regles" className={styles.navLink}>
              Règles
            </Link>
            <Link href="/cabinet" className={styles.navLink}>
              Mon cabinet
            </Link>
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
