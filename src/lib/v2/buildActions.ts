export type FieldInput = { name: string; label: string; type?: string; value: string; hint?: string; wide?: boolean };
export type ChoiceOption = { value: string; sources: string[]; bundle?: Record<string, string> };

export type ActionItem =
  | { id: string; kind: "illisible"; title: string; pieceId: string; filename: string; reason: string | null }
  | { id: string; kind: "signature"; title: string; taskId: string }
  | { id: string; kind: "conflit"; title: string; detail: string; fields: FieldInput[]; choices: ChoiceOption[] }
  | { id: string; kind: "incoherence"; title: string; detail: string; fields: FieldInput[] }
  | { id: string; kind: "saisie"; title: string; fields: FieldInput[] }
  | { id: string; kind: "piece"; title: string; why: string }
  | { id: string; kind: "confirmer"; title: string; fields: FieldInput[] }
  | { id: string; kind: "valider"; title: string; taskId: string; todo: string }
  | { id: string; kind: "lancer"; title: string; taskId: string; todo: string }
  | { id: string; kind: "echec"; title: string; taskId: string; detail: string | null };

export type ActionKind = ActionItem["kind"];

type FieldIn = { name: string; label: string; type?: string; wide?: boolean; group: string; value: string; origin: string; hint?: string; conflict?: unknown[] };
type IssueIn = { id: string; title: string; detail: string; fields: string[]; choices?: ChoiceOption[] };

export type BuildInput = {
  fields: FieldIn[];
  issues: IssueIn[];
  unreadable: { id: string; filename: string; reason: string | null }[];
  missingDocs: { title: string; why: string }[];
  missionPendingTaskId: string | null;
  next: { taskId: string; title: string; need: "echec" | "valider" | "lancer" | "debloquer"; detail: string | null; todo: string } | null;
  analysing: boolean;
};

const toInput = (f: FieldIn): FieldInput => ({ name: f.name, label: f.label, type: f.type, value: f.value, hint: f.hint, wide: f.wide });

/**
 * Ordre de traitement : ce qui bloque la lecture d'abord, puis les désaccords,
 * les informations absentes, les documents manquants et enfin les confirmations.
 * Tant que des documents n'ont pas été lus, aucune pièce n'est déclarée manquante
 * et aucune information n'est déclarée introuvable.
 */
export function buildActions(input: BuildInput): ActionItem[] {
  const out: ActionItem[] = [];
  const byName = new Map(input.fields.map((f) => [f.name, f]));

  for (const u of input.unreadable) {
    out.push({ id: `illisible:${u.id}`, kind: "illisible", title: `Document illisible : ${u.filename}`, pieceId: u.id, filename: u.filename, reason: u.reason });
  }
  if (input.analysing) return out;

  if (input.missionPendingTaskId) {
    out.push({ id: `signature:${input.missionPendingTaskId}`, kind: "signature", title: "Lettre de mission : signature à confirmer", taskId: input.missionPendingTaskId });
  }

  const inIssue = new Set(input.issues.flatMap((i) => i.fields));
  for (const issue of input.issues) {
    const fields = issue.fields.map((n) => byName.get(n)).filter((f): f is FieldIn => !!f).map(toInput);
    if (issue.choices && issue.choices.length) {
      out.push({ id: `conflit:${issue.id}`, kind: "conflit", title: issue.title, detail: issue.detail, fields, choices: issue.choices });
    } else {
      out.push({ id: `incoherence:${issue.id}`, kind: "incoherence", title: issue.title, detail: issue.detail, fields });
    }
  }

  const empties = input.fields.filter((f) => f.origin === "vide" && !inIssue.has(f.name));
  const groups = [...new Set(empties.map((f) => f.group))];
  for (const g of groups) {
    out.push({ id: `saisie:${g}`, kind: "saisie", title: `Informations introuvables : ${g.toLowerCase()}`, fields: empties.filter((f) => f.group === g).map(toInput) });
  }

  for (const m of input.missingDocs) {
    out.push({ id: `piece:${m.title}`, kind: "piece", title: `Document manquant : ${m.title}`, why: m.why });
  }

  const toConfirm = input.fields.filter((f) => f.origin !== "vide" && f.origin !== "valide" && !f.conflict && !inIssue.has(f.name));
  if (toConfirm.length) {
    out.push({ id: "confirmer:lues", kind: "confirmer", title: `Confirmer ${toConfirm.length} information${toConfirm.length > 1 ? "s" : ""} lue${toConfirm.length > 1 ? "s" : ""}`, fields: toConfirm.map(toInput) });
  }

  const n = input.next;
  if (n && n.need === "valider" && n.taskId !== input.missionPendingTaskId) out.push({ id: `valider:${n.taskId}`, kind: "valider", title: n.title, taskId: n.taskId, todo: n.todo });
  if (n && n.need === "lancer") out.push({ id: `lancer:${n.taskId}`, kind: "lancer", title: n.title, taskId: n.taskId, todo: n.todo });
  if (n && n.need === "echec") out.push({ id: `echec:${n.taskId}`, kind: "echec", title: n.title, taskId: n.taskId, detail: n.detail });
  return out;
}

export function actionsLabel(n: number) {
  return n === 1 ? "Traiter l'action" : `Traiter les ${n} actions`;
}
