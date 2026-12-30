import { clientAnonyme } from "@/lib/supabase/anonyme";

export const dynamic = "force-dynamic";

/** Pour une surveillance extérieure : le site et la base répondent-ils ? Rien d'autre n'est dit. */
export async function GET() {
  const { error } = await clientAnonyme().rpc("lire_invitation", { p_jeton: "surveillance" });
  if (error) console.error("[santé] la base ne répond pas", error.code);
  return Response.json({ etat: error ? "panne" : "ok" }, { status: error ? 503 : 200, headers: { "Cache-Control": "no-store" } });
}
