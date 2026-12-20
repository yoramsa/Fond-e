import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { getDashboardSummary } from "@/lib/workflow/dashboard";
import { infosFor, type Info } from "./inbox";

export const PAGE_SIZE = 25;
const CAP = 200;
export type StateFilter = "tous" | "a_traiter" | "analyse" | "attente" | "finalises";

const clean = (q: string) => q.replace(/[%,()*\\]/g, " ").trim().slice(0, 80);

export async function searchDossierIds(supabase: SupabaseClient, cabinetId: string, q: string) {
  let query = supabase.from("dossiers").select("id", { count: "exact" }).eq("cabinet_id", cabinetId).not("submitted_at", "is", null).order("created_at", { ascending: false }).limit(CAP);
  const term = clean(q);
  if (term) query = query.or(`societe_nom.ilike.%${term}%,ref.ilike.%${term}%,client_email.ilike.%${term}%`);
  const { data, count } = await query;
  return { ids: (data ?? []).map((d) => d.id as string), total: count ?? 0 };
}

export const STATE_LABELS: Record<StateFilter, string> = { tous: "Tous", a_traiter: "À traiter", analyse: "En analyse", attente: "En attente", finalises: "Finalisés" };

export async function getDossierPage(supabase: SupabaseClient, cabinetId: string, o: { q: string; state: StateFilter; page: number }) {
  const { ids, total } = await searchDossierIds(supabase, cabinetId, o.q);
  const counts: Record<StateFilter, number> = { tous: 0, a_traiter: 0, analyse: 0, attente: 0, finalises: 0 };
  if (ids.length === 0) return { infos: [] as Info[], total: 0, pages: 1, capped: false, counts };
  const { rows } = await getDashboardSummary(supabase, cabinetId, { ids });
  const order = new Map(ids.map((id, i) => [id, i]));
  rows.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  const all = await infosFor(supabase, cabinetId, rows);
  const bucket = (i: Info): StateFilter => (i.situation.state === "action" ? "a_traiter" : i.situation.state === "analyse" ? "analyse" : i.situation.state === "termine" ? "finalises" : "attente");
  counts.tous = all.length;
  for (const i of all) counts[bucket(i)]++;
  const filtered = o.state === "tous" ? all : all.filter((i) => bucket(i) === o.state);
  return { infos: filtered.slice((o.page - 1) * PAGE_SIZE, o.page * PAGE_SIZE), total: filtered.length, pages: Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)), capped: total > CAP, counts };
}
