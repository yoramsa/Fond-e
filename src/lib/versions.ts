import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Information } from "@/lib/engine/informations";
import { SANS_OBJET } from "@/lib/engine/informations";

const QUI: Record<Information["origine"], string> = { client: "Le client", cabinet: "Le cabinet", equipe: "L'équipe" };
type Decision = { id: string; code: string; valeur: string; origine: Information["origine"]; le: string };

/** Ce que l'équipe relit d'une décision. Une empreinte ne dit rien : c'est la version correspondante qui est nommée. */
function raconter({ code, valeur, origine }: Decision, numeros: ReadonlyMap<string, string>): string {
  const texte = numeros.get(valeur) ?? "un texte antérieur";
  if (code === "accord_recu_de") return `Accord reçu : ${valeur}`;
  if (code === "statuts_conformes") return "Les statuts signés ont été comparés au texte accepté";
  if (valeur === SANS_OBJET) return code === "statuts_valides" ? `${QUI[origine]} est revenu au provisoire` : "L'envoi à la signature a été annulé";
  if (code === "signature_envoi") return `Envoi à la signature : ${texte}`;
  if (numeros.has(valeur) || /^[0-9a-f]{16}$/.test(valeur)) return origine === "equipe" ? `Accord noté par l'équipe : ${texte}` : `${QUI[origine]} a accepté : ${texte}`;
  return `${QUI[origine]} a répondu. ${valeur}`;
}

/** Les versions des statuts et chaque décision prise dessus, la plus récente d'abord. */
export async function lireVersions(supabase: SupabaseClient, dossierId: string) {
  const [versions, decisions] = await Promise.all([
    supabase.from("versions_textes").select("id, code, numero, empreinte, created_at").eq("dossier_id", dossierId).in("code", ["statuts", "statuts_signes"]).order("created_at", { ascending: false })
      .overrideTypes<{ id: string; code: string; numero: number; empreinte: string; created_at: string }[], { merge: false }>(),
    supabase.from("decisions_textes").select("id, code, valeur, origine, le").eq("dossier_id", dossierId).in("code", ["statuts_valides", "signature_envoi", "statuts_conformes", "accord_recu_de"]).order("le", { ascending: false })
      .overrideTypes<Decision[], { merge: false }>(),
  ]);
  if (versions.error || decisions.error) throw new Error(`Lecture des versions impossible : ${(versions.error ?? decisions.error)!.message}`);
  const titre = ({ code, numero }: { code: string; numero: number }) => (code === "statuts" ? `Projet, version ${numero}` : `Version à signer ${numero}`);
  const numeros = new Map(versions.data.map((version) => [version.empreinte, titre(version).toLowerCase()]));
  return {
    versions: versions.data.map((version) => ({ id: version.id, titre: titre(version), le: version.created_at })),
    decisions: decisions.data.map((decision) => ({ id: decision.id, texte: raconter(decision, numeros), le: decision.le })),
  };
}
