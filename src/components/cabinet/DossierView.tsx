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
  pieces: { id: string; name: string; status: string; reason?: string | null; generated?: boolean }[];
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
          <>
            <h2 id="next-title">{current ? "Aucune action attendue de votre part" : "Dossier terminé"}</h2>
            {!current && <p>Toutes les formalités sont faites. Les échanges avec l&apos;INPI, la signature et l&apos;annonce légale sont encore simulés.</p>}
            <div className="hero-buttons">
              {!current &&
                data.pieces
                  .filter((p) => p.generated)
                  .map((p) => (
                    <a key={p.id} href={`/cabinet/dossiers/${dossier.id}/pieces/${p.id}`} className="btn sm">
                      Télécharger les statuts
                    </a>
                  ))}
              <Link href={`/cabinet/dossiers/${dossier.id}/informations`} className="btn sm ghost">
                Informations du dossier
              </Link>
            </div>
          </>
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
          Avancement détaillé <span>{done.length} sur {tasks.length} tâches</span>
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
                    {t.detail && t.status !== "a_faire" && <small className="piece-reason">{t.detail}</small>}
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
              {p.generated ? <a href={`/cabinet/dossiers/${dossier.id}/pieces/${p.id}`}>{p.name}</a> : <span>{p.name}</span>}
              <span className={`tag ${p.status}`}>{STATUS[p.status] ?? p.status}</span>
              {p.reason && <small className="piece-reason">{p.reason}</small>}
            </li>
          ))}
        </ul>
        {!needsFiles && <AddPieces add={actions.addPieces} />}
      </details>


      {data.rules.length > 0 && (
        <details className="fold">
          <summary>
            Contrôles juridiques <span>{blocking.length ? `${blocking.length} à corriger` : `${data.rules.filter((r) => r.status === "conforme").length} conformes`}</span>
          </summary>
          <ul className="done-list">
            {data.rules
              .filter((r) => r.status === "non_conforme")
              .map((r, i) => (
                <li key={i} className="ko">
                  <b>{r.description}</b>
                  <span>{r.message}</span>
                </li>
              ))}
            {data.rules.every((r) => r.status !== "non_conforme") && <li>Aucun problème détecté.</li>}
          </ul>
        </details>
      )}

    </div>
  );
}
