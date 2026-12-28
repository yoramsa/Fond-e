import type { Metadata } from "next";
import { notFound } from "next/navigation";
import fiche from "@/components/cabinet/fiche.module.css";
import { Notes } from "@/components/cabinet/notes";
import Link from "@/components/ui/lien";
import { avec } from "@/lib/auth/guards";
import { dossierCabinet } from "@/lib/dossiers";
import { identiteSociete } from "@/lib/engine/classement";
import { formatDate, formatSiren } from "@/lib/format";
import { lireNotes } from "@/lib/repertoire";
import { createClient } from "@/lib/supabase/server";
import { Espace, lireId } from "../espace";

export const metadata: Metadata = { title: "Informations et notes" };

/** Les fiches du répertoire auxquelles le dossier est lié. */
const FICHES = "client_id, societe:societes(id, denomination)";
type Fiches = { client_id: string | null; societe: { id: string; denomination: string } | null };

const TRAITS = [
  ["denomination", "Nom"],
  ["forme", "Forme"],
  ["siren", "SIREN"],
  ["siege", "Siège"],
  ["capital", "Capital"],
  ["president", "Président"],
  ["cloture", "Fin du premier exercice"],
] as const;

export default async function InformationsPage({ params }: { params: Promise<{ id: string }> }) {
  const id = await lireId(params);
  const cible = { genre: "dossier", id } as const;
  const [[charge], notes] = await avec(dossierCabinet<Fiches>(id, FICHES), lireNotes(await createClient(), cible));
  if (!charge) notFound();
  const { dossier, evaluation } = charge;
  const identite = identiteSociete(dossier, evaluation);

  return (
    <Espace dossier={dossier} cle="informations">
      <section>
        <h2>La société</h2>
        <dl className={fiche.identite}>
          {dossier.societe && !identite.denomination ? (
            <div>
              <dt>Nom</dt>
              <dd>
                <Link href={`/cabinet/societes/${dossier.societe.id}`}>{dossier.societe.denomination}</Link>
              </dd>
            </div>
          ) : null}
          {TRAITS.map(([cle, nom]) => {
            const trait = identite[cle];
            if (!trait) return null;
            const valeur = cle === "siren" ? formatSiren(trait.valeur) : trait.valeur;
            return (
              <div key={cle}>
                <dt>{nom}</dt>
                <dd>
                  {cle === "denomination" && dossier.societe ? <Link href={`/cabinet/societes/${dossier.societe.id}`}>{valeur}</Link> : valeur}
                  <small>{trait.source}</small>
                </dd>
              </div>
            );
          })}
        </dl>
      </section>
      <section>
        <h2>Le client</h2>
        <dl className={fiche.identite}>
          <div>
            <dt>Nom</dt>
            <dd>{dossier.client_id ? <Link href={`/cabinet/clients/${dossier.client_id}`}>{dossier.client_full_name}</Link> : dossier.client_full_name}</dd>
          </div>
          <div>
            <dt>E-mail</dt>
            <dd>{dossier.client_email}</dd>
          </div>
          <div>
            <dt>Dossier confié le</dt>
            <dd>{formatDate(dossier.created_at)}</dd>
          </div>
        </dl>
      </section>
      <Notes cible={cible} notes={notes} />
    </Espace>
  );
}
