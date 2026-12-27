import type { ChampCle, PieceCode } from "../pieces";
import { forme, rapprocher, type TypeValeur } from "../valeurs";
import type { ResultatControle } from "./controles";
import { SOURCES, type RegleMeta } from "./types";

/** Comparaisons entre pièces, avec la saisie d'ouverture du dossier et avec les réponses reçues. */
export type Origine = PieceCode | "dossier" | "reponse";
export type ValeurComparee = { piece: Origine; valeur: string };

type SourceComparee =
  | { piece: PieceCode; champs: readonly ChampCle[] }
  | { piece: "dossier"; champs: readonly ["client" | "societe"] }
  /** Réponse déclarée à une information demandée. */
  | { piece: "reponse"; code: string };

export type RegleComparaison = RegleMeta & {
  type: TypeValeur;
  /** La première source présente sert de référence ; les suivantes lui sont comparées. */
  sources: readonly SourceComparee[];
  /** Pièces d'une personne, sans rapport avec le président quand celui-ci est une société. */
  saufSociete?: readonly PieceCode[];
  comparer: (reference: ValeurComparee, autre: ValeurComparee) => ResultatControle;
};

const egal =
  (type: TypeValeur, ecart: "ecart" | "a_verifier" = "ecart") =>
  (reference: ValeurComparee, autre: ValeurComparee): ResultatControle => {
    switch (rapprocher(type, reference.valeur, autre.valeur)) {
      case "identique":
        return { statut: "conforme", explication: "Concordant." };
      case "proche":
        return { statut: "a_verifier", explication: "Presque identique : faute de frappe ou de lecture ?" };
      case "different":
        return { statut: ecart, explication: "Différent." };
    }
  };

/** Au moins la moitié du capital, sans le dépasser. */
function liberation(reference: ValeurComparee, autre: ValeurComparee, somme: string): ResultatControle {
  const capital = Number(forme("montant", reference.valeur));
  const verse = Number(forme("montant", autre.valeur));
  if (verse === capital) return { statut: "conforme", explication: "Capital entièrement libéré." };
  if (verse > capital) return { statut: "ecart", explication: `${somme} dépasse le capital.` };
  return verse * 2 >= capital
    ? { statut: "conforme", explication: "Capital libéré partiellement, au moins pour moitié." }
    : { statut: "ecart", explication: `${somme} est inférieure à la moitié du capital.` };
}

const meta = (id: string, titre: string, description: string, source: RegleMeta["source"], version = 1): RegleMeta => ({
  id: `CMP-${id}`,
  version,
  titre,
  description,
  source,
  validation: "a_valider",
});

const COHERENCE = { texte: "Cohérence attendue entre les pièces d'un même dossier" };

