import { test } from "node:test";
import assert from "node:assert/strict";
import { buildActions, actionsLabel } from "../../src/lib/v2/buildActions.ts";

const base = { fields: [], issues: [], unreadable: [], missingDocs: [], missionPendingTaskId: null, next: null, analysing: false };
const f = (over: Record<string, unknown>) => ({ name: "n", label: "N", group: "Capital", value: "", origin: "vide", ...over });

test("aucune action sur un dossier à jour", () => {
  assert.deepEqual(buildActions(base), []);
});

test("pendant l'analyse, aucune pièce n'est déclarée manquante ni information introuvable", () => {
  const out = buildActions({ ...base, analysing: true, missingDocs: [{ title: "RIB", why: "x" }], fields: [f({})] });
  assert.equal(out.length, 0);
});

test("un document illisible est signalé même pendant l'analyse", () => {
  const out = buildActions({ ...base, analysing: true, unreadable: [{ id: "p1", filename: "scan.jpg", reason: null }] });
  assert.equal(out[0].kind, "illisible");
});

test("conflit avec choix, saisie groupée, pièce manquante, confirmation, dans cet ordre", () => {
  const out = buildActions({
    ...base,
    fields: [f({ name: "capital_montant" }), f({ name: "nom", group: "Associé", origin: "piece", value: "Durand" })],
    issues: [{ id: "conflit-siege", title: "Adresse", detail: "d", fields: [], choices: [{ value: "A", sources: ["a.pdf"] }, { value: "B", sources: ["b.pdf"] }] }],
    missingDocs: [{ title: "Attestation", why: "w" }],
  });
  assert.deepEqual(out.map((a) => a.kind), ["conflit", "saisie", "piece", "confirmer"]);
});

test("identifiants stables entre deux calculs", () => {
  const input = { ...base, missingDocs: [{ title: "Attestation", why: "w" }] };
  assert.equal(buildActions(input)[0].id, buildActions(input)[0].id);
});

test("libellé du bouton", () => {
  assert.equal(actionsLabel(1), "Traiter l'action");
  assert.equal(actionsLabel(3), "Traiter les 3 actions");
});
