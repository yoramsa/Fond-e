import type { TaskKind, TaskStatus, WorkflowMode } from "./decisions";

export type StepView = { id: string; status: string; position: number; title: string };
export type TaskView = {
  id: string;
  stepId: string;
  status: TaskStatus;
  code: string;
  title: string;
  kind: TaskKind;
  position: number;
  detail: string | null;
};

/** Ce que le cabinet doit faire sur une tâche arrêtée. */
export type Need = "echec" | "valider" | "lancer" | "debloquer";

export type NextStep = { taskId: string; code: string; title: string; kind: TaskKind; need: Need; detail: string | null };

export type DossierRow = {
  id: string;
  ref: string;
  name: string;
  forme: string | null;
  client: string | null;
  mode: WorkflowMode;
  demo?: boolean;
  done: boolean;
  stepPosition: number | null;
  stepTitle: string | null;
  stepCount: number;
  next: NextStep | null;
  running: string | null;
  missingPieces: number;
  blockingRules: number;
  open?: { code: string; status: string; kind: string }[];
  missing?: { title: string; kind: string }[];
};

export type RecentWork = { dossierId: string; dossierName: string; code: string; title: string; byLegalgo: boolean; at: string };
export type DashboardSummary = { rows: DossierRow[]; recent: RecentWork[] };

export const NEED_LABEL: Record<Need, string> = {
  echec: "Échec à examiner",
  valider: "À valider",
  lancer: "À lancer",
  debloquer: "En attente d'éléments",
};

const NEED_RANK: Record<Need, number> = { echec: 0, valider: 1, debloquer: 2, lancer: 3 };

export function needOf(task: Pick<TaskView, "status" | "kind">, mode: WorkflowMode): Need | null {
  if (task.status === "echec") return "echec";
  if (task.status !== "bloquee") return null;
  if (task.kind === "validation_humaine") return "valider";
  return mode === "assiste" ? "lancer" : "debloquer";
}

export function orderTasks(steps: StepView[], tasks: TaskView[]): TaskView[] {
  const stepPosition = new Map(steps.map((s) => [s.id, s.position]));
  return [...tasks].sort(
    (a, b) => (stepPosition.get(a.stepId) ?? 0) - (stepPosition.get(b.stepId) ?? 0) || a.position - b.position
  );
}

export function nextStepOf(steps: StepView[], tasks: TaskView[], mode: WorkflowMode): NextStep | null {
  const candidates = orderTasks(steps, tasks)
    .map((t) => ({ t, need: needOf(t, mode) }))
    .filter((c): c is { t: TaskView; need: Need } => c.need !== null)
    .sort((a, b) => NEED_RANK[a.need] - NEED_RANK[b.need]);
  const first = candidates[0];
  return first ? { taskId: first.t.id, code: first.t.code, title: first.t.title, kind: first.t.kind, need: first.need, detail: first.t.detail } : null;
}

export function summarizeDossier(input: {
  dossier: Pick<DossierRow, "id" | "ref" | "name" | "forme" | "client" | "mode" | "demo">;
  steps: StepView[];
  tasks: TaskView[];
  missingPieces: number;
  blockingRules: number;
  missing?: { title: string; kind: string }[];
}): DossierRow {
  const steps = [...input.steps].sort((a, b) => a.position - b.position);
  const current = steps.find((s) => s.status !== "terminee") ?? null;
  return {
    ...input.dossier,
    done: steps.length > 0 && current === null,
    stepPosition: current?.position ?? null,
    stepTitle: current?.title ?? null,
    stepCount: steps.length,
    next: nextStepOf(steps, input.tasks, input.dossier.mode),
    running: input.tasks.find((t) => t.status === "en_cours")?.title ?? null,
    missingPieces: input.missingPieces,
    blockingRules: input.blockingRules,
    open: orderTasks(steps, input.tasks)
      .filter((t) => t.status !== "terminee" && t.status !== "non_applicable")
      .map((t) => ({ code: t.code, status: t.status, kind: t.kind })),
    missing: input.missing ?? [],
  };
}

export type WaitingFor = "pieces" | "informations";

/** Ce qui manque à une tâche en attente, pour guider le cabinet au bon endroit. */
export function waitingFor(code: string): WaitingFor | null {
  if (code.startsWith("t1_import") || code.startsWith("t1_collecte") || code === "t1_identification_pieces_manquantes") return "pieces";
  if (["t2_extraction_informations", "t2_preparation_projet_statuts", "t5_preparation_declaration_beneficiaires"].includes(code)) return "informations";
  return null;
}

/**
 * Pièces attendues qui manquent vraiment : un contrat de domiciliation reçu
 * vaut justificatif du siège, même si la ligne « manquante » existe encore.
 */
export function reallyMissing<T extends { kind: string; status: string }>(pieces: T[]): T[] {
  const received = new Set(pieces.filter((p) => p.status === "recue").map((p) => p.kind));
  if (received.has("contrat_domiciliation") || received.has("justificatif_domicile")) received.add("justificatif_siege");
  if ([...received].some((k) => k.startsWith("identite"))) received.add("identite_associe_0");
  return pieces.filter((p) => p.status === "manquante" && !received.has(p.kind));
}

export type MissingDoc = { title: string; why: string; blocking: boolean };

/** Documents indispensables à une création de SASU qui n'ont pas encore été reçus. */
export function missingDocuments(pieces: { kind: string; status: string }[]): MissingDoc[] {
  const ok = new Set(pieces.filter((p) => p.status === "recue").map((p) => p.kind));
  const out: MissingDoc[] = [];
  if (![...ok].some((k) => k.startsWith("identite")))
    out.push({ title: "Pièce d'identité de l'associé", why: "Nécessaire pour identifier l'associé et le président.", blocking: true });
  if (!ok.has("contrat_domiciliation") && !ok.has("justificatif_domicile") && !ok.has("justificatif_siege"))
    out.push({ title: "Justificatif du siège", why: "Contrat de domiciliation, bail ou justificatif de domicile du dirigeant.", blocking: true });
  if (!ok.has("attestation_depot_capital"))
    out.push({ title: "Attestation de dépôt des fonds", why: "Remise par la banque : Légalgo en a besoin avant de rédiger les statuts.", blocking: true });
  return out;
}
