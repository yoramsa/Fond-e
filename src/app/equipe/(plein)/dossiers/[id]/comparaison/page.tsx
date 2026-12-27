import type { Metadata, Route } from "next";
import { notFound, redirect } from "next/navigation";
import { ComparaisonPlein, type CoteAffiche, type Correction } from "@/components/equipe/comparaison";
import { adresseDossier, nomDossier } from "@/lib/adresses";
import { requireEquipe } from "@/lib/auth/guards";
import { lireDossier } from "@/lib/dossiers";
import { planifierCorrection } from "@/lib/engine/correction";
import { cibleChamp } from "@/lib/engine/evaluation";
import { formalite } from "@/lib/engine/formalites";
import { formatDate, prenomDe } from "@/lib/format";
import { motsDeComparaison, pointsDuDossier } from "@/lib/points";

export const metadata: Metadata = { title: "Comparer" };

const PAR = { cabinet: () => "du cabinet", equipe: () => "de l'équipe" } as const;

export default async function ComparaisonPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ cible?: string }>;
}) {
  const [{ id }, { cible }] = await Promise.all([params, searchParams]);
  const { supabase } = await requireEquipe();
  const charge = await lireDossier(supabase, id);
  if (!charge) notFound();
  const { dossier, evaluation } = charge;
  const comparaison = evaluation.comparaisons.find((c) => c.cible === cible);
  // Une source a changé depuis : la contradiction n'existe plus sous cette forme.
  if (!comparaison) redirect(adresseDossier(id));

  const mots = motsDeComparaison(comparaison);
  const entreReponses = comparaison.elements.every((element) => element.code !== null);
  const codeDeclare = entreReponses ? null : comparaison.elements.find((element) => element.code !== null)?.code;
  const reponse = dossier.informations.find((information) => information.code === codeDeclare);
  const prenom = prenomDe(dossier.client_full_name);

  const aDemander = dossier.contact_autorise ? `à ${prenom}` : "au cabinet";
  const questionDe = (code: string) => formalite(dossier.formality_type)?.informations.find((i) => i.code === code)?.question ?? code;
  /** Ce que garder ce côté corrige, partout où l'autre valeur apparaît. */
  const corriger = (cote: 0 | 1): Correction | null => {
    const plan = planifierCorrection(dossier, evaluation, comparaison.cible, cote);
    if (!plan) return null;
    const enFace = comparaison.elements[1 - cote]!;
    const lecture = plan.lectures.find(({ documentId }) => documentId === enFace.documentId);
    const nom = (documentId: string) => evaluation.documents.find((d) => d.id === documentId)!.nom;
    const question = lecture && `Pouvez-vous envoyer un autre document : ${lecture.label.toLowerCase()} ? Celui que nous avons reçu indique « ${enFace.valeur.slice(0, 120)} ».`;
    return {
      sources: [
        ...plan.lectures.map(({ documentId, label }) => ({ titre: label, detail: nom(documentId) })),
        ...plan.reponses.map((code) => ({ titre: "Réponse enregistrée", detail: questionDe(code) })),
        ...plan.statuts.map((documentId) => ({ titre: "Projet de statuts, à refaire", detail: nom(documentId) })),
      ],
      redemander: question
        ? { href: adresseDossier(id, `/demande?${new URLSearchParams({ question })}`), label: `Redemander le document ${aDemander}` }
        : null,
    };
  };

  const cotes = comparaison.elements.map((element, i): CoteAffiche => {
    const correction = corriger(i === 0 ? 0 : 1);
    const document = evaluation.documents.find((d) => d.id === element.documentId);
    if (!document) {
      const declare = dossier.informations.find((information) => information.code === element.code);
      return {
        origine: declare
          ? `Réponse ${declare.origine === "client" ? `de ${prenom}` : PAR[declare.origine]()}, le ${formatDate(declare.updated_at)}`
          : element.origine,
        valeur: element.valeur,
        document: null,
        question: declare ? questionDe(declare.code) : null,
        correction,
      };
    }
    const trouve = document.pieces
      .flatMap((piece) => piece.champs.map((champ) => ({ piece: piece.cle, champ })))
      .find(({ champ }) => champ.valeur === element.valeur);
    const page = trouve?.champ.lu?.page ?? 1;
    return {
      origine: `${document.pieces[0]?.label ?? element.origine}, page ${page}`,
      valeur: element.valeur,
      document: {
        url: `/fichiers/${document.id}`,
        nom: document.nom,
        page,
        ouvrir: adresseDossier(id, `/documents/${document.id}${trouve ? `?${new URLSearchParams({ q: cibleChamp(trouve.piece, trouve.champ.cle) })}` : ""}`),
      },
      question: null,
      correction,
    };
  });

  const points = pointsDuDossier(charge);
  const rang = points.findIndex(({ cle }) => cle === comparaison.cible);
  const suivant = rang < 0 ? null : (points[rang + 1]?.href ?? null);
  const autre = suivant ?? points.find((_, i) => i !== rang)?.href ?? adresseDossier(id);
  return (
    <ComparaisonPlein
      key={comparaison.cible}
      dossierId={id}
      societe={nomDossier(dossier)}
      cible={comparaison.cible}
      empreinte={comparaison.empreinte}
      titre={mots.question}
      phrase={
        reponse?.origine === "client" && comparaison.statut === "ecart"
          ? `${prenom} a donné une réponse, le document en montre une autre.`
          : comparaison.explication
      }
      garder={mots.garder}
      cotes={cotes}
      leve={comparaison.leve}
      position={rang < 0 ? null : { rang: rang + 1, total: points.length }}
      precedent={points[rang - 1]?.href ?? null}
      suivant={suivant}
      apres={autre}
      corriger={entreReponses ? adresseDossier(id, "/informations#informations") : null}
      demander={{
        href: adresseDossier(id, `/demande?${new URLSearchParams({ question: mots.reposer || mots.question })}`) as Route,
        a: aDemander,
      }}
    />
  );
}
