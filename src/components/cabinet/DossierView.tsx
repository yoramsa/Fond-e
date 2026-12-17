import Link from "next/link";
import { nextStepOf, needOf, orderTasks, waitingFor, NEED_LABEL, type StepView, type TaskView } from "@/lib/workflow/view";
import type { WorkflowMode } from "@/lib/workflow/decisions";
import Progress from "./Progress";
import SubmitButton from "./SubmitButton";
import TaskRun from "./TaskRun";
import AddPieces from "./AddPieces";

export type DossierViewData = {
  dossier: { id: string; ref: string; name: string; forme: string | null; siren: string | null; client: string | null; mode: WorkflowMode };
  steps: StepView[];
  tasks: TaskView[];
  rules: { description: string; severity: string; status: string; message: string | null }[];
  pieces: { id: string; name: string; status: string; reason?: string | null }[];
  associes: { name: string; apport: number | null; dirigeant: boolean }[];
  events: { at: string; title: string; status: string; actor: string; detail: string | null }[];
  connectors: { name: string; status: string; simulated: boolean }[];
  messages: { from: string; body: string }[];
};

export type DossierActions = {
  trigger: (taskId: string) => Promise<{ message: string | null }>;
  addPieces: (formData: FormData) => Promise<{ message: string; ok: boolean }>;
  validate: (taskId: string, approved: boolean, note?: string) => Promise<void>;
  setMode: (formData: FormData) => Promise<void>;
};

const time = (iso: string) =>
  new Date(iso).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

const STATUS: Record<string, string> = {
  a_faire: "À faire",
  en_cours: "En cours",
  bloquee: "En attente",
  terminee: "Terminé",
  echec: "Échec",
  recue: "Reçue",
  manquante: "Manquante",
  a_classer: "À classer",
  quarantaine: "Quarantaine",
  doublon: "Doublon",
  succes: "Réussi",
};

function TaskButtons({ task, mode, actions, dossierId }: { task: TaskView; mode: WorkflowMode; actions: DossierActions; dossierId: string }) {
  const need = needOf(task, mode);
  if (!need) return null;
  if (need !== "echec" && waitingFor(task.code) === "informations") {
    return (
      <Link href={`/cabinet/dossiers/${dossierId}/informations`} className="btn sm">
        Vérifier et valider les informations
      </Link>
    );
  }
  if (task.kind === "validation_humaine") {
    if (need !== "valider") return null;
    return (
      <span className="buttons">
        <form action={actions.validate.bind(null, task.id, true, undefined)}>
          <SubmitButton>Valider</SubmitButton>
        </form>
        <form action={actions.validate.bind(null, task.id, false, "À corriger")}>
          <SubmitButton className="btn sm alt">Rejeter</SubmitButton>
        </form>
      </span>
    );
  }
  return (
    <TaskRun key={task.id} run={actions.trigger.bind(null, task.id)} label={need === "lancer" ? "Lancer" : "Réessayer"} />
  );
}

