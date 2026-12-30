import assert from "node:assert/strict";
import { test } from "node:test";
import { analyserTexte, typeRefuse } from "../src/lib/engine/analyse";
import { codeValidation, CONFORMITE_STATUTS, formalite } from "../src/lib/engine/formalites";
import { preparerActe, type CodeActe } from "../src/lib/engine/statuts/actes";
import { MODELE } from "../src/lib/engine/statuts/modele";
import { MODELES } from "../src/lib/engine/statuts/modeles-actes";
import type { TexteDocument } from "../src/lib/engine/texte";
import { AUTRE, CLIENT, EQUIPE, KBIS, lignes, manque, monter, PRESIDENTE } from "./dossier-type";
import { enTexte } from "./outils";

const FORMALISTE = { formaliste_nom: "Cabinet Démarches SAS", formaliste_adresse: "8 rue Exemple 69002 Lyon" };
const REPRESENTANT = {
  representant_civilite: "Madame", representant_naissance: "04/05/1980", representant_lieu: "Rennes", representant_nationalite: "française",
  representant_adresse: "2 rue des Lilas 44000 Nantes", representant_pere: "Paul Vasseur", representant_mere: "Marie Legrand",
};
const signe = (texte: string): TexteDocument => ({ ...enTexte(texte), signatureElectronique: true });

/** Un dossier dont les statuts sont signés, et l'acte demandé. */
function apresSignature(code: CodeActe, plus: Record<string, string>, nomination: "oui" | "non", pieces: Record<string, TexteDocument> = {}) {
  const base: Record<string, string> = { ...CLIENT, ...EQUIPE, ...FORMALISTE, ...REPRESENTANT, signature_ville: "Lyon", signature_date: "01/02/2027", ...plus };
  const kbis: Record<string, TexteDocument> = plus.president === PRESIDENTE.president ? { kbis: KBIS } : {};
  const reponses = { ...base, statuts_valides: monter(base, nomination, kbis).projet.aValider };
  const { projet: statuts } = monter(reponses, nomination, kbis);
  assert.equal(statuts.version, "definitif");
  const toutes = { ...kbis, signes: signe(lignes(statuts).join("\n")), ...pieces };
  // Une personne a comparé le fichier signé au texte accepté.
  const charge = monter({ ...reponses, [CONFORMITE_STATUTS]: "signes" }, nomination, toutes);
  return { ...charge, reponses, acte: preparerActe(code, charge.dossier, charge.evaluation) };
}

const CAS: [string, Record<string, string>][] = [["l'associé est président", {}], ["une autre personne est présidente", AUTRE], ["une société est présidente", PRESIDENTE]];
const PIECES = {
  souscripteurs: "liste_souscripteurs", nomination: "acte_nomination", non_condamnation: "declaration_non_condamnation", procuration: "procuration",
} as const;

for (const [nom, plus] of CAS) {
  for (const code of Object.keys(PIECES) as (keyof typeof PIECES)[]) {
    test(`${code}, ${nom} : complet, puis signé et relu sans doute ni contradiction`, () => {
      const { acte, evaluation: avant } = apresSignature(code, plus, "oui");
      assert.deepEqual([manque(acte), acte.blocages, acte.pret], [[], [], true]);
      assert.notEqual(avant.attentes.find((attente) => attente.code === code)?.statut, "trouvee");
      const texte = lignes(acte).join("\n");
      assert.doesNotMatch(texte, /\{\{|\}\}|à compléter|undefined|null|NaN|\[\w+\]/);
      assert.match(texte, /^Modèle provisoire/);

      const { evaluation } = apresSignature(code, plus, "oui", { acte: signe(texte) });
      const { pieces } = evaluation.documents.find(({ id }) => id === "acte")!;
      assert.deepEqual(pieces.map(({ type }) => type), [PIECES[code]]);
      assert.deepEqual(pieces[0]!.aVerifier, []);
      assert.deepEqual(evaluation.comparaisons.filter(({ statut }) => statut !== "conforme").map(({ regle, elements }) => [regle.id, elements]), []);
      assert.equal(evaluation.attentes.find((attente) => attente.code === code)?.statut, "trouvee");
      const lu = Object.fromEntries(pieces[0]!.champs.map(({ cle, valeur }) => [cle, valeur?.replace(/\s/g, " ")]));
      const societe = plus === PRESIDENTE;
      const attendu = {
        souscripteurs: { associe: plus === AUTRE ? "Lucie Marchand" : "Marius Fabreguettes", nombre_actions: "250", montant: "1 250 €", denomination: "Atelier Boréal" },
        nomination: { president: societe ? "HOLDING DU PORT" : "Marius Fabreguettes", denomination: "Atelier Boréal" },
        non_condamnation: societe
          ? { nom: "Claire Vasseur", pere: "Paul Vasseur", mere: "Marie Legrand", date_naissance: "04/05/1980" }
          : { nom: "Marius Fabreguettes", pere: "Jean Fabreguettes", mere: "Anne Roux", date_naissance: "02/03/1979" },
        procuration: { mandant: plus === AUTRE ? "Lucie Marchand" : "Marius Fabreguettes", mandataire: "Cabinet Démarches SAS", denomination: "Atelier Boréal" },
      }[code];
      for (const [cle, valeur] of Object.entries(attendu)) assert.equal(lu[cle]?.toLowerCase(), valeur.toLowerCase(), cle);
    });
  }
  test(`annonce légale, ${nom} : complète après la signature, et jamais prise pour l'attestation`, () => {
    for (const nomination of ["oui", "non"] as const) {
      const { acte } = apresSignature("annonce_legale", plus, nomination);
      assert.deepEqual([manque(acte), acte.blocages], [[], []]);
      const texte = lignes(acte).join("\n").replaceAll("\u00a0", " ");
      assert.doesNotMatch(texte, /\{\{|\}\}|à compléter|undefined|null|NaN|\[\w+\]/);
      assert.match(texte, /en date du 1er février 2027,/);
      assert.match(texte, /^Objet : La fabrication et la vente de meubles$/m);
      assert.match(texte, /sociétés de Lyon\.$/);
      const { evaluation } = apresSignature("annonce_legale", plus, nomination, { avis: enTexte(texte) });
      const statut = (e: typeof evaluation) => e.attentes.find(({ code }) => code === "annonce_legale")?.statut;
      assert.notEqual(statut(evaluation), "trouvee");
      // Provisoire ou définitif, il est reconnu pour ce qu'il est, sans question à trancher.
      for (const version of [texte, texte.split("\n").slice(1).join("\n")]) {
        const analyse = analyserTexte(enTexte(version), "essai");
        assert.deepEqual(analyse.pieces.map(({ type, certitude }) => [type, certitude]), [["texte_annonce_legale", "elevee"]]);
        assert.equal(typeRefuse(analyse, "attestation_annonce_legale"), true);
        assert.equal(typeRefuse(analyse, "autorisation_activite"), false);
        // Le même avis, dans l'attestation du journal, prouve la parution : sur une page ou sur deux.
        const preuve = "LE COURRIER FICTIF, support habilité\nATTESTATION DE PARUTION\nL'annonce légale suivante paraîtra le 3 février 2027.";
        const page = (contenu: string, numero: number) => enTexte(contenu).pages.map((p) => ({ ...p, numero }));
        for (const pages of [page(`${preuve}\n${version}`, 1), [...page(preuve, 1), ...page(version, 2)]]) {
          // Deux sièges dans l'avis, celui de la société et celui de sa présidente : une personne confirme.
          const avis = { ...enTexte(version), pages };
          assert.deepEqual(analyserTexte(avis, "essai").pieces.map(({ type }) => type), ["attestation_annonce_legale"]);
          assert.equal(statut(apresSignature("annonce_legale", plus, nomination, { avis }).evaluation), plus === PRESIDENTE ? "a_verifier" : "trouvee");
        }
      }
    }
  });
}

