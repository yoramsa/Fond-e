import type { Metadata } from "next";
import fiche from "@/components/dossier/fiche.module.css";
import { Inviter } from "@/components/equipe/inviter";
import { avec, requireCabinetMember } from "@/lib/auth/guards";
import { invitationsEnAttente } from "@/lib/invitations";
import { createClient } from "@/lib/supabase/server";
import { Collaborateur, type MembreDuCabinet } from "./collaborateur";

export const metadata: Metadata = { title: "Collaborateurs" };

/** Tous voient qui travaille au cabinet. Seul un responsable invite, change un rôle ou retire un accès. */
export default async function CollaborateursPage() {
  const supabase = await createClient();
  const lecture = supabase.from("cabinet_members").select("user_id, nom, role, actif, cabinet_id").order("actif", { ascending: false }).order("nom");
  const [{ user, cabinet, cabinetId }, membres] = await avec(requireCabinetMember(), Promise.resolve(lecture));
  if (membres.error) throw new Error(`Lecture des collaborateurs impossible : ${membres.error.message}`);
  const responsable = cabinet?.responsable === true;
  const enAttente = responsable ? await invitationsEnAttente(supabase, "collaborateur") : [];
  // Une personne qui est aussi dans l'équipe Légalgo lit tous les cabinets : ici, seulement le sien.
  const siens: (MembreDuCabinet & { cabinet_id: string })[] = membres.data.filter(({ cabinet_id }) => cabinet_id === cabinetId);

  return (
    <div className={fiche.page}>
      <div>
        <h1>Collaborateurs</h1>
        <p className="doux">Chacun suit toutes les formalités du cabinet, avec son propre accès.</p>
      </div>
      <section className={fiche.section}>
        <h2>Votre cabinet ({siens.filter(({ actif }) => actif).length})</h2>
        <ul className={fiche.carte}>
          {siens.map((membre) => (
            <Collaborateur key={membre.user_id} membre={membre} moi={membre.user_id === user.id} modifiable={responsable} />
          ))}
        </ul>
      </section>
      {responsable ? <Inviter type="collaborateur" enAttente={enAttente} /> : <p className="doux">Pour inviter quelqu&apos;un, demandez à un responsable du cabinet.</p>}
    </div>
  );
}
