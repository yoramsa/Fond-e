import { notFound } from "next/navigation";
import Link from "@/components/ui/lien";
import styles from "@/components/dossier/fiche.module.css";
import { DemandesEnCours, type DemandeAffichee } from "@/components/equipe/demandes-en-cours";
import { LienDuClient } from "@/components/equipe/lien-client";
import { Icone } from "@/components/ui/icone";
import { adresseDossier } from "@/lib/adresses";
import { requireEquipe } from "@/lib/auth/guards";
import { lireDossier, type DossierEvalue } from "@/lib/dossiers";
import { lienActif, proposerDemande, suivreElements } from "@/lib/engine/demandes";
import { pluriel } from "@/lib/format";

function lireDemandes({ dossier, evaluation }: DossierEvalue): DemandeAffichee[] {
  const refuse = (code: string) => evaluation.attentes.some((a) => a.code === code && a.statut === "a_remplacer");
  const suivis = suivreElements(dossier, evaluation).map(({ id, libelle, code, genre, etat }) => ({
    id, libelle, code, genre, etat: genre === "document" && etat === "recu" && refuse(code) ? ("a_remplacer" as const) : etat,
  }));
  return dossier.demandes
    .filter(({ annulee_le }) => !annulee_le)
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .map(({ id, destinataire, created_at, demande_elements }) => ({
      id, destinataire, created_at,
      // Un élément redemandé depuis n'est suivi que dans la demande la plus récente.
      elements: suivis.filter((suivi) => demande_elements.some((element) => element.id === suivi.id)),
    }))
    .filter(({ elements }) => elements.length > 0);
}

export default async function DemandesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase } = await requireEquipe();
  const charge = await lireDossier(supabase, id);
  if (!charge) notFound();
  const { dossier, evaluation } = charge;
  const demandes = lireDemandes(charge);
  const reste = proposerDemande(dossier, evaluation).filter(({ enPlus, facultatif }) => !enPlus && !facultatif).length;
  return (
    <div className={styles.page}>
      <section className={styles.section} id="demande">
        {demandes.length > 0 ? (
          <h2>
            Demandes faites
            <small>
              <Link href={adresseDossier(id, "/demande")} className="lien">
                <Icone nom="plus" />
                {reste > 0 ? pluriel(reste, "élément pas encore demandé", "éléments pas encore demandés") : "Demander autre chose"}
              </Link>
            </small>
          </h2>
        ) : null}
        <DemandesEnCours demandes={demandes} client={dossier.client_full_name} dossierId={id} />
      </section>
      <LienDuClient
        dossierId={id}
        client={dossier.client_full_name}
        contactAutorise={dossier.contact_autorise}
        lien={lienActif(dossier)}
        attendu={suivreElements(dossier, evaluation).some(({ destinataire, etat }) => destinataire === "client" && etat === "attendu")}
      />
    </div>
  );
}
