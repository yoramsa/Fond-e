import Link from "next/link";
import { nextStepOf, needOf, orderTasks, waitingFor, missingDocuments, type StepView, type TaskView } from "@/lib/workflow/view";
import { present, actorLabel, statusLabel, REALITY_HINT } from "@/lib/workflow/presentation";
import type { WorkflowMode } from "@/lib/workflow/decisions";
import Progress from "./Progress";
import SubmitButton from "./SubmitButton";
import TaskRun from "./TaskRun";
import AddPieces from "./AddPieces";

export type DossierViewData = {
  dossier: { id: string; ref: string; name: string; forme: string | null; client: string | null; mode: WorkflowMode; demo: boolean };
  steps: StepView[];
  tasks: TaskView[];
  pieces: { id: string; kind: string; name: string; status: string; reason?: string | null; generated?: boolean }[];
  issues: number;
};

export type DossierActions = {
  trigger: (taskId: string) => Promise<{ message: string | null }>;
  validate: (taskId: string, approved: boolean, note?: string) => Promise<void>;
  setMode: (formData: FormData) => Promise<void>;
  prefix: () => Promise<string>;
  add: (files: { path: string; name: string }[]) => Promise<{ ok: boolean; message: string }>;
};

const PIECE_STATUS: Record<string, string> = {
  recue: "Reconnu",
  a_classer: "Type à préciser",
  quarantaine: "Refusé",
  doublon: "Doublon",
  manquante: "Manquant",
};

/** Libellés de validation adaptés à la question posée. */
const VALIDATE_LABELS: Record<string, [string, string]> = {
  t1_verif_lettre_mission: ["Oui, elle est signée", "Pas encore"],
  t3_validation_statuts: ["Valider les statuts", "À modifier"],
  t3_controle_attestation_depot: ["L'attestation est conforme", "Non conforme"],
  t4_controle_signatures: ["Les statuts sont signés", "Pas encore"],
  t5_autorisation_depot_paiement: ["J'autorise le dépôt", "Pas maintenant"],
  t6_preparation_corrections: ["Aucune correction demandée", "Des corrections sont demandées"],
};

function Actor({ code }: { code: string }) {
  const p = present(code);
  return <span className={`actor ${p.actor}`}>{p.actor === "cabinet" ? "À vous" : actorLabel(code)}</span>;
}

function NextButtons({ task, data, actions }: { task: TaskView; data: DossierViewData; actions: DossierActions }) {
  const need = needOf(task, data.dossier.mode);
  const id = data.dossier.id;
  if (need === "echec") return <TaskRun key={task.id} run={actions.trigger.bind(null, task.id)} label="Réessayer" />;
  if (waitingFor(task.code) === "pieces") return <AddPieces actions={{ prefix: actions.prefix, add: actions.add }} label="Ajouter les documents" />;
  if (waitingFor(task.code) === "informations" || task.code === "t2_preparation_projet_statuts") {
    return (
      <Link href={`/cabinet/dossiers/${id}/analyse`} className="btn sm">
        Voir l&apos;analyse et corriger
      </Link>
    );
  }
  if (need === "valider") {
    const [yes, no] = VALIDATE_LABELS[task.code] ?? ["Valider", "Refuser"];
    const statuts = data.pieces.find((p) => p.generated);
    return (
      <span className="buttons">
        {task.code === "t3_validation_statuts" && statuts && (
          <a href={`/cabinet/dossiers/${id}/pieces/${statuts.id}`} className="btn sm ghost">
            Lire les statuts
          </a>
        )}
        <form action={actions.validate.bind(null, task.id, true, undefined)}>
          <SubmitButton pendingText="Enregistrement…">{yes}</SubmitButton>
        </form>
        <form action={actions.validate.bind(null, task.id, false, no)}>
          <SubmitButton className="btn sm ghost">{no}</SubmitButton>
        </form>
      </span>
    );
  }
  if (need === "lancer") return <TaskRun key={task.id} run={actions.trigger.bind(null, task.id)} label="Lancer cette étape" />;
  return null;
}

