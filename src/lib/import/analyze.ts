import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readDocument } from "./readDocument";
import { detectRealType } from "./detectType";
import { classifyPiece } from "./classify";

export type DocState = {
  id: string;
  name: string;
  state: "en_attente" | "lu" | "illisible";
  method?: string | null;
  confidence?: number | null;
  ms?: number | null;
};

const METHOD_LABEL: Record<string, string> = {
  texte_natif: "Word / Excel",
  pdf_texte: "PDF (texte)",
  ocr_pdf: "PDF scanné (OCR)",
  ocr_image: "Photo / scan (OCR)",
};
export const methodLabel = (m?: string | null) => (m ? METHOD_LABEL[m] ?? m : "");

/** État de lecture de chaque document du dossier (hors doublons et fichiers refusés). */
export async function documentStates(supabase: SupabaseClient, dossierId: string): Promise<DocState[]> {
  const { data } = await supabase
    .from("pieces")
    .select("id, original_filename, kind, status, ocr_requis, created_at, document_text_extracts(extraction_method, confidence, unreadable, duration_ms)")
    .eq("dossier_id", dossierId)
    .not("status", "in", "(quarantaine,doublon,manquante)")
    .neq("kind", "projet_statuts")
    .order("created_at");
  return (data ?? []).map((p) => {
    const raw = p.document_text_extracts as unknown;
    const ex = (Array.isArray(raw) ? raw[0] : raw) as { extraction_method: string; confidence: number | null; unreadable: boolean; duration_ms: number | null } | undefined;
    return {
      id: p.id,
      name: p.original_filename ?? p.kind,
      state: !ex ? (p.ocr_requis ? "en_attente" : "lu") : ex.unreadable || p.status === "illisible" ? "illisible" : "lu",
      method: ex?.extraction_method ?? null,
      confidence: ex?.confidence ?? null,
      ms: ex?.duration_ms ?? null,
    };
  });
}

/**
 * Lit les PDF et images en attente, un par un, jusqu'à épuisement du temps
 * imparti. Chaque document lu est reclassé d'après son contenu réel ; un
 * document illisible est signalé, jamais deviné.
 */
export async function analyzePending(supabase: SupabaseClient, dossierId: string, budgetMs = 25_000): Promise<{ done: number; remaining: number }> {
  const started = Date.now();
  let done = 0;
  const { data: associes } = await supabase.from("associes").select("position").eq("dossier_id", dossierId);
  const sole = associes && associes.length === 1 ? associes[0].position : null;

  for (;;) {
    const states = await documentStates(supabase, dossierId);
    const pending = states.filter((s) => s.state === "en_attente");
    if (!pending.length || Date.now() - started > budgetMs) return { done, remaining: pending.length };

    const { data: piece } = await supabase.from("pieces").select("id, storage_path, original_filename").eq("id", pending[0].id).single();
    let result: Awaited<ReturnType<typeof readDocument>> = null;
    let failure: string | null = null;
    try {
      const { data: file, error } = await supabase.storage.from("pieces").download(piece!.storage_path);
      if (error || !file) throw new Error("fichier introuvable dans le stockage");
      const buffer = Buffer.from(await file.arrayBuffer());
      result = await readDocument(buffer, detectRealType(buffer));
    } catch (err) {
      failure = err instanceof Error ? err.message : "erreur inconnue";
    }

    const unreadable = !result || result.unreadable;
    await supabase.from("document_text_extracts").insert({
      piece_id: pending[0].id,
      extracted_text: unreadable ? null : result?.text ?? null,
      extraction_method: result?.method ?? "ocr_image",
      confidence: result?.confidence ?? null,
      unreadable,
      duration_ms: result?.ms ?? null,
    });

    if (unreadable) {
      await supabase
        .from("pieces")
        .update({
          status: "illisible",
          quarantine_reason: failure ? `Lecture impossible : ${failure}.` : result?.reason ?? "Document illisible.",
        })
        .eq("id", pending[0].id);
    } else {
      const c = classifyPiece({ filename: piece!.original_filename ?? "", extractedText: result!.text, realType: "pdf" });
      const kind = c.kind === "identite" && sole !== null ? `identite_associe_${sole}` : c.kind;
      await supabase
        .from("pieces")
        .update({ kind, status: c.kind !== "a_classer" && c.confidence >= 0.5 ? "recue" : "a_classer", classification_confidence: c.confidence })
        .eq("id", pending[0].id);
    }
    done++;
  }
}
