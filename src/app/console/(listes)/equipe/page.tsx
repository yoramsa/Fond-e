import type { Metadata } from "next";
import fiche from "@/components/dossier/fiche.module.css";
import { Inviter } from "@/components/equipe/inviter";
import { Vide } from "@/components/ui/vide";
import { requirePlatformAdmin } from "@/lib/auth/guards";
import { formatDate } from "@/lib/format";
import { invitationsEnAttente } from "@/lib/invitations";
import { Membre } from "./membre";

export const metadata: Metadata = { title: "Membres" };

type Compte = { user_id: string; nom: string; equipe: boolean; actif: boolean; administration: boolean; protege_le: string | null };

/** L'administration compose l'équipe opérationnelle, sans en faire partie pour autant. */
export default async function EquipePage() {
  const { supabase, user } = await requirePlatformAdmin();
  const [comptes, invitations] = await Promise.all([
    supabase.rpc("comptes_internes"),
    invitationsEnAttente(supabase, "equipe"),
  ]);
  if (comptes.error) throw new Error(`Lecture de l'équipe impossible : ${comptes.error.message}`);
  const tous = comptes.data as Compte[];
  const membres = tous.filter(({ equipe }) => equipe);
  const administrateurs = tous.filter(({ administration }) => administration);
  const commun = ({ user_id, nom, protege_le }: Compte) => ({ id: user_id, nom, moi: user_id === user.id, protege: protege_le && formatDate(protege_le) });

  return (
    <div className={fiche.page}>
      <div>
        <h1>Équipe opérationnelle</h1>
        <p className="doux">
          Ces personnes traitent les dossiers de tous les cabinets. Elles n&apos;ont accès ni au journal, ni aux règles.
        </p>
      </div>
      <section className={fiche.section}>
        <h2>Membres ({membres.length})</h2>
        {membres.length === 0 ? (
          <Vide icone="users-three" titre="Personne pour l'instant">
            <p>Invitez un premier membre.</p>
          </Vide>
        ) : (
          <ul className={fiche.carte}>
            {membres.map((compte) => (
              <Membre key={compte.user_id} {...commun(compte)} actif={compte.actif} />
            ))}
          </ul>
        )}
      </section>
      <section className={fiche.section}>
        <h2>Administration ({administrateurs.length})</h2>
        <ul className={fiche.carte}>
          {administrateurs.map((compte) => (
            <Membre key={compte.user_id} {...commun(compte)} />
          ))}
        </ul>
      </section>
      <Inviter type="equipe" enAttente={invitations} />
    </div>
  );
}
