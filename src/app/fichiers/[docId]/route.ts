import { NextResponse } from "next/server";
import { avec, portee, requireIntervenant } from "@/lib/auth/guards";
import { isUuid } from "@/lib/engine/documents";
import { createClient } from "@/lib/supabase/server";

async function lireFichier(id: string) {
  if (!isUuid(id)) return null;
  const { data } = await (await createClient()).from("documents").select("cabinet_id, storage_path, original_filename").eq("id", id).maybeSingle();
  return data;
}

/**
 * Ouvre un fichier privé dans le navigateur, par un lien valable une minute. La base ne
 * rend que les documents du cabinet de la personne, ou tous à l'équipe. Le lien
 * « #page=2 » demandé par l'appelant est conservé par la redirection. Avec « ?telecharger », le
 * fichier est enregistré au lieu d'être ouvert.
 */
export async function GET(request: Request, { params }: { params: Promise<{ docId: string }> }) {
  const { docId } = await params;
  const [personne, document] = await avec(requireIntervenant(), lireFichier(docId));
  // Un membre de cabinet qui supervise aussi la plateforme n'ouvre que les fichiers de son cabinet.
  const cabinetId = portee(personne);
  if (!document || (cabinetId && document.cabinet_id !== cabinetId)) return new NextResponse("Document introuvable.", { status: 404 });

  const { data } = await personne.supabase.storage.from("documents").createSignedUrl(
    document.storage_path,
    60,
    new URL(request.url).searchParams.has("telecharger") ? { download: document.original_filename } : undefined
  );
  if (!data) return new NextResponse("Ouverture impossible. Réessayez.", { status: 502 });
  return NextResponse.redirect(data.signedUrl, { headers: { "Cache-Control": "no-store" } });
}
