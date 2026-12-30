import assert from "node:assert/strict";
import { test } from "node:test";
import { analyserTexte } from "../src/lib/engine/analyse";
import {
  cibleChamp,
  cibleCondition,
  cibleSignature,
  evaluerDossier,
  type DocumentBrut,
  type EvaluationDossier,
  type StatutAttente,
  type Verification,
} from "../src/lib/engine/evaluation";
import type { PieceCode } from "../src/lib/engine/pieces";
import type { MethodeLecture, TexteDocument } from "../src/lib/engine/texte";
import { CORPUS } from "./corpus";
import { enTexte, htmlEnTexte } from "./outils";

const MAINTENANT = new Date("2027-01-20T10:00:00Z");
const DOSSIER = { formality_type: "creation_sasu", client_full_name: "Marius Fabreguettes", company_name: null };

function document(id: string, texte: TexteDocument, manuel: PieceCode | null = null): DocumentBrut {
  return {
    id,
    original_filename: `${id}.pdf`,
    manual_type: manuel,
    analyse: {
      status: "terminee",
      started_at: MAINTENANT.toISOString(),
      result: analyserTexte(texte, "test"),
      error_human: null,
      retryable: false,
    },
  };
}
const fictif = (nom: string) => document(nom, htmlEnTexte(CORPUS.find((d) => d.nom === nom)!.html));
const evaluer = (documents: DocumentBrut[], reponses: Partial<Verification>[] = [], dossier = {}) =>
  evaluerDossier(
    { ...DOSSIER, ...dossier },
    documents,
    reponses.map((r) => ({ document_id: null, cible: "", empreinte: null, valeur: null, ...r })),
    "test",
    MAINTENANT
  );
const statut = ({ attentes }: EvaluationDossier, code: string): StatutAttente | undefined =>
  attentes.find((attente) => attente.code === code)?.statut;
const controle = (evaluation: EvaluationDossier, regle: string) =>
  evaluation.documents.flatMap(({ pieces }) => pieces).flatMap(({ controles }) => controles)
    .find((c) => c.regle.id === regle);

const IDENTITE = (expiration: string) =>
  enTexte(`RÉPUBLIQUE FRANÇAISE\nCARTE NATIONALE D'IDENTITÉ\nNom : FABREGUETTES\nPrénoms : Marius\nNationalité : FRA\nDate de naissance : 02 03 1979\nDate d'expiration : ${expiration}`);

test("dossier vide : seuls les documents initiaux sont demandés", () => {
  const evaluation = evaluer([]);
  const demandes = evaluation.attentes.filter((a) => a.statut === "a_fournir");
  assert.deepEqual(demandes.map(({ code }) => code), ["lettre_mission", "identite", "siege"]);
  for (const { categorie, statut: s, code } of evaluation.attentes) {
    if (categorie !== "initial") assert.ok(["a_venir", "a_determiner"].includes(s), `${code} : ${s}`);
  }
});

test("documents initiaux fournis : rien à demander, aucune anomalie pour la suite", () => {
  const lettre = document("lettre", { ...enTexte("Lettre de mission du cabinet Exemple"), signatureElectronique: true }, "lettre_mission");
  const evaluation = evaluer([lettre, document("cni", IDENTITE("01 03 2030")), fictif("C-eau")]);
  assert.equal(statut(evaluation, "lettre_mission"), "trouvee");
  assert.equal(statut(evaluation, "identite"), "trouvee");
  assert.equal(statut(evaluation, "siege"), "trouvee");
  assert.equal(statut(evaluation, "statuts_signes"), "a_venir");
  assert.equal(statut(evaluation, "annonce_legale"), "a_venir");
  assert.equal(statut(evaluation, "kbis"), "a_venir");
  assert.equal(evaluation.state.code, "a_jour");
});

test("un projet de statuts non signé n'est pas une anomalie et ouvre l'étape suivante", () => {
  const statuts = fictif("C-statuts");
  const signature = { document_id: statuts.id, cible: cibleSignature("statuts"), valeur: "non" };
  const evaluation = evaluer([statuts], [signature]);
  assert.equal(statut(evaluation, "projet_statuts"), "trouvee");
  assert.equal(statut(evaluation, "depot_fonds"), "possible");
  assert.equal(statut(evaluation, "statuts_signes"), "a_venir");
  assert.equal(controle(evaluation, "CTL-SIGNATURE")?.statut, "conforme");
  const avecDepot = evaluer([statuts, fictif("C-depot-ligne")], [signature]);
  assert.equal(statut(avecDepot, "statuts_signes"), "a_signer");
});

test("la signature manuscrite n'est jamais supposée", () => {
  const evaluation = evaluer([fictif("C-statuts")]);
  assert.equal(controle(evaluation, "CTL-SIGNATURE")?.statut, "a_verifier");
  assert.equal(statut(evaluation, "statuts_signes"), "a_verifier");
});

test("conditions : déduites des pièces, sinon posées, et la réponse du cabinet l'emporte", () => {
  assert.equal(statut(evaluer([fictif("C-statuts")]), "nomination"), "sans_objet");
  assert.equal(statut(evaluer([]), "activite"), "a_determiner");
  const oui = evaluer([], [{ cible: cibleCondition("activite"), valeur: "oui" }]);
  assert.equal(statut(oui, "activite"), "a_fournir");
  const non = evaluer([], [{ cible: cibleCondition("activite"), valeur: "non" }]);
  assert.equal(statut(non, "activite"), "sans_objet");
});

