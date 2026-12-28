import assert from "node:assert/strict";
import { test } from "node:test";
import { classerDocuments, identiteSociete } from "../src/lib/engine/classement";
import { essentiels, raconterHistorique, raconterSuivi, relever } from "../src/lib/historique";
import { nomLisible, rubriqueDe } from "../src/lib/rangement";
import { contient, motsDe } from "../src/lib/recherche";
import type { LigneHistorique } from "../src/lib/repertoire";
import { CLIENT, monter } from "./dossier-type";
import { enTexte } from "./outils";

const KBIS = enTexte("Greffe du Tribunal de commerce de Lyon\nExtrait Kbis\nEXTRAIT D'IMMATRICULATION PRINCIPALE AU REGISTRE DU COMMERCE ET DES SOCIÉTÉS\nImmatriculation au RCS, numéro : 732 829 320 R.C.S. Lyon\nDénomination ou raison sociale : ATELIER BORÉAL\nForme juridique : Société par actions simplifiée unipersonnelle\nCapital social : 2 500 €\nAdresse du siège : 14 avenue Jean Jaurès 69007 Lyon");
const PERIMEE = enTexte("RÉPUBLIQUE FRANÇAISE\nCARTE NATIONALE D'IDENTITÉ\nNom : FABREGUETTES\nPrénoms : Marius\nNationalité : FRA\nDate de naissance : 02 03 1979\nLieu de naissance : NANTES\nDate d'expiration : 01 03 2021");

test("un document sans doute est vérifié, un document écarté n'a plus de type", () => {
  const { dossier, evaluation } = monter(CLIENT);
  const classes = classerDocuments(dossier.formality_type, evaluation);
  assert.equal(classes.cni?.etat, "valide");
  assert.equal(classes.cni?.type, "piece_identite");
  const ecarte = { ...evaluation, documents: evaluation.documents.map((d) => (d.id === "cni" ? { ...d, ecarte: true } : d)) };
  assert.deepEqual([classerDocuments(dossier.formality_type, ecarte).cni?.etat, classerDocuments(dossier.formality_type, ecarte).cni?.type], ["ecarte", null]);
});

test("une pièce expirée est à remplacer, puis remplacée quand la bonne est là", () => {
  const { dossier, evaluation } = monter(CLIENT, "non", { ancienne: PERIMEE });
  const classes = classerDocuments(dossier.formality_type, evaluation);
  assert.equal(classes.ancienne?.etat, "remplace");
  assert.equal(classes.ancienne?.exemplaires, 2);
  const seule = monter(CLIENT, "non", { cni: PERIMEE });
  assert.equal(classerDocuments(dossier.formality_type, seule.evaluation).cni?.etat, "a_remplacer");
});

test("l'identité de la société dit d'où vient chaque information, sans rien inventer", () => {
  const avant = monter(CLIENT);
  const declaree = identiteSociete(avant.dossier, avant.evaluation);
  assert.equal(declaree.siren, undefined);
  assert.equal(declaree.president, undefined);
  assert.deepEqual(declaree.siege, { valeur: "14 avenue Jean Jaurès 69007 Lyon", source: "Relevé par Légalgo" });
  const apres = monter(CLIENT, "non", { kbis: KBIS });
  const etablie = identiteSociete(apres.dossier, apres.evaluation);
  if (apres.evaluation.attentes.find(({ code }) => code === "kbis")?.documentId) {
    assert.deepEqual(etablie.siren, { valeur: "732829320", source: "Kbis" });
    assert.equal(etablie.capital?.source, "Kbis");
  } else assert.fail("Le Kbis d'essai doit être accepté.");
});

test("une réponse incertaine n'entre pas dans l'identité", () => {
  const { dossier, evaluation } = monter({ ...CLIENT, capital: "Ne sait pas" });
  assert.equal(identiteSociete(dossier, evaluation).capital, undefined);
});

test("la recherche ignore accents et majuscules, et prend les signes tels quels", () => {
  assert.deepEqual(motsDe("  Hélène  D’ARC "), ["helene", "d'arc"]);
  assert.equal(contient("50%_a"), "%50\\%\\_a%");
});

const fait = (id: string, plus: Partial<LigneHistorique>): LigneHistorique => ({
  id, dossier_id: "d1", le: "2027-01-20T10:00:00Z", role: "client", auteur: null, type: "document_depose", nom: "Boréal",
  document_id: null, document: null, destinataire: null, elements: null, informations: null, ...plus,
});

test("l'historique réunit les faits semblables du même jour sans en perdre", () => {
  const lignes = [
    fait("4", { le: "2027-01-21T08:00:00Z", document_id: "x", document: "x.pdf" }),
    fait("3", { le: "2027-01-20T10:05:00Z", document_id: "b", document: "b.pdf" }),
    fait("2", { document_id: "a", document: "a.pdf" }),
    fait("1", { le: "2027-01-20T09:00:00Z", role: "cabinet", type: "dossier_cree", auteur: "Anne Roux" }),
  ];
  const faits = raconterHistorique(lignes);
  assert.deepEqual(faits.map(({ texte }) => texte), ["Un document déposé", "2 documents déposés", "La formalité a été confiée à Légalgo"]);
  assert.deepEqual([faits[1]!.de, faits[1]!.a], ["2027-01-20T10:00:00Z", "2027-01-20T10:05:00Z"]);
  assert.deepEqual(faits[1]!.documents.map(({ nom }) => nom), ["b.pdf", "a.pdf"]);
  assert.equal(faits[2]!.auteur, "Anne Roux");
});

