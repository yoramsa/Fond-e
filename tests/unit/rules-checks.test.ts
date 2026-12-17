// Tests unitaires du moteur de règles juridiques (lib/rules/checks.ts).
// Ne nécessitent aucune base de données : chaque vérification est une
// fonction pure sur un instantané (DossierSnapshot). Exécution :
//   npm run test:unit
import test from "node:test";
import assert from "node:assert/strict";
import { runCheck, type DossierSnapshot } from "../../src/lib/rules/checks.ts";

function base(): DossierSnapshot {
  return {
    forme: "SASU",
    associes: [{ prenom: "Thomas", nom: "Martin", apportEur: 5000, estDirigeant: true }],
    capitalTotalEur: 5000,
    capitalLibereEur: 2500,
    nombreActions: 500,
    valeurNominaleEur: 10,
    presidentNomDeclare: "Thomas Martin",
    pieces: [{ kind: "justificatif_siege", status: "recue" }],
    statutsSignesLe: null,
    annonceLegalePublieeLe: null,
    attestationParutionObtenueLe: null,
    depotEffectueLe: null,
    beneficiaireEffectifInfosDisponibles: true,
  };
}

test("associe_unique_count : conforme avec un seul associé SASU", () => {
  assert.equal(runCheck("associe_unique_count", base()).status, "conforme");
});

test("associe_unique_count : non_conforme avec deux associés", () => {
  const s = base();
  s.associes.push({ prenom: "Autre", nom: "Personne", apportEur: 100, estDirigeant: false });
  assert.equal(runCheck("associe_unique_count", s).status, "non_conforme");
});

test("capital_minimum : non_conforme à 0 €", () => {
  const s = base();
  s.capitalTotalEur = 0;
  assert.equal(runCheck("capital_minimum", s).status, "non_conforme");
});

test("capital_minimum : conforme à 1 €", () => {
  const s = base();
  s.capitalTotalEur = 1;
  assert.equal(runCheck("capital_minimum", s).status, "conforme");
});

test("liberation_capital_50 : conforme exactement à 50 %", () => {
  const s = base();
  s.capitalTotalEur = 1000;
  s.capitalLibereEur = 500;
  assert.equal(runCheck("liberation_capital_50", s).status, "conforme");
});

test("liberation_capital_50 : non_conforme en dessous de 50 %", () => {
  const s = base();
  s.capitalTotalEur = 1000;
  s.capitalLibereEur = 499.99;
  assert.equal(runCheck("liberation_capital_50", s).status, "non_conforme");
});

test("coherence_capital_actions : conforme quand actions × valeur == capital", () => {
  assert.equal(runCheck("coherence_capital_actions", base()).status, "conforme");
});

test("coherence_capital_actions : non_conforme (reproduit la contradiction du dossier ML-0001)", () => {
  const s = base();
  s.capitalTotalEur = 4000; // 500 actions × 10 € = 5000 €, contredit le capital déclaré
  assert.equal(runCheck("coherence_capital_actions", s).status, "non_conforme");
});

test("president_designe : non_conforme si aucun président", () => {
  const s = base();
  s.presidentNomDeclare = null;
  assert.equal(runCheck("president_designe", s).status, "non_conforme");
});

test("coherence_identites : non_conforme si un associé a une identité incomplète", () => {
  const s = base();
  s.associes[0].nom = "";
  assert.equal(runCheck("coherence_identites", s).status, "non_conforme");
});

test("justificatif_domiciliation : non_conforme si la pièce est manquante", () => {
  const s = base();
  s.pieces = [];
  assert.equal(runCheck("justificatif_domiciliation", s).status, "non_conforme");
});

test("justificatif_domiciliation : conforme aussi pour un contrat de domiciliation classé à l'import", () => {
  const s = base();
  s.pieces = [{ kind: "contrat_domiciliation", status: "recue" }];
  assert.equal(runCheck("justificatif_domiciliation", s).status, "conforme");
});

test("justificatif_depot_capital : non_conforme sans attestation (reproduit ML-0001)", () => {
  const s = base();
  s.pieces = [{ kind: "justificatif_siege", status: "recue" }];
  assert.equal(runCheck("justificatif_depot_capital", s).status, "non_conforme");
});

test("statuts_signes_avant_publication : non_conforme si l'annonce précède la signature", () => {
  const s = base();
  s.statutsSignesLe = new Date("2026-02-10");
  s.annonceLegalePublieeLe = new Date("2026-02-01");
  assert.equal(runCheck("statuts_signes_avant_publication", s).status, "non_conforme");
});

test("statuts_signes_avant_publication : conforme si la signature précède l'annonce", () => {
  const s = base();
  s.statutsSignesLe = new Date("2026-02-01");
  s.annonceLegalePublieeLe = new Date("2026-02-10");
  assert.equal(runCheck("statuts_signes_avant_publication", s).status, "conforme");
});

test("attestation_parution_avant_depot : non_conforme si dépôt sans attestation", () => {
  const s = base();
  s.depotEffectueLe = new Date("2026-02-10");
  assert.equal(runCheck("attestation_parution_avant_depot", s).status, "non_conforme");
});

test("attestation_parution_avant_depot : non_applicable avant tout dépôt", () => {
  assert.equal(runCheck("attestation_parution_avant_depot", base()).status, "non_applicable");
});

test("beneficiaire_effectif_disponible : non_conforme si les informations manquent", () => {
  const s = base();
  s.beneficiaireEffectifInfosDisponibles = false;
  assert.equal(runCheck("beneficiaire_effectif_disponible", s).status, "non_conforme");
});

test("runCheck : une clé de vérification inconnue renvoie non_applicable sans lever d'exception", () => {
  assert.equal(runCheck("regle_inexistante", base()).status, "non_applicable");
});

test("statuts_signes_avant_publication : non applicable avant toute publication (ne bloque pas le projet de statuts)", () => {
  assert.equal(runCheck("statuts_signes_avant_publication", base()).status, "non_applicable");
});