test("rien n'est deviné : ce qui manque est demandé, avant les statuts rien ne se prépare", () => {
  const { dossier, evaluation } = monter({ ...CLIENT, ...PRESIDENTE }, "oui", { kbis: KBIS });
  const declaration = preparerActe("non_condamnation", dossier, evaluation);
  assert.equal(declaration.pret, false);
  assert.match(declaration.blocages.map(({ texte }) => texte).join(), /d'abord les statuts/);
  assert.deepEqual(manque(declaration), [
    "representant_civilite", "representant_naissance", "representant_lieu", "representant_nationalite", "representant_adresse", "representant_pere", "representant_mere",
  ]);
  // Les parents donnés par le client sont proposés, jamais repris d'office : le président est une société.
  assert.equal(declaration.manquantes.find(({ question }) => question.includes("père"))?.proposition?.valeur, "Jean Fabreguettes");
  assert.deepEqual(manque(preparerActe("procuration", dossier, evaluation)).slice(-2), ["formaliste_nom", "formaliste_adresse"]);
  assert.match(preparerActe("annonce_legale", dossier, evaluation).blocages.map(({ texte }) => texte).join(), /après la signature/);
});

test("un document inutile dans le dossier ne se prépare pas", () => {
  const { acte } = apresSignature("nomination", {}, "non");
  assert.match(acte.blocages.map(({ texte }) => texte).join(), /pas nécessaire/);
});

test("validation : la mention tombe, et revient si le dossier change", () => {
  const { acte } = apresSignature("procuration", {}, "oui");
  const valide = { [codeValidation("procuration")]: acte.aValider };
  const { acte: definitif } = apresSignature("procuration", valide, "oui");
  assert.equal(definitif.version, "definitif");
  assert.deepEqual(lignes(definitif), lignes(acte).filter((ligne) => !ligne.startsWith("Modèle provisoire")));
  assert.equal(definitif.nomFichier, "Procuration - Atelier Boréal.docx");
  const { acte: change } = apresSignature("procuration", { ...valide, formaliste_nom: "Autre Cabinet" }, "oui");
  assert.equal(change.version, "perimee");
  assert.match(lignes(change)[0]!, /^Modèle provisoire/);
});

test("chaque acte répond à un document attendu et a son information de validation", () => {
  const { attentes, informations, etapes } = formalite("creation_sasu")!;
  for (const code of Object.keys(MODELES)) {
    assert.ok(attentes.some((attente) => attente.code === code), code);
    assert.ok(etapes.some(({ attentes: codes }) => codes.includes(code)), code);
    assert.ok(informations.some((information) => information.code === codeValidation(code)), code);
  }
});

test("l'avis dit la même chose que le modèle de statuts", () => {
  assert.match(MODELE, /Les actions sont librement transmissibles/);
  assert.match(MODELE, /droit de participer aux décisions collectives et dispose d'un nombre de voix égal à celui des actions/);
  assert.match(MODELE, /fixée à 99 années à compter de la date de son immatriculation/);
});
