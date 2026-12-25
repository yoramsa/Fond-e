import type { Route } from "next";
import Link from "next/link";
import { Affecter } from "@/components/equipe/affecter";
import { Inviter } from "@/components/equipe/inviter";
import dossier from "@/components/dossier/dossier.module.css";
import { requireEquipe } from "@/lib/auth/guards";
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
    <div>
      <h1 className={dossier.client}>Cabinets ({cabinets.data.length})</h1>
      <p className={styles.sousTitre}>L&apos;interlocuteur reçoit les nouveaux dossiers de son cabinet.</p>
      <div className={dossier.grid}>
        <ul className={styles.liste}>
          {cabinets.data.map(({ id, name, interlocuteur, dossiers }) => {
            const nombre = dossiers[0]?.count ?? 0;
            return (
              <li key={id}>
                <Link href={`/equipe?vue=tous&cabinet=${id}` as Route} className={dossier.docLink}>
                  {name}
                </Link>
                <span className={dossier.docMeta}>{nombre > 1 ? `${nombre} dossiers` : `${nombre} dossier`}</span>
                <Affecter
                  sujet="cabinet"
                  id={id}
                  valeur={interlocuteur}
                  membres={membres.data}
                  label={`Interlocuteur de ${name}`}
                />
              </li>
            );
          })}
        </ul>
        <Inviter type="cabinet" enAttente={invitations} />
      </div>
    </div>
  );
}
