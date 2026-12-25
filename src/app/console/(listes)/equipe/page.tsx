import type { Metadata } from "next";
import fiche from "@/components/dossier/fiche.module.css";
import { Inviter } from "@/components/equipe/inviter";
import { Vide } from "@/components/ui/vide";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { invitationsEnAttente } from "@/lib/invitations";
import { Membre } from "./membre";

export const metadata: Metadata = { title: "Membres" };

/** L'administration compose l'équipe opérationnelle, sans en faire partie pour autant. */
export default async function EquipePage() {
  const { supabase } = await requirePlatformAdmin();
  const [membres, invitations] = await Promise.all([
    supabase.from("equipe_legalgo").select("user_id, nom, actif").order("nom"),
    invitationsEnAttente(supabase, "equipe"),
  ]);
  if (membres.error) throw new Error(`Lecture de l'équipe impossible : ${membres.error.message}`);

  return (
    <div className={fiche.page}>
      <div>
        <h1>Équipe opérationnelle</h1>
        <p className="doux">
          Ces personnes traitent les dossiers de tous les cabinets. Elles n&apos;ont accès ni au journal, ni aux règles.
        </p>
      </div>
      <section className={fiche.section}>
        <h2>Membres ({membres.data.length})</h2>
        {membres.data.length === 0 ? (
          <Vide icone="users-three" titre="Personne pour l'instant">
            <p>Invitez un premier membre.</p>
          </Vide>
        ) : (
          <ul className={fiche.carte}>
            {membres.data.map(({ user_id, nom, actif }) => (
              <Membre key={user_id} id={user_id} nom={nom} actif={actif} />
            ))}
          </ul>
        )}
      </section>
      <Inviter type="equipe" enAttente={invitations} />
    </div>
  );
}
