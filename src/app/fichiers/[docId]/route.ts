import { NextResponse } from "next/server";
import { portee, requireIntervenant } from "@/lib/auth/guards";
import { isUuid } from "@/lib/engine/documents";

/**
 * Ouvre un fichier privé dans le navigateur, par un lien valable une minute. La base ne
 * rend que les documents du cabinet de la personne, ou tous à l'équipe. Le lien
 * « #page=2 » demandé par l'appelant est conservé par la redirection. Avec « ?telecharger », le
 * fichier est enregistré au lieu d'être ouvert.
 */
export async function GET(request: Request, { params }: { params: Promise<{ docId: string }> }) {
  const { docId } = await params;
  const personne = await requireIntervenant();
  const { supabase } = personne;
  const introuvable = () => new NextResponse("Document introuvable.", { status: 404 });
  if (!isUuid(docId)) return introuvable();

  // Un membre de cabinet qui supervise aussi la plateforme n'ouvre que les fichiers de son cabinet.
  const cabinetId = portee(personne);
  const lecture = supabase.from("documents").select("storage_path, original_filename").eq("id", docId);
  const { data: document } = await (cabinetId ? lecture.eq("cabinet_id", cabinetId) : lecture).maybeSingle();
  if (!document) return introuvable();

  const { data } = await supabase.storage.from("documents").createSignedUrl(
    document.storage_path,
    60,
    new URL(request.url).searchParams.has("telecharger") ? { download: document.original_filename } : undefined
  );
  if (!data) return new NextResponse("Ouverture impossible. Réessayez.", { status: 502 });
  return NextResponse.redirect(data.signedUrl, { headers: { "Cache-Control": "no-store" } });
}
