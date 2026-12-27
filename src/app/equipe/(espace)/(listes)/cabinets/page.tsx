import Link from "@/components/ui/lien";
import { Affecter } from "@/components/equipe/affecter";
import { Inviter } from "@/components/equipe/inviter";
import liste from "@/components/espace/liste.module.css";
import { adresse } from "@/components/espace/pagination";
import { Avatar } from "@/components/ui/avatar";
import { Vide } from "@/components/ui/vide";
import { requireEquipe } from "@/lib/auth/guards";
import { pluriel } from "@/lib/format";
import { invitationsEnAttente } from "@/lib/invitations";
import styles from "./page.module.css";

export default async function CabinetsPage() {
  const { supabase } = await requireEquipe();
  const [cabinets, membres, invitations] = await Promise.all([
    supabase.from("cabinets").select("id, name, interlocuteur, dossiers(count)").order("name").limit(1000),
    supabase.from("equipe_legalgo").select("user_id, nom").eq("actif", true).order("nom"),
    invitationsEnAttente(supabase, "cabinet"),
  ]);
  if (cabinets.error) throw new Error(`Lecture des cabinets impossible : ${cabinets.error.message}`);
  if (membres.error) throw new Error(`Lecture de l'équipe impossible : ${membres.error.message}`);

  return (
    <div className={liste.page}>
      <div className={liste.tete}>
        <h1>{cabinets.data.length === 0 ? "Cabinets" : pluriel(cabinets.data.length, "cabinet", "cabinets")}</h1>
      </div>
      <div className={styles.grille}>
        <div>
          <p className={liste.note}>L&apos;interlocuteur reçoit les nouveaux dossiers de son cabinet.</p>
          {cabinets.data.length === 0 ? (
            <Vide icone="buildings" titre="Aucun cabinet">
              <p>Un cabinet rejoint Légalgo avec une invitation.</p>
            </Vide>
          ) : (
            <ul className={styles.cabinets}>
              {cabinets.data.map(({ id, name, interlocuteur, dossiers }) => (
                <li key={id}>
                  <Avatar nom={name} ton="societe" />
                  <Link href={adresse("/equipe/dossiers", { cabinet: id })}>
                    <b>{name}</b>
                    <small>{pluriel(dossiers[0]?.count ?? 0, "dossier", "dossiers")}</small>
                  </Link>
                  <span className={styles.interlocuteur}>
                    <small>Interlocuteur</small>
                    <Affecter sujet="cabinet" id={id} valeur={interlocuteur} membres={membres.data} label={`Interlocuteur de ${name}`} />
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Inviter type="cabinet" enAttente={invitations} />
      </div>
    </div>
  );
}
