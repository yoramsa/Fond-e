import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { mergeProposals, type PieceText } from "./fields";

/** Propositions tirées des pièces reçues dont le texte est lisible (Word, Excel). */
export async function loadProposals(supabase: SupabaseClient, dossierId: string) {
  const { data } = await supabase
    .from("pieces")
    .select("id, kind, original_filename, document_text_extracts(extracted_text)")
    .eq("dossier_id", dossierId)
    .eq("status", "recue");
  const pieces: PieceText[] = [];
  for (const p of data ?? []) {
    // Une pièce a au plus un extrait : Supabase le renvoie alors comme objet, pas comme liste.
    const raw = p.document_text_extracts as unknown;
    const extracts = (Array.isArray(raw) ? raw : raw ? [raw] : []) as { extracted_text: string | null }[];
    const text = extracts.map((e) => e.extracted_text ?? "").join("\n");
    if (text.trim()) pieces.push({ id: p.id, kind: p.kind, name: p.original_filename ?? p.kind, text });
  }
  return mergeProposals(pieces);
}
