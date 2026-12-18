import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { reconcile } from "@/lib/workflow/engine";
import { analyzePending } from "@/lib/import/analyze";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function authorized(request: Request) {
  const expected = process.env.WORKER_SECRET ?? "";
  const given = request.headers.get("x-worker-secret") ?? "";
  if (expected.length < 32 || given.length !== expected.length) return false;
  return timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

/**
 * Appelé chaque minute par la base (pg_cron) : fait avancer les dossiers en
 * mode autonome même quand personne n'est connecté. Seules les étapes qui ne
 * demandent pas de décision du cabinet sont exécutées.
 */
async function closedCount(admin: ReturnType<typeof createAdminClient>, ids: string[]) {
  if (!ids.length) return 0;
  const { count } = await admin.from("dossier_tasks").select("id", { count: "exact", head: true }).in("dossier_id", ids).in("status", ["terminee", "non_applicable"]);
  return count ?? 0;
}

export async function POST(request: Request) {
  if (!authorized(request)) return new NextResponse("Interdit", { status: 403 });
  const admin = createAdminClient();
  const started = Date.now();

  // 1. Documents PDF / photos déposés mais pas encore lus (page fermée avant la fin).
  const { data: unread } = await admin
    .from("pieces")
    .select("dossier_id, document_text_extracts(piece_id)")
    .eq("ocr_requis", true)
    .not("status", "in", "(quarantaine,doublon,manquante)")
    .limit(500);
  const toRead: string[] = [
    ...new Set<string>(
      (unread ?? [])
        .filter((p) => {
          const raw = p.document_text_extracts as unknown;
          return !(Array.isArray(raw) ? raw.length : raw);
        })
        .map((p) => p.dossier_id as string)
    ),
  ];
  let read = 0;
  for (const id of toRead) {
    if (Date.now() - started > 20_000) break;
    try {
      read += (await analyzePending(admin, id, 20_000 - (Date.now() - started))).done;
    } catch (err) {
      console.error("worker lecture", id, err instanceof Error ? err.message : err);
    }
  }

  // 2. Avancement des dossiers en mode autonome.
  const { data: open } = await admin
    .from("dossier_tasks")
    .select("dossier_id, dossiers!inner(workflow_mode)")
    .in("status", ["a_faire", "bloquee", "en_cours"])
    .eq("dossiers.workflow_mode", "autonome")
    .limit(2000);
  const ids = [...new Set<string>((open ?? []).map((t: { dossier_id: string }) => t.dossier_id))].slice(0, 25);
  const before = await closedCount(admin, ids);
  let done = 0;
  for (const id of ids) {
    if (Date.now() - started > 45_000) break;
    try {
      await reconcile(admin, id);
      done++;
    } catch (err) {
      console.error("worker", id, err instanceof Error ? err.message : err);
    }
  }
  const advanced = (await closedCount(admin, ids)) - before;
  if (advanced || read) console.log(`worker: ${read} document(s) lu(s), ${advanced} tâche(s) avancée(s) sur ${done} dossier(s)`);
  return NextResponse.json({ dossiers: done, documentsLus: read, tachesAvancees: advanced, ms: Date.now() - started });
}