test("une réponse du client montre les questions, jamais les codes du moteur", () => {
  const [client, equipe] = raconterHistorique([
    fait("2", { type: "reponses_recues", informations: ["capital", "denomination"] }),
    fait("1", { type: "reponses_recues", role: "equipe", informations: ["objet_social", "signature_ville"] }),
  ]);
  assert.equal(client!.texte, "Votre client a donné 2 réponses");
  assert.equal(client!.details.length, 2);
  assert.ok(client!.details.every((detail) => !/^[a-z_]+$/.test(detail)));
  assert.deepEqual(equipe!.details, []);
});

test("le suivi réunit le travail courant d'une journée et garde chaque fait d'origine", () => {
  const doc = (id: string) => ({ document_id: id, document: `${id}.pdf` });
  const lignes = [
    fait("7", { le: "2027-01-20T12:00:00Z", role: "equipe", type: "verification_humaine", ...doc("a") }),
    fait("6", { le: "2027-01-20T11:00:00Z", type: "reponses_recues", informations: ["capital"] }),
    fait("5", { le: "2027-01-20T10:50:00Z", type: "reponses_recues", informations: ["denomination"] }),
    fait("4", { le: "2027-01-20T10:06:00Z", role: "systeme", type: "document_lu", ...doc("b") }),
    fait("3", { le: "2027-01-20T10:05:00Z", ...doc("b") }),
    fait("2", { le: "2027-01-20T10:04:00Z", ...doc("a") }),
    fait("1", { le: "2027-01-20T09:00:00Z", role: "cabinet", type: "dossier_cree" }),
  ];
  const suivi = raconterSuivi(lignes);
  assert.deepEqual(suivi.map(({ texte }) => texte), ["2 documents reçus et examinés", "Votre client a donné 2 réponses", "La formalité a été confiée à Légalgo"]);
  assert.deepEqual(suivi[0]!.travaux!.flatMap(({ documents }) => documents.map(({ nom }) => nom)), ["b.pdf", "b.pdf", "a.pdf"]);
  assert.equal(suivi[0]!.travaux!.length, 3);
});

test("les cinq derniers événements qui comptent, sans rien retirer de l'historique complet", () => {
  const jour = (n: number, plus: Partial<LigneHistorique>) => fait(String(n), { le: `2027-01-${10 + n}T10:00:00Z`, ...plus });
  const suivi = raconterSuivi([
    jour(9, { role: "equipe", type: "verification_humaine", document_id: "a", document: "a.pdf" }),
    jour(8, { role: "equipe", type: "demande_annulee", destinataire: "client", elements: ["Un justificatif"] }),
    jour(7, { type: "reponses_recues", informations: ["capital"] }),
    jour(6, { role: "equipe", type: "demande_validee", destinataire: "client", elements: ["Un justificatif", "Le capital"] }),
    jour(5, { role: "systeme", type: "document_lu", document_id: "a", document: "a.pdf" }),
    jour(4, { document_id: "a", document: "a.pdf" }),
    jour(3, { role: "equipe", type: "demande_validee", destinataire: "cabinet", elements: ["Le siège"] }),
    jour(2, { role: "cabinet", type: "reponses_recues", informations: ["denomination"] }),
    jour(1, { role: "cabinet", type: "dossier_cree" }),
  ]);
  assert.equal(suivi.length, 9);
  assert.deepEqual(essentiels(suivi).map(({ texte }) => texte), [
    "Votre client a donné 1 réponse",
    "Demande préparée pour votre client : 2 éléments",
    "Un document déposé",
    "Légalgo vous a demandé 1 élément",
    "Votre cabinet a donné 1 réponse",
  ]);
});

test("l'arrivée du Kbis fait date seulement s'il est accepté", () => {
  const { dossier, evaluation, suivi } = monter(CLIENT, "non", { kbis: KBIS });
  const reperes = relever({ dossier, evaluation, suivi } as unknown as Parameters<typeof relever>[0]);
  const depot = fait("1", { document_id: "kbis", document: "kbis.pdf" });
  assert.match(raconterSuivi([depot], reperes)[0]!.texte, /immatriculée/);
  const sans = monter(CLIENT);
  assert.equal(relever({ ...sans } as unknown as Parameters<typeof relever>[0]).size, 0);
  assert.equal(raconterSuivi([depot])[0]!.texte, "Un document déposé");
});

test("chaque document est rangé d'après ce qu'il est, sous un nom compréhensible", () => {
  const { dossier, evaluation } = monter(CLIENT, "non", { kbis: KBIS });
  const rubrique = (id: string) => rubriqueDe(evaluation.documents.find((d) => d.id === id)!, dossier.formality_type, evaluation);
  assert.deepEqual([rubrique("cni"), rubrique("kbis")], ["transmis", "officiels"]);
  assert.equal(nomLisible({ type: "statuts", libelle: "Statuts" }, "prepares", "v3_final.pdf"), "Projet de statuts");
  assert.equal(nomLisible({ type: null, libelle: null }, "transmis", "scan.pdf"), "scan.pdf");
});
