import type { Metadata } from "next";
import { signOutAction } from "@/app/actions";
import { createClient } from "@/lib/supabase/server";
import styles from "../../shared.module.css";
import { InvitationForm } from "./form";

export const metadata: Metadata = {
  title: "Invitation — Légalgo",
  robots: { index: false, follow: false },
  referrer: "same-origin",
};

export default async function InvitationPage({ params }: { params: Promise<{ jeton: string }> }) {
  const { jeton } = await params;
  const supabase = await createClient();
  const [{ data: session }, { data, error }] = await Promise.all([
    supabase.auth.getUser(),
    supabase.rpc("lire_invitation", { p_jeton: jeton }),
  ]);
  if (error) throw new Error(`Lecture de l'invitation impossible : ${error.message}`);
  const invitation: { type: string; email: string; cabinet: string | null } | undefined = data[0];

  return (
    <main className={styles.authShell}>
      <div className={styles.authCard}>
        <div className={styles.brand}>
          <span className={styles.brandMark}>L</span>
          <span className={styles.brandName}>Légalgo</span>
        </div>
        {!invitation ? (
          <>
            <h1 className={styles.title}>Invitation non valable</h1>
            <p className={styles.subtitle}>
              Elle a déjà servi, a expiré ou a été annulée. Demandez-en une nouvelle à votre interlocuteur Légalgo.
            </p>
          </>
        ) : session.user ? (
          <>
            <h1 className={styles.title}>Vous êtes déjà connecté</h1>
            <p className={styles.subtitle}>
              Cette invitation est destinée à {invitation.email}. Déconnectez-vous, puis ouvrez de nouveau le lien.
            </p>
            <form action={signOutAction}>
              <button type="submit" className={`${styles.button} ${styles.buttonPrimary}`}>
                Se déconnecter
              </button>
            </form>
          </>
        ) : (
          <>
            <h1 className={styles.title}>{invitation.cabinet ?? "Équipe Légalgo"}</h1>
            <p className={styles.subtitle}>
              {invitation.type === "cabinet"
                ? "Ouvrez l'espace de votre cabinet. Il ne reste que deux informations."
                : "Ouvrez votre accès à l'espace opérationnel."}
            </p>
            <InvitationForm invitation={jeton} email={invitation.email} />
          </>
        )}
      </div>
    </main>
  );
}
