import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DepotInpi } from "@/components/equipe/depot";
import { adresseDossier, nomDossier } from "@/lib/adresses";
import { dossierEquipe } from "@/lib/dossiers";
import { depotActif } from "@/lib/engine/depot";
import { PIECES_DU_DEPOT } from "@/lib/engine/formalites";
import type { StatutAttente } from "@/lib/engine/evaluation";

export const metadata: Metadata = { title: "Dépôt à l'INPI" };

const RESTE: Record<Exclude<StatutAttente, "trouvee" | "sans_objet">, string> = {
  a_fournir: "À obtenir",
  a_remplacer: "À remplacer",
  a_verifier: "À vérifier",
  a_determiner: "À décider : est-ce nécessaire ?",
  a_signer: "À faire signer",
  possible: "À obtenir",
  a_venir: "Pas encore",
};

export default async function DepotPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [charge] = await dossierEquipe(id);
  if (!charge || charge.dossier.formality_type !== "creation_sasu") notFound();
  const { dossier, evaluation } = charge;
  const attente = (code: string) => evaluation.attentes.find((item) => item.code === code);
  const fichier = (cle: string | null | undefined) => {
    const document = cle ? evaluation.documents.find((d) => d.id === cle) : undefined;
    return document ? { id: document.id, nom: document.nom } : null;
  };
  const preuve = attente("preuve_depot");
  const actif = depotActif(dossier);
  return (
    <DepotInpi
      dossierId={id}
      retour={adresseDossier(id)}
      nom={nomDossier(dossier)}
      pieces={PIECES_DU_DEPOT.flatMap((code) => {
        const piece = attente(code);
        if (!piece || piece.statut === "sans_objet") return [];
        const document = fichier(piece.documentId);
        return [{ code, label: piece.label, document, reste: piece.statut === "trouvee" ? null : RESTE[piece.statut], href: adresseDossier(id, `/deposer/${code}`) }];
      })}
      pret={preuve?.ouverte === true}
      preuve={fichier(preuve?.documentId)}
      deposerPreuve={adresseDossier(id, "/deposer/preuve_depot")}
      deposerKbis={adresseDossier(id, "/deposer/kbis")}
      demander={adresseDossier(id, "/demande")}
      actif={actif}
      depots={(dossier.depots ?? []).toSorted((a, b) => b.created_at.localeCompare(a.created_at))}
    />
  );
}
