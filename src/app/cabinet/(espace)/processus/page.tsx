import Icon from "@/components/v2/Icon";
import { getCabinetSession } from "@/lib/supabase/session";
import { present, ACTOR_LABEL, REALITY_LABEL } from "@/lib/workflow/presentation";

export const dynamic = "force-dynamic";

type Task = { code: string; title: string; position: number };
type Step = { title: string; position: number; tasks: Task[] };

export default async function Processus() {
  const { supabase } = await getCabinetSession();
  const { data: def } = await supabase.from("workflow_definitions").select("id, title, version").eq("code", "creation_sasu").eq("active", true).maybeSingle();
  let steps: Step[] = [];
  if (def) {
    const { data: stepRows } = await supabase
      .from("workflow_step_definitions")
      .select("id, title, position")
      .eq("workflow_definition_id", def.id)
      .order("position", { ascending: true });
    const stepIds = (stepRows ?? []).map((s) => s.id as string);
    const { data: taskRows } = await supabase
      .from("workflow_task_definitions")
      .select("workflow_step_definition_id, code, title, position")
      .in("workflow_step_definition_id", stepIds)
      .order("position", { ascending: true });
    steps = (stepRows ?? []).map((s) => ({
      title: s.title as string,
      position: s.position as number,
      tasks: (taskRows ?? []).filter((t) => t.workflow_step_definition_id === s.id).map((t) => ({ code: t.code as string, title: t.title as string, position: t.position as number })),
    }));
  }
  const totalTasks = steps.reduce((n, s) => n + s.tasks.length, 0);

  return (
    <>
      <div className="ov-heading">
        <div>
          <div className="eyebrow">MODÈLE OPÉRATIONNEL</div>
          <h1>Le parcours d&apos;une création de SASU</h1>
          <p className="mute">
            Les {steps.length || 7} étapes de l&apos;organigramme original, orchestrées en {totalTasks || 36} tâches réelles, avec les rôles et les points de contrôle.
          </p>
        </div>
      </div>

      {!def ? (
        <div className="lg-empty">
          <Icon n="warn" />
          <b>Workflow non chargé</b>
          <span>Aucune définition active de type « creation_sasu » n&apos;a été trouvée sur cet environnement.</span>
        </div>
      ) : (
        <>
          <div className="proc-list">
            {steps.map((s) => (
              <section className="proc-step" key={s.title}>
                <div className="proc-num">{s.position + 1}</div>
                <div>
                  <h2>{s.title}</h2>
                  <ul>
                    {s.tasks.map((t) => {
                      const p = present(t.code);
                      return (
                        <li key={t.code}>
                          {t.title} <small>· {p.who ?? ACTOR_LABEL[p.actor]} · {REALITY_LABEL[p.reality]}</small>
                        </li>
                      );
                    })}
                  </ul>
                  {s.position === 5 && (
                    <div className="lg-note warn">
                      <Icon n="warn" /> En cas de rejet ou demande de pièces : régularisation sous 48 h (objectif interne, non garanti), puis retour en instruction.
                    </div>
                  )}
                </div>
              </section>
            ))}
          </div>
          <div className="proc-source">
            <h3>Références officielles</h3>
            <a href="https://entreprendre.service-public.gouv.fr/vosdroits/F35934" target="_blank" rel="noreferrer">
              Pièces pour l&apos;immatriculation d&apos;une société
            </a>
            <a href="https://entreprendre.service-public.gouv.fr/vosdroits/F37383" target="_blank" rel="noreferrer">
              Création d&apos;une SASU
            </a>
            <a href="https://entreprendre.service-public.gouv.fr/vosdroits/F35957" target="_blank" rel="noreferrer">
              Publication de l&apos;annonce légale
            </a>
            <p className="mute">
              Workflow version {def.version} · Seule la création SASU standard (associé unique, personne physique, apports en numéraire) est prise en charge ; les cas atypiques sont à vérifier par un professionnel.
            </p>
          </div>
        </>
      )}
    </>
  );
}
