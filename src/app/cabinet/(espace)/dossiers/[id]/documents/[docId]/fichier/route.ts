import { NextResponse } from "next/server";
import { requireCabinetMember } from "@/lib/auth/guards";
import { isUuid } from "@/lib/engine/documents";

/**
 * Ouvre un fichier privé dans le navigateur, par un lien valable une minute. Le
 * lien « #page=2 » demandé par l'appelant est conservé par la redirection.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; docId: string }> }
) {
  const { id, docId } = await params;
  const { supabase, cabinetId } = await requireCabinetMember();
  const introuvable = () => new NextResponse("Document introuvable.", { status: 404 });
  if (!isUuid(id) || !isUuid(docId)) return introuvable();

  const { data: document } = await supabase
    .from("documents")
    .select("storage_path")
    .eq("id", docId)
    .eq("dossier_id", id)
    .eq("cabinet_id", cabinetId)
    .maybeSingle();
  if (!document) return introuvable();

  const { data } = await supabase.storage.from("documents").createSignedUrl(document.storage_path, 60);
  if (!data) return new NextResponse("Ouverture impossible. Réessayez.", { status: 502 });
  return NextResponse.redirect(data.signedUrl, { headers: { "Cache-Control": "no-store" } });
}
