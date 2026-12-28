import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Evenement, Historique } from "@/components/cabinet/historique";
import styles from "@/components/cabinet/historique.module.css";
import { avec } from "@/lib/auth/guards";
import { dossierCabinet } from "@/lib/dossiers";
import { formatDate, jourRelatif } from "@/lib/format";
import { essentiels, raconterSuivi, relever } from "@/lib/historique";
import { lireHistorique } from "@/lib/repertoire";
import { createClient } from "@/lib/supabase/server";
import { Espace, lireId } from "../espace";

export const metadata: Metadata = { title: "Suivi des actions" };

/** Les derniers événements qui comptent, prêts à l'ouverture. Le reste de l'historique ne se charge que si on le demande. */
export default async function SuiviActionsPage({ params }: { params: Promise<{ id: string }> }) {
  const id = await lireId(params);
  const [[charge], { faits, suite }] = await avec(dossierCabinet(id), lireHistorique(await createClient(), id));
  if (!charge) notFound();
  const tous = raconterSuivi(faits, relever(charge), charge.dossier.formality_type);
  const recents = essentiels(tous);
  return (
    <Espace dossier={charge.dossier} cle="suivi">
      <Historique dossierId={id} complet={tous.length === recents.length && !suite}>
        <ol className={styles.faits}>
          {recents.map((fait) => {
            const jour = jourRelatif(fait.a);
            return <Evenement key={fait.id} fait={fait} quand={/^\d/.test(jour) ? `Le ${formatDate(fait.a)}` : jour} bref />;
          })}
        </ol>
      </Historique>
    </Espace>
  );
}