test("pièce d'identité : valable, expirée, ou peut-être prolongée", () => {
  const de = (date: string) => controle(evaluer([document("cni", IDENTITE(date))]), "CTL-IDENTITE-VALIDITE");
  assert.equal(de("01 03 2030")?.statut, "conforme");
  assert.equal(de("01 03 2026")?.statut, "ecart");
  assert.equal(de("01 03 2023")?.statut, "a_verifier");
  const expiree = evaluer([document("cni", IDENTITE("01 03 2026")), fictif("C-eau")]);
  assert.equal(statut(expiree, "identite"), "a_remplacer");
  assert.equal(expiree.state.label, "2 documents à fournir");
});

test("justificatif de domicile de plus de trois mois : écart", () => {
  const facture = enTexte("Facture d'électricité\nDate de facture : 19/10/2026\nTitulaire du contrat : Marius FABREGUETTES\nLieu de consommation : 3 impasse du Moulin, 13100 Aix-en-Provence\nMontant TTC : 48 euros");
  assert.equal(controle(evaluer([document("f", facture)]), "CTL-DOMICILE-ANCIENNETE")?.statut, "ecart");
});

test("comparaisons : concordance, écart, et confirmation qui tombe si la valeur change", () => {
  const conforme = evaluer([fictif("C-statuts"), fictif("C-depot-ligne"), fictif("C-eau")]);
  assert.deepEqual(conforme.comparaisons.filter((c) => c.statut !== "conforme"), []);
  assert.ok(conforme.comparaisons.length >= 4);

  const autre = { company_name: "Les Abeilles de Marius" };
  const [ecart] = evaluer([fictif("C-statuts")], [], autre).comparaisons;
  assert.equal(ecart?.regle.id, "CMP-DENOMINATION");
  assert.notEqual(ecart?.statut, "conforme");
  const reponse = { cible: ecart!.cible, empreinte: ecart!.empreinte };
  assert.equal(evaluer([fictif("C-statuts")], [reponse], autre).comparaisons[0]?.leve, true);
  const change = evaluer([fictif("C-statuts")], [reponse], { company_name: "Les Ruches de Paul" });
  assert.equal(change.comparaisons[0]?.leve, false);
});

test("capital : dépôt sous la moitié refusé", () => {
  const depot = enTexte("ATTESTATION DE DÉPÔT DES FONDS\nLa banque atteste avoir reçu en dépôt la somme de 2 000 euros, capital de la société en formation Les Ruches de Marius.\nFait à Aix, le 5 janvier 2027");
  const evaluation = evaluer([fictif("C-statuts"), document("d", depot)]);
  assert.equal(evaluation.comparaisons.find((c) => c.regle.id === "CMP-LIBERATION")?.statut, "ecart");
});

test("montant en lettres et en chiffres contradictoires : doute, puis correction du cabinet", () => {
  const depot = document("d", enTexte("ATTESTATION DE DÉPÔT DES FONDS\nLa banque atteste avoir reçu en dépôt la somme de deux mille cinq cents (500) euros, capital de la société en formation EXEMPLE."));
  assert.equal(controle(evaluer([depot]), "CTL-VALEURS")?.statut, "a_verifier");
  const corrige = evaluer([depot], [{ document_id: "d", cible: cibleChamp("attestation_depot_fonds", "montant"), valeur: "2500 euros" }]);
  assert.equal(controle(corrige, "CTL-VALEURS")?.statut, "conforme");
  assert.equal(corrige.documents[0]!.pieces[0]!.champs.find(({ cle }) => cle === "montant")?.valeur?.replace(/\s/g, " "), "2 500 €");
});

test("OCR peu sûr : la valeur est signalée", () => {
  const texte = IDENTITE("01 03 2030");
  const ocr: TexteDocument = {
    ...texte,
    pages: texte.pages.map((page) => ({
      ...page,
      methode: "ocr" as MethodeLecture,
      lignes: page.lignes.map((ligne) => ({ ...ligne, confiance: 61 })),
    })),
  };
  const evaluation = evaluer([document("cni", ocr)]);
  assert.equal(controle(evaluation, "CTL-VALEURS")?.statut, "a_verifier");
  assert.equal(controle(evaluation, "CTL-LISIBILITE")?.statut, "a_verifier");
  assert.equal(statut(evaluation, "identite"), "a_verifier");
});

test("le type choisi par le cabinet l'emporte, sans dispenser de vérifier ce qui manque", () => {
  const evaluation = evaluer([document("x", enTexte("Texte sans rapport"), "piece_identite")]);
  assert.equal(evaluation.documents[0]!.pieces[0]!.type, "piece_identite");
  assert.equal(controle(evaluation, "CTL-COMPLETUDE")?.statut, "a_verifier");
});

test("ancien format de lecture ou lecture interrompue : à relire, sans erreur", () => {
  const ancien: DocumentBrut = { ...document("a", enTexte("")), analyse: { status: "terminee", started_at: "2026-12-01T00:00:00Z", result: { pieces: [] }, error_human: null, retryable: true } };
  const coupe: DocumentBrut = { ...ancien, id: "b", analyse: { ...ancien.analyse!, status: "en_cours", result: null } };
  const { documents } = evaluer([ancien, coupe]);
  assert.deepEqual(documents.map(({ lecture, relancable }) => [lecture, relancable]), [["a_lire", true], ["echouee", true]]);
});
