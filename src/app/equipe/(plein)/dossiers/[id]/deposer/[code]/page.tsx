import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LecturesOubliees } from "@/components/dossier/lectures-oubliees";
import { SuiviLecture } from "@/components/dossier/suivi-lecture";
import { Deposer } from "@/components/equipe/deposer";
import { adresseDossier, nomDossier } from "@/lib/adresses";
import { dossierEquipe } from "@/lib/dossiers";
import { documentsEnLecture } from "@/lib/engine/evaluation";
import { formalite } from "@/lib/engine/formalites";
import { RECONNUES_A_LA_MAIN, type PieceCode } from "@/lib/engine/pieces";
import { estActe } from "@/lib/engine/statuts/actes";
import { FICHES } from "@/lib/fiches-documents";
import { pointsDuDossier } from "@/lib/points";

export const metadata: Metadata = { title: "Déposer un document" };

export default async function DeposerPage({ params }: { params: Promise<{ id: string; code: string }> }) {
  const { id, code } = await params;
  const [charge] = await dossierEquipe(id);
  const attente = charge?.evaluation.attentes.find((item) => item.code === code);
  if (!charge || !attente) notFound();
  const { dossier, evaluation } = charge;
  const accepte: readonly PieceCode[] = formalite(dossier.formality_type)?.attentes.find((item) => item.code === code)?.accepte ?? [];
  const points = pointsDuDossier(charge);
  const fiche = FICHES[code];
  return (
    <>
      <SuiviLecture documentIds={documentsEnLecture(evaluation)} />
      <LecturesOubliees seul documentIds={evaluation.documents.filter(({ jamaisLu }) => jamaisLu).map((document) => document.id)} />
      <Deposer
        dossierId={id}
        cabinetId={dossier.cabinet_id}
        nom={nomDossier(dossier)}
        titre={attente.label}
        utilite={fiche?.utilite ?? attente.description}
        qui={fiche?.qui ?? attente.qui}
        etapes={fiche?.etapes ?? []}
        verifier={fiche?.verifier ?? []}
        preparer={estActe(code) && attente.statut !== "sans_objet" ? adresseDossier(id, `/actes/${code}`) : null}
        comparer={attente.aComparer ? adresseDossier(id, "/statuts") : null}
        suite={adresseDossier(id, code === "preuve_depot" && attente.statut === "trouvee" ? "/depot" : "")}
        recu={attente.statut === "trouvee"}
        documents={evaluation.documents.map((document) => ({
          id: document.id,
          nom: document.nom,
          lecture: document.lecture,
          reconnu: document.pieces.map(({ label }) => label).join(", "),
          aConfirmer: accepte.find((type) => RECONNUES_A_LA_MAIN.has(type)) ?? null,
          attendu: document.pieces.some(({ type }) => accepte.includes(type)),
          confusion:
            code === "annonce_legale" && document.pieces.some(({ type }) => type === "texte_annonce_legale")
              ? "C'est le texte de l'annonce, pas la preuve de sa parution. Envoyez-le au journal, puis déposez ici l'attestation qu'il vous remet."
              : undefined,
          suite: points.find(({ documentId }) => documentId === document.id)?.href ?? adresseDossier(id, `/documents/${document.id}`),
        }))}
      />
    </>
  );
}
