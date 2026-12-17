import { test } from "node:test";
import assert from "node:assert/strict";
import { needsReconcile } from "../../src/lib/workflow/decisions.ts";
import { needOf, nextStepOf, reallyMissing, summarizeDossier, type TaskView } from "../../src/lib/workflow/view.ts";

const steps = [
  { id: "s1", position: 1, title: "Un", status: "bloquee" },
  { id: "s2", position: 2, title: "Deux", status: "a_faire" },
];
const task = (over: Partial<TaskView>): TaskView => ({
  id: "t",
  stepId: "s1",
  status: "bloquee",
  code: "c",
  title: "T",
  kind: "auto",
  position: 1,
  detail: null,
  ...over,
});

test("needOf distingue validation, lancement et attente d'éléments", () => {
  assert.equal(needOf({ status: "bloquee", kind: "validation_humaine" }, "autonome"), "valider");
  assert.equal(needOf({ status: "bloquee", kind: "auto" }, "assiste"), "lancer");
  assert.equal(needOf({ status: "bloquee", kind: "auto" }, "autonome"), "debloquer");
  assert.equal(needOf({ status: "terminee", kind: "auto" }, "autonome"), null);
});

test("la validation humaine passe avant un lancement", () => {
  const next = nextStepOf(steps, [task({ id: "a" }), task({ id: "b", kind: "validation_humaine", position: 2 })], "assiste");
  assert.equal(next?.taskId, "b");
});

test("un dossier sans étape restante est terminé", () => {
  const row = summarizeDossier({
    dossier: { id: "d", ref: "r", name: "n", forme: "SASU", client: null, mode: "assiste" },
    steps: steps.map((s) => ({ ...s, status: "terminee" })),
    tasks: [],
    missingPieces: 0,
    blockingRules: 0,
  });
  assert.equal(row.done, true);
});

test("needsReconcile : rien à faire en mode assisté quand tout est déjà bloqué", () => {
  const snapshot = {
    mode: "assiste" as const,
    steps: [{ id: "s1", status: "bloquee" }],
    tasks: [{ stepId: "s1", status: "bloquee" as const, code: "c", kind: "auto" as const, dependsOn: [] }],
  };
  assert.equal(needsReconcile(snapshot), false);
  assert.equal(needsReconcile({ ...snapshot, mode: "autonome" }), true);
  assert.equal(needsReconcile({ ...snapshot, steps: [{ id: "s1", status: "a_faire" }] }), true);
  assert.equal(needsReconcile({ ...snapshot, tasks: [] }), true);
});

test("reallyMissing : un contrat de domiciliation reçu couvre le justificatif du siège", () => {
  const pieces = [{ kind: "justificatif_siege", status: "manquante" }, { kind: "contrat_domiciliation", status: "recue" }];
  assert.equal(reallyMissing(pieces).length, 0);
  assert.equal(reallyMissing([pieces[0]]).length, 1);
});
