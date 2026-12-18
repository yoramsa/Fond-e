import { test } from "node:test";
import assert from "node:assert/strict";
import { findIssues } from "../../src/lib/extract/issues.ts";

const f = (name: string, value: string, conflict?: { value: string; sources: string[] }[]) =>
  ({ name, label: name, group: "", value, origin: value ? "piece" : "vide", sources: [], conflict }) as never;

test("capital incohérent avec actions × valeur nominale", () => {
  const issues = findIssues([f("capital_montant", "3000"), f("capital_nombre_actions", "250"), f("capital_valeur_nominale", "10")], []);
  assert.equal(issues.length, 1);
  assert.match(issues[0].detail, /2\s?500/);
});

test("adresse du siège contradictoire : un seul choix regroupé", () => {
  const issues = findIssues(
    [
      f("siege_adresse", "", [{ value: "27 rue de la République", sources: ["fiche"] }, { value: "15 quai de la Fosse", sources: ["contrat"] }]),
      f("siege_code_postal", "", [{ value: "69002", sources: ["fiche"] }, { value: "44000", sources: ["contrat"] }]),
      f("siege_ville", "", [{ value: "Lyon", sources: ["fiche"] }, { value: "Nantes", sources: ["contrat"] }]),
    ],
    []
  );
  assert.equal(issues.length, 1);
  assert.deepEqual(issues[0].choices!.map((c) => c.value), ["27 rue de la République, 69002 Lyon", "15 quai de la Fosse, 44000 Nantes"]);
});

test("dossier cohérent : aucune incohérence", () => {
  assert.equal(findIssues([f("capital_montant", "5000"), f("capital_nombre_actions", "500"), f("capital_valeur_nominale", "10"), f("capital_libere", "5000")], []).length, 0);
});