export default function DossierView({ data, actions }: { data: DossierViewData; actions: DossierActions }) {
  const { dossier, tasks } = data;
  const steps = [...data.steps].sort((a, b) => a.position - b.position);
  const ordered = orderTasks(steps, tasks);
  const current = steps.find((s) => s.status !== "terminee") ?? null;
  const next = nextStepOf(steps, tasks, dossier.mode);
  const nextTask = next ? tasks.find((t) => t.id === next.taskId)! : null;
  const done = ordered.filter((t) => t.status === "terminee");
  const running = ordered.filter((t) => t.status === "en_cours");
  const blocking = data.rules.filter((r) => r.status === "non_conforme" && r.severity === "bloquant");
  const missing = data.pieces.filter((p) => p.status === "manquante");
  // Dossier vide : relancer ne sert à rien, on propose directement l'import.
  const needsFiles = !!nextTask && waitingFor(nextTask.code) === "pieces" && data.pieces.length === 0;

  return (
    <div className="page">
      <Link href="/cabinet/dossiers" className="back">
        ← Dossiers
      </Link>
      <header className="page-head split-head">
        <div>
          <h1>{dossier.name}</h1>
          <p>
            {dossier.ref} · {dossier.forme}
            {dossier.siren ? ` · SIREN ${dossier.siren}` : ""}
          </p>
        </div>
        <form action={actions.setMode} className="segmented" aria-label="Mode de traitement">
          <SubmitButton className="" name="mode" value="assiste" aria-pressed={dossier.mode === "assiste"}>
            Assisté
          </SubmitButton>
          <SubmitButton className="" name="mode" value="autonome" aria-pressed={dossier.mode === "autonome"}>
            Autonome
          </SubmitButton>
        </form>
      </header>

      <div className="step-now">
        <Progress current={current?.position ?? null} count={steps.length} done={!current} />
        <span>{current ? `Étape ${current.position} sur ${steps.length} · ${current.title}` : "Toutes les étapes sont terminées"}</span>
      </div>

      <section className="hero-next" aria-labelledby="next-title">
        {next && nextTask ? (
          <>
            <p className="kicker">
              Prochaine action · {NEED_LABEL[next.need]}
            </p>
            <h2 id="next-title">{next.title}</h2>
            {next.detail && <p>{next.detail}</p>}
            {needsFiles && <AddPieces add={actions.addPieces} />}
            <div className="hero-buttons">
              {!needsFiles && <TaskButtons task={nextTask} mode={dossier.mode} actions={actions} dossierId={dossier.id} />}
              {waitingFor(nextTask.code) !== "informations" && (
                <Link href={`/cabinet/dossiers/${dossier.id}/informations`} className="btn sm ghost">
                  Informations du dossier
                </Link>
              )}
            </div>
          </>
        ) : (
          <h2 id="next-title">{current ? "Aucune action attendue de votre part" : "Dossier terminé"}</h2>
        )}
      </section>

      {(blocking.length > 0 || missing.length > 0) && (
        <section className="blockers" aria-labelledby="block-title">
          <h2 id="block-title">Blocages</h2>
          <ul>
            {blocking.map((r, i) => (
              <li key={i}>
                <strong>{r.description}</strong>
                <span>{r.message}</span>
              </li>
            ))}
            {missing.length > 0 && (
              <li>
                <strong>{missing.length} pièce(s) manquante(s)</strong>
                <span>{missing.map((p) => p.name).join(", ")}</span>
              </li>
            )}
          </ul>
        </section>
      )}

      {running.length > 0 && <p className="muted">Traitement en cours : {running.map((t) => t.title).join(", ")}</p>}

      <details className="fold">
        <summary>
          Travail effectué <span>{done.length} sur {tasks.length}</span>
        </summary>
        <ul className="done-list">
          {done.map((t) => (
            <li key={t.id}>
              <b>{t.title}</b>
              {t.detail && <span>{t.detail}</span>}
            </li>
          ))}
        </ul>
      </details>

      <details className="fold">
        <summary>
          Les {steps.length} étapes <span>détail des tâches</span>
        </summary>
        {steps.map((s) => {
          const stepTasks = ordered.filter((t) => t.stepId === s.id);
          return (
            <details key={s.id} className="fold inner">
              <summary>
                {s.position}. {s.title}
                <span>
                  {stepTasks.filter((t) => t.status === "terminee").length}/{stepTasks.length}
                </span>
              </summary>
              <ul className="tasks">
                {stepTasks.map((t) => (
                  <li key={t.id}>
                    <span>{t.title}</span>
                    <span className={`tag ${t.status}`}>{STATUS[t.status] ?? t.status}</span>
                    <TaskButtons task={t} mode={dossier.mode} actions={actions} dossierId={dossier.id} />
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
      </details>

      <details className="fold">
        <summary>
          Pièces et actes <span>{data.pieces.length}</span>
        </summary>
        <ul className="tasks">
          {data.pieces.map((p) => (
            <li key={p.id}>
              <span>{p.name}</span>
              <span className={`tag ${p.status}`}>{STATUS[p.status] ?? p.status}</span>
              {p.reason && <small className="piece-reason">{p.reason}</small>}
            </li>
          ))}
        </ul>
        {!needsFiles && <AddPieces add={actions.addPieces} />}
      </details>

      <details className="fold">
        <summary>
          Société et associés <span>{dossier.client}</span>
        </summary>
        <ul className="tasks">
          {data.associes.map((a, i) => (
            <li key={i}>
              <span>
                {a.name}
                {a.dirigeant ? " (dirigeant)" : ""}
              </span>
              <span>{a.apport ?? "—"} €</span>
            </li>
          ))}
        </ul>
        <Link href={`/cabinet/dossiers/${dossier.id}/informations`} className="btn sm alt">
          Consulter et modifier
        </Link>
      </details>

      <details className="fold">
        <summary>
          Contrôles de conformité <span>{data.rules.length === 0 ? "non évalués" : `${blocking.length} bloquant(s)`}</span>
        </summary>
        <ul className="done-list">
          {data.rules.map((r, i) => (
            <li key={i} className={r.status === "non_conforme" ? "ko" : ""}>
              <b>{r.description}</b>
              <span>
                {r.status === "conforme" ? "Conforme" : r.severity} · {r.message}
              </span>
            </li>
          ))}
        </ul>
      </details>

      <details className="fold">
        <summary>
          Formalités externes et échanges <span>{data.connectors.length + data.messages.length}</span>
        </summary>
        <ul className="tasks">
          {data.connectors.map((c, i) => (
            <li key={i}>
              <span>
                {c.name}
                {c.simulated ? " (simulé)" : ""}
              </span>
              <span className={`tag ${c.status === "succes" ? "terminee" : c.status}`}>{STATUS[c.status] ?? c.status}</span>
            </li>
          ))}
          {data.messages.map((m, i) => (
            <li key={`m${i}`}>
              <span>
                <b>{m.from} :</b> {m.body}
              </span>
            </li>
          ))}
        </ul>
      </details>

      <details className="fold">
        <summary>
          Historique <span>{data.events.length}</span>
        </summary>
        <ul className="done-list">
          {data.events.map((e, i) => (
            <li key={i}>
              <b>
                {e.title} : {STATUS[e.status] ?? e.status}
              </b>
              <span>
                {time(e.at)} · {e.actor} · {e.detail}
              </span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
