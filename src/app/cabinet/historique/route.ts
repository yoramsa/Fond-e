import { avec, requireCabinetMember } from "@/lib/auth/guards";
import { chargerDossiers } from "@/lib/dossiers";
import { isUuid } from "@/lib/engine/documents";
import { raconterSuivi, relever, type SuiteHistorique } from "@/lib/historique";
import { lireHistorique } from "@/lib/repertoire";
import { createClient } from "@/lib/supabase/server";

const GENRES = ["client", "societe", "dossier"] as const;
/** Faits lus à la fois : assez pour réunir des journées entières. */
const FAITS = 120;

/** L'historique d'une fiche, demandé seulement quand il arrive à l'écran. La base ne rend que celui du cabinet. */
export async function GET(request: Request) {
  const parametres = new URL(request.url).searchParams;
  const genre = GENRES.find((connu) => connu === parametres.get("genre"));
  const id = parametres.get("id") ?? "";
  if (!genre || !isUuid(id)) return new Response("Demande invalide.", { status: 400 });
  const supabase = await createClient();
  const [, { faits, suite }] = await avec(requireCabinetMember(), lireHistorique(supabase, { genre, id }, parametres.get("avant") ?? undefined, FAITS));
  // Ces dossiers sont ceux du cabinet : la base n'a rendu que leurs faits.
  const dossiers = await chargerDossiers(supabase, [...new Set(faits.filter(({ type }) => type === "document_depose").map(({ dossier_id }) => dossier_id))]);
  const reperes = new Map([...dossiers.values()].flatMap((dossier) => [...relever(dossier)]));
  return Response.json({ faits: raconterSuivi(faits, reperes), suite } satisfies SuiteHistorique, { headers: { "Cache-Control": "private, no-store" } });
}
