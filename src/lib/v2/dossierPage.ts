import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getDashboardSummary } from "@/lib/workflow/dashboard";
import type { DossierRow } from "@/lib/workflow/view";

export const PAGE_SIZE = 25;
const CAP = 200;
export type StateFilter = "tous" | "en_cours" | "termines";

const clean = (q: string) => q.replace(/[%,()*\\]/g, " ").trim().slice(0, 80);

export async function searchDossierIds(supabase: SupabaseClient, cabinetId: string, q: string) {
  let query = supabase.from("dossiers").select("id", { count: "exact" }).eq("cabinet_id", cabinetId).not("submitted_at", "is", null).order("created_at", { ascending: false }).limit(CAP);
  const term = clean(q);
  if (term) query = query.or(`societe_nom.ilike.%${term}%,ref.ilike.%${term}%,client_email.ilike.%${term}%`);
  const { data, count } = await query;
  return { ids: (data ?? []).map((d) => d.id as string), total: count ?? 0 };
}

export async function getDossierPage(supabase: SupabaseClient, cabinetId: string, o: { q: string; state: StateFilter; page: number }) {
  const { ids, total } = await searchDossierIds(supabase, cabinetId, o.q);
  if (ids.length === 0) return { rows: [] as DossierRow[], total: 0, pages: 1, capped: false };
  if (o.state === "tous") {
    const slice = ids.slice((o.page - 1) * PAGE_SIZE, o.page * PAGE_SIZE);
    const { rows } = slice.length ? await getDashboardSummary(supabase, cabinetId, { ids: slice }) : { rows: [] };
    return { rows, total, pages: Math.max(1, Math.ceil(Math.min(total, CAP) / PAGE_SIZE)), capped: total > CAP };
  }
  const { rows } = await getDashboardSummary(supabase, cabinetId, { ids });
  const filtered = rows.filter((r) => (o.state === "termines" ? r.done : !r.done));
  return { rows: filtered.slice((o.page - 1) * PAGE_SIZE, o.page * PAGE_SIZE), total: filtered.length, pages: Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)), capped: total > CAP };
}

export const needsAttention = (r: DossierRow) => !r.done && (r.next !== null || r.missingPieces > 0 || r.blockingRules > 0);
