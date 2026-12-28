import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Identite, type Trait } from "@/components/cabinet/identite";
import { Notes } from "@/components/cabinet/notes";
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

const COMPLEMENT = [
  ["forme", "Forme"],
  ["capital", "Capital"],
  ["cloture", "Fin du premier exercice"],
] as const;

/** La société, le client et les notes. Ce que chaque document établit se lit à la demande. */
export default async function InformationsPage({ params }: { params: Promise<{ id: string }> }) {
  const id = await lireId(params);
  const cible = { genre: "dossier", id } as const;
  const [[charge], notes] = await avec(dossierCabinet<Fiches>(id, FICHES), lireNotes(await createClient(), cible));
  if (!charge) notFound();
  const { dossier, evaluation } = charge;
  const { societe, client_id, client_full_name, client_email, created_at } = dossier;
  const { denomination, ...identite } = identiteSociete(dossier, evaluation);
  const nom = denomination?.valeur ?? societe?.denomination;
  const essentiel: Trait[] = [
    ...(nom ? [{ label: "Société", valeur: nom, source: denomination?.source, ...(societe ? { lien: `/cabinet/societes/${societe.id}` } : {}) }] : []),
    ...(identite.siren ? [{ label: "SIREN", valeur: formatSiren(identite.siren.valeur), source: identite.siren.source }] : []),
    ...(identite.siege ? [{ label: "Siège", ...identite.siege }] : []),
    ...(identite.president ? [{ label: "Président", ...identite.president }] : []),
    { label: "Client", valeur: client_full_name, ...(client_id ? { lien: `/cabinet/clients/${client_id}` } : {}) },
    { label: "E-mail", valeur: client_email, lien: `mailto:${client_email}` },
    { label: "Confiée le", valeur: formatDate(created_at) },
  ];
  const complement = COMPLEMENT.flatMap(([cle, label]) => (identite[cle] ? [{ label, ...identite[cle] }] : []));

  return (
    <Espace dossier={dossier} cle="informations">
      <Identite essentiel={essentiel} complement={complement} />
      <Notes cible={cible} notes={notes} />
    </Espace>
  );
}
