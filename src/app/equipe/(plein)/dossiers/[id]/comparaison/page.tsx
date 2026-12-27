import type { Metadata, Route } from "next";
import { notFound, redirect } from "next/navigation";
import { ComparaisonPlein, type CoteAffiche, type Correction } from "@/components/equipe/comparaison";
import { adresseDossier, nomDossier } from "@/lib/adresses";
import { requireEquipe } from "@/lib/auth/guards";
import { lireDossier } from "@/lib/dossiers";
import { cibleChamp, CIBLE_HORS_SUJET } from "@/lib/engine/evaluation";
import { formalite } from "@/lib/engine/formalites";
import { formatDate, prenomDe } from "@/lib/format";
import { informationComparee, memeValeurAttendue, motsDeComparaison, pointsDuDossier } from "@/lib/points";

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
  const declaree = informationComparee(comparaison);
  const siConnue = dossier.informations.some((information) => information.code === declaree) ? declaree : null;
  const entreReponses = comparaison.elements.every((element) => element.code !== null);
  const codeDeclare = entreReponses ? null : comparaison.elements.find((element) => element.code !== null)?.code;
  const reponse = dossier.informations.find((information) => information.code === codeDeclare);
  const prenom = prenomDe(dossier.client_full_name);

  const aDemander = dossier.contact_autorise ? `à ${prenom}` : "au cabinet";
  /** Ce qu'il faut corriger de ce côté quand l'autre est le bon. Rien si personne ne peut le faire sans deviner. */
  const corrections = comparaison.elements.map((element): Correction | null => {
    if (!memeValeurAttendue(comparaison)) return null;
    if (element.code !== null) return { genre: "reponse", code: element.code };
    const document = evaluation.documents.find((d) => d.id === element.documentId);
    const piece = document?.pieces.find(({ cle }) => cle === element.champ?.piece);
    if (!document || !piece || !element.champ) return null;
    // Le texte vient de Légalgo : il n'a pas été mal lu, il est à refaire.
    const deLegalgo =
      piece.type === "statuts" &&
      piece.champs.some(({ cle, valeur }) => cle === "projet" && valeur === "oui") &&
      dossier.documents.find((d) => d.id === document.id)?.origine === "equipe";
    if (deLegalgo) return { genre: "statuts", documentId: document.id, ecarter: CIBLE_HORS_SUJET, code: siConnue };
    const question = `Pouvez-vous envoyer un autre document : ${piece.label.toLowerCase()} ? Celui que nous avons reçu indique « ${element.valeur.slice(0, 120)} ».`;
    return {
      genre: "lecture",
      documentId: document.id,
      cible: cibleChamp(element.champ.piece, element.champ.cle),
      redemander: { href: adresseDossier(id, `/demande?${new URLSearchParams({ question })}`), label: `Le redemander ${aDemander}` },
    };
  });

  const cotes = comparaison.elements.map((element, i): CoteAffiche => {
    const correction = corrections[1 - i] ?? null;
    const document = evaluation.documents.find((d) => d.id === element.documentId);
    if (!document) {
      const declare = dossier.informations.find((information) => information.code === element.code);
      return {
        origine: declare
          ? `Réponse ${declare.origine === "client" ? `de ${prenom}` : PAR[declare.origine]()}, le ${formatDate(declare.updated_at)}`
          : element.origine,
        valeur: element.valeur,
        document: null,
        question: declare ? (formalite(dossier.formality_type)?.informations.find((i) => i.code === element.code)?.question ?? null) : null,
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