export default function DossierView({ data, actions }: { data: DossierViewData; actions: DossierActions }) {
  const { dossier, tasks } = data;
  const steps = [...data.steps].sort((a, b) => a.position - b.position);
  const ordered = orderTasks(steps, tasks);
  const current = steps.find((s) => s.status !== "terminee") ?? null;
  const next = nextStepOf(steps, tasks, dossier.mode);
  const nextTask = next ? tasks.find((t) => t.id === next.taskId)! : null;
  const done = ordered.filter((t) => t.status === "terminee");
  const skipped = ordered.filter((t) => t.status === "non_applicable");
  const finished = done.length + skipped.length === tasks.length && tasks.length > 0;
  const byLegalgo = done.filter((t) => t.kind !== "validation_humaine" && present(t.code).reality !== "non_disponible").slice(-4).reverse();
  const upcoming = ordered.filter((t) => t.status !== "terminee" && t.status !== "non_applicable" && t.id !== nextTask?.id).slice(0, 3);
  const simulated = done.some((t) => present(t.code).reality === "simule");
  const outside = done.filter((t) => present(t.code).reality === "non_disponible");
  const statuts = data.pieces.find((p) => p.generated);
  const missing = missingDocuments(data.pieces);
  const engineDetail = next?.detail && !/en attente d.un d[ée]clenchement/i.test(next.detail) ? next.detail : null;

  return (
    <div className="page">
      <Link href="/cabinet/dossiers" className="back">
        ← Dossiers
      </Link>
      <header className="page-head">
        <h1>
          {dossier.name} {dossier.demo && <span className="badge-demo">Démonstration</span>}
        </h1>
        <p>
          Création de {dossier.forme ?? "SASU"} · {dossier.ref}
        </p>
      </header>

      <div className="step-now">
        <Progress current={current?.position ?? null} count={steps.length} done={!current} />
        <span>{current ? `Étape ${current.position} sur ${steps.length} · ${current.title}` : "Toutes les étapes sont passées"}</span>
      </div>

      <section className="hero-next" aria-labelledby="next-title">
        {finished ? (
          <>
            <p className="kicker">{simulated ? "Préparation terminée · démonstration" : "Dossier terminé"}</p>
            <h2 id="next-title">{simulated ? "Les actes sont prêts" : "Toutes les formalités sont faites"}</h2>
            {simulated && (
              <p>
                Les démarches auprès de la banque, du journal d&apos;annonces légales et du greffe ont été <strong>simulées</strong> : aucune société n&apos;a été
                réellement créée.
              </p>
            )}
            <div className="hero-buttons">
              {statuts && (
                <a href={`/cabinet/dossiers/${dossier.id}/pieces/${statuts.id}`} className="btn sm">
                  Télécharger les statuts
                </a>
              )}
              <Link href={`/cabinet/dossiers/${dossier.id}/analyse`} className="btn sm ghost">
                Rapport d&apos;analyse
              </Link>
            </div>
          </>
        ) : next && nextTask ? (
          <>
            <p className="kicker">
              À faire maintenant · <Actor code={nextTask.code} />
            </p>
            <h2 id="next-title">{present(nextTask.code).todo}</h2>
            {engineDetail && <p>{engineDetail}</p>}
            {nextTask.code === "t5_autorisation_depot_paiement" && (
              <p>Le dépôt au Guichet unique et le paiement sont encore simulés : rien ne sera envoyé ni payé.</p>
            )}
            <div className="hero-buttons">
              <NextButtons task={nextTask} data={data} actions={actions} />
            </div>
          </>
        ) : (
          <>
            <p className="kicker">En cours · Légalgo</p>
            <h2 id="next-title">Légalgo avance sur le dossier</h2>
            <p>Rien à faire de votre côté pour l&apos;instant. Le traitement continue même si vous fermez l&apos;application.</p>
          </>
        )}
      </section>

      {!finished && (missing.length > 0 || data.issues > 0) && (
        <Link href={`/cabinet/dossiers/${dossier.id}/analyse`} className="alert-link">
          <strong>
            {[missing.length ? `${missing.length} document(s) manquant(s)` : "", data.issues ? `${data.issues} point(s) à vérifier` : ""].filter(Boolean).join(" · ")}
          </strong>
          <span>Voir le rapport d&apos;analyse →</span>
        </Link>
      )}

      <div className="two-cols">
        <section className="card-block">
          <h2>Ce que Légalgo a fait</h2>
          {byLegalgo.length === 0 ? (
            <p className="muted">Rien pour l&apos;instant.</p>
          ) : (
            <ul className="plain-list">
              {byLegalgo.map((t) => (
                <li key={t.id}>
                  {present(t.code).done}
                  {present(t.code).reality === "simule" && <span className="tag simule">Simulé</span>}
                </li>
              ))}
            </ul>
          )}
          <Link href={`/cabinet/dossiers/${dossier.id}/analyse`} className="more">
            Rapport d&apos;analyse des documents →
          </Link>
        </section>

        <section className="card-block">
          <h2>{finished ? "Reste à faire hors Légalgo" : "Ensuite"}</h2>
          {finished ? (
            outside.length ? (
              <ul className="plain-list">
                {outside.map((t) => (
                  <li key={t.id}>{present(t.code).done}</li>
                ))}
              </ul>
            ) : (
              <p className="muted">Rien.</p>
            )
          ) : upcoming.length ? (
            <ul className="plain-list">
              {upcoming.map((t) => (
                <li key={t.id}>
                  {present(t.code).reality === "non_disponible" ? <span className="actor">Hors Légalgo</span> : <Actor code={t.code} />} {present(t.code).todo}
                  {present(t.code).reality === "simule" && <span className="tag simule">Simulé</span>}
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted">C&apos;est la dernière étape.</p>
          )}
        </section>
      </div>

      <details className="fold">
        <summary>
          Documents du dossier <span>{data.pieces.filter((p) => p.status !== "manquante").length}</span>
        </summary>
        <ul className="tasks">
          {data.pieces
            .filter((p) => p.status !== "manquante")
            .map((p) => (
              <li key={p.id}>
                {p.generated ? <a href={`/cabinet/dossiers/${dossier.id}/pieces/${p.id}`}>{p.name}</a> : <span>{p.name}</span>}
                <span className={`tag ${p.generated ? "terminee" : p.status}`}>{p.generated ? "Préparé par Légalgo" : PIECE_STATUS[p.status] ?? p.status}</span>
                {p.reason && <small className="piece-reason">{p.reason}</small>}
              </li>
            ))}
        </ul>
        <AddPieces actions={{ prefix: actions.prefix, add: actions.add }} />
      </details>

      <details className="fold">
        <summary>
          Détail technique des {tasks.length} tâches{" "}
          <span>
            {done.length} faites{skipped.length ? ` · ${skipped.length} sans objet` : ""}
          </span>
        </summary>
        <p className="muted small">
          « Simulé » : démarche externe non réellement effectuée. « Hors Légalgo » : pas encore pris en charge, à faire par le cabinet. « Sans objet » : ne
          s&apos;applique pas à ce dossier.
        </p>
        {steps.map((s) => {
          const stepTasks = ordered.filter((t) => t.stepId === s.id);
          return (
            <details key={s.id} className="fold inner">
              <summary>
                {s.position}. {s.title}
                <span>
                  {stepTasks.filter((t) => t.status === "terminee" || t.status === "non_applicable").length}/{stepTasks.length}
                </span>
              </summary>
              <ul className="tasks">
                {stepTasks.map((t) => {
                  const st = statusLabel(t.code, t.status);
                  const hint = t.status === "terminee" ? REALITY_HINT[present(t.code).reality] : t.status === "non_applicable" ? t.detail ?? REALITY_HINT.sans_objet : "";
                  return (
                    <li key={t.id}>
                      <span>{t.title}</span>
                      <span className={`tag ${st.tone}`}>{st.label}</span>
                      {(hint || (t.detail && t.status !== "a_faire")) && <small className="piece-reason">{hint || t.detail}</small>}
                    </li>
                  );
                })}
              </ul>
            </details>
          );
        })}
      </details>

      <details className="fold">
        <summary>
          Mode de traitement <span>{dossier.mode === "autonome" ? "Autonome" : "Assisté"}</span>
        </summary>
        <p className="muted">
          <strong>Autonome</strong> (recommandé) : Légalgo enchaîne seul tout ce qui ne demande pas de décision, même quand vous n&apos;êtes pas connecté, et
          vous sollicite uniquement pour les validations. <strong>Assisté</strong> : vous lancez chaque étape vous-même.
        </p>
        <form action={actions.setMode} className="segmented" aria-label="Mode de traitement">
          <SubmitButton className="" name="mode" value="autonome" aria-pressed={dossier.mode === "autonome"}>
            Autonome
          </SubmitButton>
          <SubmitButton className="" name="mode" value="assiste" aria-pressed={dossier.mode === "assiste"}>
            Assisté
          </SubmitButton>
        </form>
      </details>
    </div>
  );
}
