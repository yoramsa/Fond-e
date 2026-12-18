import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { processImport, type ImportBatchResult } from "./processImport";
import { reconcile } from "../workflow/engine";

export type DepotFile = { path: string; name: string };

export const UPLOAD_LIMITS = { files: 50, fileBytes: 25 * 1024 * 1024, totalBytes: 150 * 1024 * 1024 } as const;

export async function cabinetContext(supabase: SupabaseClient) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Session expirée : reconnectez-vous.");
  const { data: membership } = await supabase
    .from("cabinet_members")
    .select("cabinet_id, role, cabinets(is_demo)")
    .eq("user_id", user.id)
    .eq("active", true)
    .maybeSingle();
  if (!membership) throw new Error("Aucun cabinet associé à ce compte.");
  const cab = membership.cabinets as unknown as { is_demo: boolean } | { is_demo: boolean }[] | null;
  const isDemo = Boolean(Array.isArray(cab) ? cab[0]?.is_demo : cab?.is_demo);
  return { userId: user.id, cabinetId: membership.cabinet_id as string, isDemo, isAdmin: membership.role === "admin" };
}

export function depotPrefix(cabinetId: string, dossierId: string) {
  return `${cabinetId}/${dossierId}/_depot/`;
}

/**
 * Les fichiers ont été envoyés par le navigateur directement dans la zone de
 * transit privée : on les relit côté serveur, on applique les contrôles
 * habituels (type réel, taille, ZIP, quarantaine), puis on vide la zone.
 */
export async function processDepot(supabase: SupabaseClient, dossierId: string, files: DepotFile[]): Promise<ImportBatchResult> {
  const { userId, cabinetId } = await cabinetContext(supabase);
  const prefix = depotPrefix(cabinetId, dossierId);
  const safe = files.filter((f) => f.path.startsWith(prefix) && !f.path.includes("..")).slice(0, UPLOAD_LIMITS.files);
  try {
    const inputs = await Promise.all(
      safe.map(async (f) => {
        const { data, error } = await supabase.storage.from("pieces").download(f.path);
        if (error || !data) throw new Error(`Fichier « ${f.name} » introuvable après l'envoi.`);
        return { filename: f.name.slice(0, 200), buffer: Buffer.from(await data.arrayBuffer()) };
      })
    );
    const result = await processImport(supabase, { dossierId, cabinetId, actorId: userId, files: inputs, source: "upload_direct" });
    await reconcile(supabase, dossierId);
    return result;
  } finally {
    if (safe.length) await supabase.storage.from("pieces").remove(safe.map((f) => f.path));
  }
}

const DEMO_MARK = "demonstration legalgo";

/** Un dossier dont tous les documents lisibles portent la mention de démonstration est classé « démonstration ». */
export async function markDemoIfFictitious(supabase: SupabaseClient, dossierId: string) {
  const { data } = await supabase.from("pieces").select("id, document_text_extracts(extracted_text)").eq("dossier_id", dossierId).eq("status", "recue");
  const texts = (data ?? [])
    .map((p) => {
      const raw = p.document_text_extracts as unknown;
      const list = (Array.isArray(raw) ? raw : raw ? [raw] : []) as { extracted_text: string | null }[];
      return list.map((e) => e.extracted_text ?? "").join(" ");
    })
    .filter((t) => t.trim());
  const fold = (s: string) => s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  if (texts.length && texts.every((t) => fold(t).includes(DEMO_MARK))) {
    await supabase.from("dossiers").update({ is_demo: true }).eq("id", dossierId);
  }
}
