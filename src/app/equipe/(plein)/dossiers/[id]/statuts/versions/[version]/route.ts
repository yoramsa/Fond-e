import { requireEquipe } from "@/lib/auth/guards";
import { isUuid } from "@/lib/engine/documents";

/** Le texte d'une version gardée, mot pour mot. Réservé à l'équipe. */
export async function GET(_: Request, { params }: { params: Promise<{ id: string; version: string }> }) {
  const { id, version } = await params;
  const { supabase } = await requireEquipe();
  if (!isUuid(id) || !isUuid(version)) return new Response("Demande invalide.", { status: 400 });
  const { data } = await supabase.from("versions_textes").select("texte").eq("id", version).eq("dossier_id", id).maybeSingle<{ texte: string }>();
  if (!data) return new Response("Version introuvable.", { status: 404 });
  return new Response(data.texte, { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
