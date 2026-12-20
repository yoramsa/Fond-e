import "server-only";
import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readState } from "@/lib/import/analyze";
import { getDashboardSummary } from "@/lib/workflow/dashboard";
import { present } from "@/lib/workflow/presentation";
import type { DossierRow } from "@/lib/workflow/view";
import type { ActionItem } from "./buildActions";
import { getDossierActions } from "./dossierActions";
import { deriveSituation, type Situation } from "./situation";

export type Info = { row: DossierRow; situation: Situation; actions: ActionItem[] };
export type InboxItem = { dossierId: string; ref: string; name: string; forme: string | null; action: ActionItem };

const EXACT_CAP = 60;

export type Flags = { reading: number; total: number; unreadable: number };

export async function pieceFlags(supabase: SupabaseClient, ids: string[]) {
  const flags = new Map<string, Flags>(ids.map((id) => [id, { reading: 0, total: 0, unreadable: 0 }]));
  if (!ids.length) return flags;
  const { data } = await supabase
    .from("pieces")
    .select("dossier_id, status, ocr_requis, document_text_extracts(extraction_method, confidence, unreadable, duration_ms, created_at, extracted_text)")
    .in("dossier_id", ids)
    .not("status", "in", "(quarantaine,doublon,manquante)")
    .neq("kind", "projet_statuts");
  for (const p of data ?? []) {
    const f = flags.get(p.dossier_id as string);
    if (!f) continue;
    const raw = p.document_text_extracts as unknown;
    const ex = (Array.isArray(raw) ? raw[0] : raw) as Parameters<typeof readState>[0];
    const st = readState(ex, p.status as string, Boolean(p.ocr_requis)).state;
    f.total++;
    if (st === "en_attente" || st === "en_cours") f.reading++;
    if (st === "illisible") f.unreadable++;
  }
  return flags;
}

export function coarseInfo(row: DossierRow, f: Flags): Info {
  const situation = deriveSituation({
    done: row.done,
    reading: f.reading > 0 ? { read: f.total - f.reading, total: f.total } : null,
    actions: [],
    missingDocs: row.missing ?? [],
    openTasks: row.open ?? [],
    running: row.running,
    presentation: (code) => present(code),
  });
  return { row, situation, actions: [] };
}

/** Situation de chaque dossier d'une liste : détail exact pour ceux de la boîte, calcul léger pour les autres. */
export async function infosFor(supabase: SupabaseClient, cabinetId: string, rows: DossierRow[]): Promise<Info[]> {
  const [flags, inbox] = await Promise.all([pieceFlags(supabase, rows.map((r) => r.id)), getInbox(supabase, cabinetId)]);
  return rows.map((r) => inbox.byId.get(r.id) ?? coarseInfo(r, flags.get(r.id)!));
}

/** Dossiers pouvant contenir une intervention humaine : tâche arrêtée ou en échec, document illisible ou lecture interrompue. */
async function candidateIds(supabase: SupabaseClient, cabinetId: string): Promise<string[]> {
  const stale = new Date(Date.now() - 3 * 60_000).toISOString();
  const [tasks, unreadable, interrupted] = await Promise.all([
    supabase.from("dossier_tasks").select("dossier_id, dossiers!inner(cabinet_id, submitted_at)").eq("dossiers.cabinet_id", cabinetId).not("dossiers.submitted_at", "is", null).in("status", ["bloquee", "echec"]).limit(500),
    supabase.from("pieces").select("dossier_id, dossiers!inner(cabinet_id)").eq("dossiers.cabinet_id", cabinetId).eq("status", "illisible").limit(500),
    supabase.from("document_text_extracts").select("piece_id, pieces!inner(dossier_id, dossiers!inner(cabinet_id))").eq("pieces.dossiers.cabinet_id", cabinetId).eq("extraction_method", "ocr_non_disponible").eq("unreadable", false).lt("created_at", stale).limit(200),
  ]);
  const ids = new Set<string>();
  for (const t of tasks.data ?? []) ids.add(t.dossier_id as string);
  for (const p of unreadable.data ?? []) ids.add(p.dossier_id as string);
  for (const e of (interrupted.data ?? []) as unknown as { pieces: { dossier_id: string } | { dossier_id: string }[] }[]) {
    const pc = Array.isArray(e.pieces) ? e.pieces[0] : e.pieces;
    if (pc) ids.add(pc.dossier_id);
  }
  return [...ids].slice(0, 150);
}

/** Boîte de travail : une ligne par intervention humaine réellement nécessaire. Calculée une fois par requête. */
export const getInbox = cache(async (supabase: SupabaseClient, cabinetId: string) => {
  const byId = new Map<string, Info>();
  const ids = await candidateIds(supabase, cabinetId);
  if (!ids.length) return { items: [] as InboxItem[], dossiers: 0, byId };
  const { rows } = await getDashboardSummary(supabase, cabinetId, { ids });
  const flags = await pieceFlags(supabase, ids);
  const detailed = await Promise.all(
    rows.slice(0, EXACT_CAP).map(async (r) => {
      const f = flags.get(r.id)!;
      if (r.done || (f.reading > 0 && f.unreadable === 0)) return coarseInfo(r, f);
      const e = await getDossierActions(supabase, r.id, { reconcile: false, cabinetId });
      return e ? ({ row: r, situation: e.situation, actions: e.actions } as Info) : coarseInfo(r, f);
    })
  );
  for (const i of detailed) byId.set(i.row.id, i);
  for (const r of rows.slice(EXACT_CAP)) byId.set(r.id, coarseInfo(r, flags.get(r.id)!));
  const withActions = detailed.filter((i) => i.actions.length > 0);
  const items: InboxItem[] = withActions.flatMap((i) => i.actions.map((action) => ({ dossierId: i.row.id, ref: i.row.ref, name: i.row.name, forme: i.row.forme, action })));
  return { items, dossiers: withActions.length, byId };
});
