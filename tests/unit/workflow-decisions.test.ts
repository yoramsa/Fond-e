// Tests unitaires de la logique de décision du moteur de workflow
// (lib/workflow/decisions.ts). Purs : aucune base de données requise.
import test from "node:test";
import assert from "node:assert/strict";
import { isReady, isClosed, decideReadyTask, aggregateStepStatus } from "../../src/lib/workflow/decisions.ts";

test("isReady : vraie sans dépendance", () => {
  assert.equal(isReady([], {}), true);
});

test("isReady : fausse si une dépendance n'est pas terminée", () => {
  assert.equal(isReady(["a", "b"], { a: "terminee", b: "bloquee" }), false);
});

test("isReady : vraie si toutes les dépendances sont terminées", () => {
  assert.equal(isReady(["a", "b"], { a: "terminee", b: "terminee" }), true);
});

test("isReady : fausse si une dépendance est absente de la carte de statuts", () => {
  assert.equal(isReady(["a"], {}), false);
});

test("decideReadyTask : validation_humaine n'est jamais exécutée automatiquement, même en mode autonome", () => {
  assert.deepEqual(decideReadyTask("validation_humaine", "autonome", "a_faire"), { action: "mark_blocked" });
});

test("decideReadyTask : validation_humaine déjà bloquée reste inchangée", () => {
  assert.deepEqual(decideReadyTask("validation_humaine", "assiste", "bloquee"), { action: "none" });
});

test("decideReadyTask : tâche auto en mode autonome s'exécute", () => {
  assert.deepEqual(decideReadyTask("auto", "autonome", "a_faire"), { action: "execute" });
});

test("decideReadyTask : tâche attente_externe en mode autonome s'exécute", () => {
  assert.deepEqual(decideReadyTask("attente_externe", "autonome", "a_faire"), { action: "execute" });
});

test("decideReadyTask : tâche auto en mode assisté attend un déclenchement manuel", () => {
  assert.deepEqual(decideReadyTask("auto", "assiste", "a_faire"), { action: "mark_blocked" });
});

test("decideReadyTask : tâche déjà terminée ne redémarre jamais", () => {
  assert.deepEqual(decideReadyTask("auto", "autonome", "terminee"), { action: "none" });
});

test("decideReadyTask : tâche en_cours n'est pas relancée en double (reprise après interruption)", () => {
  assert.deepEqual(decideReadyTask("auto", "autonome", "en_cours"), { action: "none" });
});

test("aggregateStepStatus : terminee quand toutes les tâches sont terminées", () => {
  assert.equal(aggregateStepStatus(["terminee", "terminee"]), "terminee");
});

test("aggregateStepStatus : bloquee quand une tâche est bloquée", () => {
  assert.equal(aggregateStepStatus(["terminee", "bloquee"]), "bloquee");
});

test("aggregateStepStatus : bloquee quand une tâche a échoué", () => {
  assert.equal(aggregateStepStatus(["terminee", "echec"]), "bloquee");
});

test("aggregateStepStatus : en_cours quand une tâche est terminée et une autre pas encore commencée", () => {
  assert.equal(aggregateStepStatus(["terminee", "a_faire"]), "en_cours");
});

test("aggregateStepStatus : a_faire quand rien n'a démarré", () => {
  assert.equal(aggregateStepStatus(["a_faire", "a_faire"]), "a_faire");
});

test("aggregateStepStatus : a_faire par défaut sans tâche", () => {
  assert.equal(aggregateStepStatus([]), "a_faire");
});

test("une tâche sans objet ferme la dépendance mais n'est pas une tâche faite", () => {
  assert.equal(isClosed("non_applicable"), true);
  assert.equal(isClosed("terminee"), true);
  assert.equal(isClosed("bloquee"), false);
  assert.equal(isReady(["t6_nouvelle_soumission"], { t6_nouvelle_soumission: "non_applicable" }), true);
  assert.equal(isReady(["t6_nouvelle_soumission"], { t6_nouvelle_soumission: "a_faire" }), false);
  assert.equal(aggregateStepStatus(["terminee", "non_applicable"]), "terminee");
  assert.deepEqual(decideReadyTask("auto", "autonome", "non_applicable"), { action: "none" });
});
