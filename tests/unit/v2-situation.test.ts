import { test } from "node:test";
import assert from "node:assert/strict";
import { deriveSituation, WAITS } from "../../src/lib/v2/situation.ts";

const pres = (code: string) => ({ actor: "legalgo", todo: `todo ${code}`, done: `done ${code}`, reality: "reel" });
const base = { done: false, reading: null, actions: [], missingDocs: [], openTasks: [], running: null, presentation: pres };

test("une action humaine prime et donne le suivant", () => {
  const s = deriveSituation({ ...base, actions: [{ kind: "conflit", title: "Adresse du siège" }] });
  assert.equal(s.state, "action");
  assert.match(s.next, /projet de statuts/);
});

test("analyse en cours : pas une action humaine, nombre réel de documents", () => {
  const s = deriveSituation({ ...base, reading: { read: 2, total: 5 } });
  assert.equal(s.state, "analyse");
  assert.match(s.detail, /2 documents sur 5/);
});

test("document manquant : attente avec nom exact, acteur et reprise, jamais une action", () => {
  const s = deriveSituation({ ...base, missingDocs: [{ title: "Attestation de dépôt des fonds", kind: "attestation_depot_capital" }] });
  assert.equal(s.state, "attente");
  assert.match(s.headline, /Attestation de dépôt des fonds/);
  assert.match(s.actor, /banque/);
  assert.equal(s.nature, "indisponible");
});

test("signature client : attente explicite, pas de faux envoi", () => {
  const s = deriveSituation({ ...base, openTasks: [{ code: "t4_controle_signatures", status: "bloquee", kind: "validation_humaine" }] });
  assert.equal(s.state, "attente");
  assert.equal(s.actor, "Le client");
  assert.match(s.natureNote ?? "", /n'envoie pas/);
});

test("étape externe simulée déclarée simulée", () => {
  const s = deriveSituation({ ...base, openTasks: [{ code: "t6_suivi_instruction_greffe", status: "a_faire", kind: "attente_externe" }] });
  assert.equal(s.nature, "simule");
});

test("dossier terminé : pas d'événement attendu, simulation signalée", () => {
  const s = deriveSituation({ ...base, done: true });
  assert.equal(s.state, "termine");
  assert.match(s.natureNote ?? "", /simulées/);
});

test("une action humaine prime sur les étapes d'attente", () => {
  const s = deriveSituation({ ...base, actions: [{ kind: "valider", title: "Valider le projet de statuts" }], openTasks: [{ code: "t4_controle_signatures", status: "bloquee", kind: "x" }] });
  assert.equal(s.state, "action");
});

test("aucune attente générique : tout état a un acteur, un déclencheur et une suite", () => {
  for (const [code, w] of Object.entries(WAITS)) {
    assert.ok(w.actor && w.expected && w.next && w.headline, code);
  }
  const s = deriveSituation(base);
  assert.ok(s.actor && s.expected && s.next);
});
