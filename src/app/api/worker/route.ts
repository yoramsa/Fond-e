import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { reconcile } from "@/lib/workflow/engine";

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
export async function POST(request: Request) {
  if (!authorized(request)) return new NextResponse("Interdit", { status: 403 });
  const admin = createAdminClient();
  const { data: open } = await admin
    .from("dossier_tasks")
    .select("dossier_id, dossiers!inner(workflow_mode)")
    .in("status", ["a_faire", "bloquee", "en_cours"])
    .eq("dossiers.workflow_mode", "autonome")
    .limit(2000);
  const ids = [...new Set<string>((open ?? []).map((t: { dossier_id: string }) => t.dossier_id))].slice(0, 25);
  const started = Date.now();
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
  return NextResponse.json({ dossiers: done });
}
