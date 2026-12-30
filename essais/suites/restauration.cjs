// Exercice de restauration, sur la base locale : une sauvegarde complète est relue dans une base neuve, puis comparée
// table par table. Rien n'est écrit dans la base des essais. Elle passe en dernier : les dossiers des autres suites y sont encore.
const { execFileSync } = require("node:child_process");

const CONTENEUR = "supabase_db_legalgo-essais";

const NEUVE = "exercice_restauration";
const FICHIER = "/tmp/exercice_restauration.dump";
const dans = (...commande) => execFileSync("docker", ["exec", CONTENEUR, ...commande], { encoding: "utf8", maxBuffer: 1 << 26, stdio: ["ignore", "pipe", "pipe"] });
const lire = (base, requete) => dans("psql", "-U", "supabase_admin", "-d", base, "-v", "ON_ERROR_STOP=1", "-qAt", "-c", requete).trim();

const TABLES = `select format('%I.%I', schemaname, tablename) from pg_tables where schemaname in ('public', 'interne')
  or (schemaname = 'auth' and tablename in ('users', 'identities')) or (schemaname = 'storage' and tablename in ('buckets', 'objects')) order by 1`;
const CONTROLES = {
  "règles d'accès": "select count(*) from pg_policies where schemaname in ('public', 'interne', 'storage')",
  "tables cloisonnées": "select count(*) from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname in ('public', 'interne') and relrowsecurity",
  "fonctions et leurs droits": "select md5(string_agg(p.oid::regprocedure::text || md5(prosrc) || coalesce((select string_agg(x::text, ',' order by x::text) from unnest(proacl) x), ''), ',' order by p.oid::regprocedure::text)) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname in ('public', 'interne')",
  "déclencheurs": "select count(*) from pg_trigger t join pg_class c on c.oid = t.tgrelid join pg_namespace n on n.oid = c.relnamespace where not tgisinternal and n.nspname in ('public', 'interne', 'auth')",
  "contraintes": "select count(*) from pg_constraint c join pg_namespace n on n.oid = c.connamespace where n.nspname in ('public', 'interne')",
};

let echecs = 0;
const ok = (nom, vrai, detail = "") => {
  if (!vrai) echecs += 1;
  console.log(`${vrai ? "PASS" : "FAIL"} ${nom}${vrai ? "" : ` -> ${detail}`}`);
};
const jeter = () => {
  dans("psql", "-U", "supabase_admin", "-d", "postgres", "-qc", `drop database if exists ${NEUVE}`);
  dans("rm", "-f", FICHIER);
};

try {
  jeter();
  const debut = Date.now();
  // Les tâches programmées et le réseau appartiennent au serveur, pas aux données.
  dans("pg_dump", "-U", "supabase_admin", "-d", "postgres", "-Fc", "-N", "cron", "-N", "net", "-N", "_realtime", "-N", "realtime", "-N", "supabase_functions", "-f", FICHIER);
  dans("psql", "-U", "supabase_admin", "-d", "postgres", "-qc", `create database ${NEUVE} template template0`);
  let avis = "";
  try {
    dans("pg_restore", "-U", "supabase_admin", "-d", NEUVE, FICHIER);
  } catch (erreur) {
    // Une ligne sur les extensions du serveur n'est pas une perte : les comparaisons ci-dessous tranchent.
    avis = String(erreur.stderr).split("\n").filter((l) => l.includes("ERROR")).join("\n");
  }
  console.log(`Restaurée en ${((Date.now() - debut) / 1000).toFixed(1)} s.${avis ? `\nAvis :\n${avis}` : ""}`);
  const tables = lire("postgres", TABLES).split("\n");
  ok("les mêmes tables", lire(NEUVE, TABLES) === tables.join("\n"));
  const contenu = tables.map((t) => `select '${t}', count(*), md5(coalesce(string_agg(md5(x::text), '' order by md5(x::text)), '')) from ${t} x`).join(" union all ") + " order by 1";
  const [avant, apres] = ["postgres", NEUVE].map((base) => lire(base, contenu).split("\n"));
  const lignes = Object.fromEntries(avant.map((ligne) => ligne.split("|")));
  const pleines = ["public.dossiers", "public.documents", "public.informations", "public.dossier_events", "auth.users", "storage.objects"];
  ok("la base contient de quoi essayer", pleines.every((t) => Number(lignes[t]) > 0), JSON.stringify(pleines.map((t) => [t, lignes[t]])));
  console.log(`  ${pleines.map((t) => `${t} : ${lignes[t]}`).join(", ")}`);
  const ecarts = avant.filter((ligne, i) => ligne !== apres[i]);
  ok(`chaque ligne retrouvée, dans ${tables.length} tables`, ecarts.length === 0, ecarts.join(" ; "));
  for (const [nom, requete] of Object.entries(CONTROLES)) {
    const [a, b] = [lire("postgres", requete), lire(NEUVE, requete)];
    ok(`${nom} : identiques`, a === b, `${a} / ${b}`);
  }
} finally {
  jeter();
}
if (echecs) process.exitCode = 1;
