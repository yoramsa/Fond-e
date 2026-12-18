import { test } from "node:test";
import assert from "node:assert/strict";
import { extractFields, mergeProposals } from "../../src/lib/extract/fields.ts";

const get = (text: string, kind: string) => Object.fromEntries(extractFields(text, kind).map((f) => [f.key, f.value]));

test("fiche client : société, siège, président", () => {
  const r = get("FICHE CLIENT\nSociété : Horizon Consulting\nAssocié unique et président : Thomas Martin\nSiège social déclaré : 45 avenue des Champs-Élysées, 75008 Paris\nActivité : conseil informatique", "fiche_client");
  assert.equal(r["societe.nom"], "Horizon Consulting");
  assert.equal(r["president.nom"], "Thomas Martin");
  assert.equal(r["siege.adresse"], "45 avenue des Champs-Élysées");
  assert.equal(r["siege.code_postal"], "75008");
  assert.equal(r["siege.ville"], "Paris");
  assert.equal(r["societe.activite"], "conseil informatique");
});

test("deux informations sur une même ligne", () => {
  const r = get("Société : DEMO Horizon. Associé unique : Thomas Martin.", "fiche_client");
  assert.equal(r["societe.nom"], "DEMO Horizon");
  assert.equal(r["associe.0.nom_complet"], "Thomas Martin");
});

test("capital, actions et valeur nominale", () => {
  const r = get("Capital social : 5000 euros\nNombre d'actions : 500\nValeur nominale par action : 10 euros", "tableau_capital");
  assert.deepEqual([r["capital.montant"], r["capital.nombre_actions"], r["capital.valeur_nominale"]], ["5000", "500", "10"]);
  assert.equal(get("constitution avec un capital social de 4 500 euros.", "instructions_client")["capital.montant"], "4500");
});

test("pièce d'identité : nom, prénom, naissance", () => {
  const r = get("CARTE NATIONALE D'IDENTITE\nNom : MARTIN\nPrénom : Thomas\nNé le 12/05/1985 à Lyon", "identite_associe_0");
  assert.deepEqual([r["associe.0.nom"], r["associe.0.prenom"], r["associe.0.date_naissance"], r["associe.0.lieu_naissance"]], ["Martin", "Thomas", "1985-05-12", "Lyon"]);
  assert.equal(get("Nom : MARTIN", "fiche_client")["associe.0.nom"], undefined);
});

test("attestation de dépôt : capital libéré", () => {
  assert.equal(get("Le dépositaire atteste avoir reçu 5000 euros au titre du capital.", "attestation_depot_capital")["capital.libere"], "5000");
});

test("deux pièces qui se contredisent : signalé, jamais tranché", () => {
  const m = mergeProposals([
    { id: "a", name: "instructions.docx", kind: "instructions_client", text: "capital social de 4 500 euros" },
    { id: "b", name: "tableau.xlsx", kind: "tableau_capital", text: "Capital social : 5000 euros" },
  ]);
  assert.equal(m.get("capital.montant")!.conflict.length, 2);
});

test("texte lu d'un seul bloc (anciens imports) et mention parasite", () => {
  const id = get("CARTE NATIONALE D'IDENTITE Nom : MARTIN Prénom : Thomas Né le 12/05/1985 à Lyon DOCUMENT FICTIF, sans aucune valeur", "identite");
  assert.deepEqual([id["associe.0.nom"], id["associe.0.prenom"], id["associe.0.lieu_naissance"]], ["Martin", "Thomas", "Lyon"]);
  const fiche = get("FICHE CLIENT Société : DEMO Horizon. Associé unique : Thomas Martin. DOCUMENT FICTIF, sans aucune valeur", "fiche_client");
  assert.equal(fiche["societe.nom"], "DEMO Horizon");
  assert.equal(fiche["associe.0.nom_complet"], "Thomas Martin");
});

test("adresse personnelle, apport, nationalité de l'associé", () => {
  const r = get("Associé unique : Thomas Martin\nDomicile : 8 rue de Rivoli, 75004 Paris\nNationalité : française\nApport en numéraire : 5 000 euros", "fiche_client");
  assert.deepEqual([r["associe.0.adresse"], r["associe.0.code_postal"], r["associe.0.ville"], r["associe.0.apport"], r["associe.0.nationalite"]], ["8 rue de Rivoli", "75004", "Paris", "5000", "Française"]);
  assert.equal(r["siege.adresse"], undefined);
});

test("carte d'identité lue par OCR (format réel)", () => {
  const r = get("CARTE NATIONALE D'IDENTITÉ\nNom : MARTIN\nPrénom(s) : Thomas\nSexe : M\nPHOTO Nationalité : Française\nNé(e) le : 12.05.1985\nLieu de naissance : LYON (69)", "identite");
  assert.deepEqual(
    [r["associe.0.nom"], r["associe.0.prenom"], r["associe.0.nationalite"], r["associe.0.date_naissance"], r["associe.0.lieu_naissance"]],
    ["Martin", "Thomas", "Française", "1985-05-12", "Lyon"]
  );
});
