import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Acte } from "@/components/equipe/acte";
import { adresseDossier, nomDossier } from "@/lib/adresses";
import { dossierEquipe } from "@/lib/dossiers";
import { estUtilisable } from "@/lib/engine/informations";
import { estActe, preparerActe } from "@/lib/engine/statuts/actes";

export const metadata: Metadata = { title: "Préparer un document" };

export default async function ActePage({ params }: { params: Promise<{ id: string; code: string }> }) {
  const { id, code } = await params;
  const [charge] = await dossierEquipe(id);
  // Les modèles disponibles sont ceux de la création de SASU.
  if (charge?.dossier.formality_type !== "creation_sasu" || !estActe(code)) notFound();
  const { dossier, evaluation } = charge;
  const reponse = (cle: string) => dossier.informations.find((information) => information.code === cle && estUtilisable(information))?.valeur ?? "";
  return (
    <Acte
      dossierId={id}
      nom={nomDossier(dossier)}
      projet={preparerActe(code, dossier, evaluation)}
      deposer={adresseDossier(id, `/deposer/${code}`)}
      recu={evaluation.attentes.some((attente) => attente.code === code && attente.statut === "trouvee")}
      parution={{ support: reponse("annonce_support"), date: reponse("annonce_parution"), reference: reponse("annonce_reference") }}
      direct={dossier.contact_autorise === true}
    />
  );
}
