import dossier from "@/components/dossier/dossier.module.css";
import equipe from "@/components/equipe/equipe.module.css";
import { Inviter } from "@/components/equipe/inviter";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { invitationsEnAttente } from "@/lib/invitations";
import { Membre } from "./membre";

/** L'administration compose l'équipe opérationnelle, sans en faire partie pour autant. */
export default async function EquipePage() {
  const { supabase } = await requirePlatformAdmin();
  const [membres, invitations] = await Promise.all([
    supabase.from("equipe_legalgo").select("user_id, nom, actif").order("nom"),
    invitationsEnAttente(supabase, "equipe"),
  ]);
  if (membres.error) throw new Error(`Lecture de l'équipe impossible : ${membres.error.message}`);

  return (
    <div>
      <h1 className={dossier.client}>Équipe opérationnelle</h1>
      <p className={dossier.stateDescription}>
        Ces personnes traitent les dossiers de tous les cabinets. Elles n&apos;ont accès ni au journal, ni aux règles.
      </p>
      <br />
      <div className={dossier.grid}>
        <section className={equipe.card}>
          <h2 className={equipe.titre}>Membres ({membres.data.length})</h2>
          {membres.data.length === 0 ? (
            <p className={equipe.texte}>Personne pour l&apos;instant. Invitez un premier membre.</p>
          ) : (
            <ul className={equipe.elements}>
              {membres.data.map(({ user_id, nom, actif }) => (
                <Membre key={user_id} id={user_id} nom={nom} actif={actif} />
              ))}
            </ul>
          )}
        </section>
        <Inviter type="equipe" enAttente={invitations} />
      </div>
    </div>
  );
}
