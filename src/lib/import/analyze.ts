import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { readDocument } from "./readDocument";
import { detectRealType } from "./detectType";
import { classifyPiece } from "./classify";

export type DocState = {
  id: string;
  name: string;
  state: "en_attente" | "en_cours" | "lu" | "illisible";
  method?: string | null;
  confidence?: number | null;
  ms?: number | null;
  reason?: string | null;
};

const METHOD_LABEL: Record<string, string> = {
  texte_natif: "Word / Excel",
  pdf_texte: "PDF (texte)",
  ocr_pdf: "PDF scanné (OCR)",
  ocr_image: "Photo / scan (OCR)",
};
export const methodLabel = (m?: string | null) => (m ? METHOD_LABEL[m] ?? m : "");

/** Une lecture réservée depuis plus longtemps que cela est considérée comme interrompue. */
export const CLAIM_TTL_MS = 3 * 60_000;
/** Une seule lecture ne dure jamais plus longtemps : au-delà, le document est signalé illisible. */
export const READ_TIMEOUT_MS = 45_000;
const CLAIM = "ocr_non_disponible";
const STALE_REASON = "Lecture interrompue (délai dépassé). Remplacez le document ou écartez-le.";

type ExtractRow = { extraction_method: string; confidence: number | null; unreadable: boolean; duration_ms: number | null; created_at: string; extracted_text: string | null };

/**
 * État de lecture d'un document, d'après ses seules données persistées :
 *  - aucune ligne de lecture : en attente ;
 *  - ligne de réservation récente : lecture en cours (par un autre processus ou une autre page) ;
 *  - ligne de réservation ancienne : lecture interrompue, donc illisible (une seule tentative automatique) ;
 *  - sinon le résultat enregistré.
 */
export function readState(ex: ExtractRow | undefined, pieceStatus: string, ocrRequired: boolean, now = Date.now()): Pick<DocState, "state" | "reason"> {
  if (!ex) return { state: ocrRequired ? "en_attente" : "lu" };
  const isClaim = ex.extraction_method === CLAIM && !ex.unreadable && ex.extracted_text === null;
  if (isClaim) return now - new Date(ex.created_at).getTime() > CLAIM_TTL_MS ? { state: "illisible", reason: STALE_REASON } : { state: "en_cours" };
  if (ex.unreadable || pieceStatus === "illisible") return { state: "illisible" };
  return { state: "lu" };
}

/** État de lecture de chaque document du dossier (hors doublons et fichiers refusés). */
export async function documentStates(supabase: SupabaseClient, dossierId: string): Promise<DocState[]> {
  const { data } = await supabase
    .from("pieces")
    .select("id, original_filename, kind, status, ocr_requis, quarantine_reason, created_at, document_text_extracts(extraction_method, confidence, unreadable, duration_ms, created_at, extracted_text)")
    .eq("dossier_id", dossierId)
    .not("status", "in", "(quarantaine,doublon,manquante)")
    .neq("kind", "projet_statuts")
    .order("created_at");
  return (data ?? []).map((p) => {
    const raw = p.document_text_extracts as unknown;
    const ex = (Array.isArray(raw) ? raw[0] : raw) as ExtractRow | undefined;
    const r = readState(ex, p.status, Boolean(p.ocr_requis));
    return {
      id: p.id,
      name: p.original_filename ?? p.kind,
      ...r,
      reason: r.reason ?? (r.state === "illisible" ? p.quarantine_reason ?? null : null),
      method: ex?.extraction_method === CLAIM ? null : ex?.extraction_method ?? null,
      confidence: ex?.confidence ?? null,
      ms: ex?.duration_ms ?? null,
    };
  });
}

export const isReading = (s: DocState) => s.state === "en_attente" || s.state === "en_cours";

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("lecture trop longue")), ms);
    p.then(
      (v) => {
        clearTimeout(t);
        resolve(v);
      },
      (e) => {
        clearTimeout(t);
        reject(e);
      }
    );
  });
}