export const REGLES_COMPARAISON: readonly RegleComparaison[] = [
  {
    ...meta("DENOMINATION", "Dénomination", "La dénomination doit être la même dans toutes les pièces.", COHERENCE, 2),
    type: "texte",
    sources: [
      { piece: "statuts", champs: ["denomination"] },
      { piece: "dossier", champs: ["societe"] },
      { piece: "attestation_depot_fonds", champs: ["denomination"] },
      { piece: "liste_souscripteurs", champs: ["denomination"] },
      { piece: "attestation_annonce_legale", champs: ["denomination"] },
      { piece: "acte_nomination", champs: ["denomination"] },
      { piece: "justificatif_siege", champs: ["denomination"] },
      { piece: "reponse", code: "denomination" },
    ],
    comparer: egal("texte"),
  },
  {
    ...meta("PRESIDENT", "Identité du président", "Le président doit être la même personne dans toutes les pièces. Les prénoms supplémentaires et l'ordre des mots ne comptent pas. Quand le président est une société, la pièce d'identité et la déclaration de son représentant ne lui sont pas comparées.", COHERENCE, 2),
    type: "nom",
    saufSociete: ["piece_identite", "declaration_non_condamnation"],
    sources: [
      { piece: "statuts", champs: ["president"] },
      { piece: "acte_nomination", champs: ["president"] },
      { piece: "piece_identite", champs: ["prenoms", "nom"] },
      { piece: "declaration_non_condamnation", champs: ["nom"] },
      { piece: "attestation_annonce_legale", champs: ["president"] },
    ],
    comparer: egal("nom"),
  },
  {
    ...meta("CLIENT", "Client du dossier", "Le client saisi à la création est en principe l'associé unique ou le président. Une différence est possible : une personne la confirme.", COHERENCE),
    type: "nom",
    sources: [
      { piece: "dossier", champs: ["client"] },
      { piece: "piece_identite", champs: ["prenoms", "nom"] },
    ],
    comparer: egal("nom", "a_verifier"),
  },
  {
    ...meta("ASSOCIE", "Associé unique", "L'associé des statuts doit être le souscripteur et le bénéficiaire effectif déclaré.", COHERENCE),
    type: "nom",
    sources: [
      { piece: "statuts", champs: ["associe"] },
      { piece: "liste_souscripteurs", champs: ["associe"] },
      { piece: "liste_beneficiaires_effectifs", champs: ["beneficiaire"] },
    ],
    comparer: egal("nom"),
  },
  {
    ...meta("NAISSANCE", "Date de naissance", "La date de naissance doit être celle de la pièce d'identité. Quand le président est une société, son représentant qui signe la déclaration peut être quelqu'un d'autre.", COHERENCE, 2),
    type: "date",
    saufSociete: ["declaration_non_condamnation"],
    sources: [
      { piece: "piece_identite", champs: ["date_naissance"] },
      { piece: "statuts", champs: ["date_naissance"] },
      { piece: "declaration_non_condamnation", champs: ["date_naissance"] },
    ],
    comparer: egal("date"),
  },
  {
    ...meta("CAPITAL", "Montant du capital", "Le capital de l'annonce légale doit être celui des statuts.", COHERENCE, 2),
    type: "montant",
    sources: [
      { piece: "statuts", champs: ["capital"] },
      { piece: "attestation_annonce_legale", champs: ["capital"] },
      { piece: "reponse", code: "capital" },
    ],
    comparer: egal("montant"),
  },
  {
    ...meta("LIBERATION", "Somme déposée", "La somme déposée doit représenter au moins la moitié du capital, sans le dépasser. La règle suppose un capital entièrement en numéraire.", SOURCES.liberation, 2),
    type: "montant",
    sources: [
      { piece: "statuts", champs: ["capital"] },
      { piece: "attestation_depot_fonds", champs: ["montant"] },
    ],
    comparer: (reference, autre) => liberation(reference, autre, "La somme déposée"),
  },
  {
    ...meta("VERSEMENT-PREVU", "Somme à verser", "La somme que le client annonce verser doit représenter au moins la moitié du capital annoncé, sans le dépasser. La règle suppose un capital entièrement en argent.", SOURCES.liberation),
    type: "montant",
    sources: [
      { piece: "reponse", code: "capital" },
      { piece: "reponse", code: "capital_verse" },
    ],
    comparer: (reference, autre) => liberation(reference, autre, "La somme à verser"),
  },
  {
    ...meta("VERSEMENT", "Somme versée par le souscripteur", "Le versement du souscripteur doit être égal à la somme déposée.", COHERENCE),
    type: "montant",
    sources: [
      { piece: "attestation_depot_fonds", champs: ["montant"] },
      { piece: "liste_souscripteurs", champs: ["montant"] },
    ],
    comparer: egal("montant"),
  },
  {
    ...meta("ACTIONS", "Nombre d'actions", "Le nombre d'actions souscrites doit être celui des statuts.", COHERENCE, 2),
    type: "entier",
    sources: [
      { piece: "statuts", champs: ["nombre_actions"] },
      { piece: "liste_souscripteurs", champs: ["nombre_actions"] },
      { piece: "reponse", code: "nombre_actions" },
    ],
    comparer: egal("entier"),
  },
  {
    ...meta("SIEGE", "Adresse du siège", "L'adresse du siège doit être la même partout. Le justificatif de domicile n'est comparé que s'il n'y a ni bail ni domiciliation.", COHERENCE, 2),
    type: "adresse",
    sources: [
      { piece: "statuts", champs: ["siege"] },
      { piece: "justificatif_siege", champs: ["adresse"] },
      { piece: "justificatif_domicile", champs: ["adresse"] },
      { piece: "attestation_annonce_legale", champs: ["siege"] },
      { piece: "reponse", code: "siege_adresse" },
    ],
    comparer: egal("adresse"),
  },
  {
    ...meta("TITULAIRE", "Titulaire du justificatif de domicile", "Si le justificatif n'est pas au nom du président, une attestation d'hébergement peut être nécessaire.", SOURCES.domicile),
    type: "nom",
    sources: [
      { piece: "piece_identite", champs: ["prenoms", "nom"] },
      { piece: "justificatif_domicile", champs: ["titulaire"] },
    ],
    comparer: (reference, autre) => {
      const resultat = egal("nom", "a_verifier")(reference, autre);
      return resultat?.explication === "Différent."
        ? { statut: "a_verifier", explication: "Au nom d'une autre personne : une attestation d'hébergement peut être nécessaire." }
        : resultat;
    },
  },
  {
    ...meta("CHRONOLOGIE-DEPOT", "Dépôt des fonds avant les statuts", "Le dépôt du capital précède en principe la signature des statuts.", SOURCES.bpifrance),
    type: "date",
    sources: [
      { piece: "statuts", champs: ["date_document"] },
      { piece: "attestation_depot_fonds", champs: ["date_document"] },
    ],
    comparer: (reference, autre) =>
      forme("date", autre.valeur)! <= forme("date", reference.valeur)!
        ? { statut: "conforme", explication: "Dépôt antérieur ou égal à la date des statuts." }
        : { statut: "a_verifier", explication: "Dépôt postérieur à la date des statuts." },
  },
  {
    ...meta("CHRONOLOGIE-ANNONCE", "Annonce légale après les statuts", "L'annonce paraît après la signature des statuts.", SOURCES.bpifrance),
    type: "date",
    sources: [
      { piece: "statuts", champs: ["date_document"] },
      { piece: "attestation_annonce_legale", champs: ["date_document"] },
    ],
    comparer: (reference, autre) =>
      forme("date", autre.valeur)! >= forme("date", reference.valeur)!
        ? { statut: "conforme", explication: "Parution postérieure ou égale à la date des statuts." }
        : { statut: "a_verifier", explication: "Parution antérieure à la date des statuts." },
  },
];
