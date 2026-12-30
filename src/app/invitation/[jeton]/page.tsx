import type { Metadata } from "next";
import { signOutAction } from "@/app/actions";
import { PageSimple } from "@/components/ui/page-simple";
import { createClient } from "@/lib/supabase/server";
import { InvitationForm } from "./form";

export const metadata: Metadata = {
  title: "Invitation",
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

  if (!invitation) {
    return (
      <PageSimple icone="link-break" titre="Invitation non valable">
        <p>Elle a déjà servi, a expiré ou a été annulée. Demandez-en une nouvelle à la personne qui vous a invité.</p>
      </PageSimple>
    );
  }
  if (session.user) {
    return (
      <PageSimple icone="user" titre="Vous êtes déjà connecté">
        <p>Cette invitation est destinée à {invitation.email}. Déconnectez-vous, puis ouvrez de nouveau le lien.</p>
        <form action={signOutAction}>
          <button type="submit" className="btn btn1">
            Se déconnecter
          </button>
        </form>
      </PageSimple>
    );
  }
  return (
    <PageSimple titre={invitation.cabinet ?? "Équipe Légalgo"}>
      <p>
        {invitation.type === "cabinet"
          ? "Ouvrez l'espace de votre cabinet. Il ne reste que deux informations."
          : invitation.type === "collaborateur"
            ? "Votre cabinet vous ouvre un accès à ses formalités. Il ne reste que deux informations."
            : "Ouvrez votre accès à l'espace opérationnel."}
      </p>
      <InvitationForm invitation={jeton} email={invitation.email} />
    </PageSimple>
  );
}