/** Libère les réservations abandonnées : le document passe en « illisible », sans nouvelle tentative automatique. */
async function releaseStale(supabase: SupabaseClient, dossierId: string) {
  const { data } = await supabase
    .from("pieces")
    .select("id, document_text_extracts(extraction_method, unreadable, created_at, extracted_text)")
    .eq("dossier_id", dossierId)
    .eq("ocr_requis", true);
  for (const p of data ?? []) {
    const raw = p.document_text_extracts as unknown;
    const ex = (Array.isArray(raw) ? raw[0] : raw) as ExtractRow | undefined;
    if (!ex || ex.extraction_method !== CLAIM || ex.unreadable || ex.extracted_text !== null) continue;
    if (Date.now() - new Date(ex.created_at).getTime() <= CLAIM_TTL_MS) continue;
    await supabase.from("document_text_extracts").update({ unreadable: true }).eq("piece_id", p.id).eq("extraction_method", CLAIM).eq("unreadable", false);
    await supabase.from("pieces").update({ status: "illisible", quarantine_reason: STALE_REASON }).eq("id", p.id);
  }
}

/**
 * Lit les PDF et images en attente, un par un, jusqu'à épuisement du temps
 * imparti. Chaque lecture est réservée avant de commencer (clé primaire sur la
 * pièce) : deux onglets ou le traitement de fond ne lisent jamais deux fois le
 * même document, et un document qui fait planter la lecture n'est jamais repris
 * en boucle. Un document lu est reclassé d'après son contenu réel ; un document
 * illisible est signalé, jamais deviné.
 */
export async function analyzePending(supabase: SupabaseClient, dossierId: string, budgetMs = 25_000): Promise<{ done: number; remaining: number }> {
  const started = Date.now();
  let done = 0;
  await releaseStale(supabase, dossierId);
  const { data: associes } = await supabase.from("associes").select("position").eq("dossier_id", dossierId);
  const sole = associes && associes.length === 1 ? associes[0].position : null;
  const tried = new Set<string>();

  for (;;) {
    const states = await documentStates(supabase, dossierId);
    const waiting = states.filter((s) => s.state === "en_attente" && !tried.has(s.id));
    const open = states.filter(isReading).length;
    if (!waiting.length || Date.now() - started > budgetMs) return { done, remaining: open };

    const target = waiting[0];
    tried.add(target.id);
    const { error: claimError } = await supabase.from("document_text_extracts").insert({ piece_id: target.id, extracted_text: null, extraction_method: CLAIM, unreadable: false });
    if (claimError) continue;

    const { data: piece } = await supabase.from("pieces").select("id, storage_path, original_filename").eq("id", target.id).single();
    let result: Awaited<ReturnType<typeof readDocument>> = null;
    let failure: string | null = null;
    const t0 = Date.now();
    try {
      const { data: file, error } = await supabase.storage.from("pieces").download(piece!.storage_path);
      if (error || !file) throw new Error("fichier introuvable dans le stockage");
      const buffer = Buffer.from(await file.arrayBuffer());
      result = await withTimeout(readDocument(buffer, detectRealType(buffer)), READ_TIMEOUT_MS);
    } catch (err) {
      failure = err instanceof Error ? err.message : "erreur inconnue";
    }

    const unreadable = !result || result.unreadable;
    await supabase
      .from("document_text_extracts")
      .update({
        extracted_text: unreadable ? null : result?.text ?? null,
        extraction_method: result?.method ?? "ocr_image",
        confidence: result?.confidence ?? null,
        unreadable,
        duration_ms: result?.ms ?? Date.now() - t0,
      })
      .eq("piece_id", target.id);

    if (unreadable) {
      await supabase
        .from("pieces")
        .update({ status: "illisible", quarantine_reason: failure ? `Lecture impossible : ${failure}.` : result?.reason ?? "Document illisible." })
        .eq("id", target.id);
    } else {
      const c = classifyPiece({ filename: piece!.original_filename ?? "", extractedText: result!.text, realType: "pdf" });
      const kind = c.kind === "identite" && sole !== null ? `identite_associe_${sole}` : c.kind;
      await supabase
        .from("pieces")
        .update({ kind, status: c.kind !== "a_classer" && c.confidence >= 0.5 ? "recue" : "a_classer", classification_confidence: c.confidence })
        .eq("id", target.id);
    }
    done++;
  }
}
