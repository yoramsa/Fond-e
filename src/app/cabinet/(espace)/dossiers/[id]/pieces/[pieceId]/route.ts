import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET(request: Request, { params }: { params: Promise<{ id: string; pieceId: string }> }) {
  const { id, pieceId } = await params;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return new NextResponse("Non authentifié.", { status: 401 });

  const { data: piece } = await supabase.from("pieces").select("storage_path, original_filename").eq("id", pieceId).eq("dossier_id", id).maybeSingle();
  if (!piece?.storage_path) return new NextResponse("Document introuvable.", { status: 404 });

  const { data, error } = await supabase.storage.from("pieces").createSignedUrl(piece.storage_path, 60, new URL(request.url).searchParams.get("inline") ? undefined : { download: piece.original_filename ?? true });
  if (error || !data) return new NextResponse("Document indisponible.", { status: 403 });

  await createAdminClient().from("piece_access_log").insert({ piece_id: pieceId, accessed_by: user.id, action: "lecture" });
  return NextResponse.redirect(data.signedUrl);
}
