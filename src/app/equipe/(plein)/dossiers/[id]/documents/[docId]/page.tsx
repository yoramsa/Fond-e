import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ReprendreLectures, SuiviLecture } from "@/components/dossier/suivi-lecture";
import { choixDeType, presenterDocument, presenterQuestion } from "@/components/equipe/presenter";
import { Verification } from "@/components/equipe/verification";
import { adresseDossier } from "@/lib/adresses";
import { requireEquipe } from "@/lib/auth/guards";
import { lireDossier } from "@/lib/dossiers";
import { cleQuestion, pointsDuDossier, questionsDuDocument } from "@/lib/points";

export const metadata: Metadata = { title: "Vérifier un document" };

export default async function DocumentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; docId: string }>;
  searchParams: Promise<{ q?: string }>;
}) {
  const [{ id, docId }, { q }] = await Promise.all([params, searchParams]);
  const { supabase } = await requireEquipe();
  const charge = await lireDossier(supabase, id);
  const document = charge?.evaluation.documents.find((item) => item.id === docId);
  if (!charge || !document) notFound();

  const questions = questionsDuDocument(document);
  const question = questions.find((item) => cleQuestion(item) === q) ?? questions[0] ?? null;
  // La place parmi tous les points du dossier : une fois répondu, on passe au suivant sans revenir en arrière.
  const points = pointsDuDossier(charge);
  const rang = question ? points.findIndex(({ cle }) => cle === `${docId}|${cleQuestion(question)}`) : -1;
  const suivant = (rang < 0 ? points.find(({ documentId }) => documentId !== docId) : points[rang + 1]) ?? null;
  const autre = suivant ?? points.find((_, i) => i !== rang) ?? null;

  return (
    <>
      <SuiviLecture documentIds={document.lecture === "en_cours" ? [docId] : []} />
      <ReprendreLectures documentIds={document.jamaisLu ? [docId] : []} />
      <Verification
        key={`${docId}|${document.analyse ? "lu" : "non"}|${question ? cleQuestion(question) : ""}`}
        dossierId={id}
        document={presenterDocument(charge, document)}
        question={question ? presenterQuestion(document, question) : null}
        position={rang < 0 ? null : { rang: rang + 1, total: points.length }}
        precedent={points[rang - 1]?.href ?? null}
        suivant={rang < 0 ? null : (suivant?.href ?? null)}
        apres={autre?.href ?? adresseDossier(id)}
        types={choixDeType(charge.dossier, docId)}
        demande={adresseDossier(id, "/demande")}
      />
    </>
  );
}
