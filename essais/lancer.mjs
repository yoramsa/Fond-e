// Lance les essais sur une base locale jetable et supprime tout ce qu'ils créent, même en cas
// d'échec ou d'interruption. Ne touche jamais au projet en ligne. Voir docs/essais.md.
//
//   node essais/lancer.mjs                    tout, après construction de l'application
//   node essais/lancer.mjs roles interface    seulement ces suites
//   SANS_CONSTRUIRE=1 node essais/lancer.mjs  réutilise la dernière construction des essais
import { execFileSync, spawn } from "node:child_process";
import { randomBytes } from "node:crypto";
import { closeSync, mkdirSync, openSync, readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { exigerLocale, nettoyer, preparerComptes, semer, SIGNATURE, sql } from "./base.mjs";

const RACINE = fileURLToPath(new URL("..", import.meta.url));
const SORTIES = `${RACINE}test-results`;
const APPLICATION = "http://localhost:3100";
// Les suites d'une même vague tournent ensemble ; elles n'utilisent pas les mêmes cabinets.
const VAGUES = [
  [["scenario-sasu", "ordinateur"], ["scenario-sasu", "iPhone"], ["journal"]],
  [["moteur", "ordinateur"], ["moteur", "iPhone"], ["roles"], ["greffe"]],
  [
    ["interface", "ordinateur"],
    ["interface", "iPhone"],
  ],
  [
    ["repertoire", "ordinateur"],
    ["repertoire", "iPhone"],
  ],
  [["securite"]],
  [["isolement"]],
  // Seule : elle met les envois en service et déplace l'horloge de la base.
  [["communications"]],
  [["resend"]],
  [["courrier-ecran"]],
  [["code-client"]],
  [["comptes"]],
  [["second-code"]],
  [["volume"]],
  [["scenario-sasu", "courriels"]],
  [["mot-de-passe", "iPhone"]],
  [["restauration"]],
];

const enfants = new Set();
let interrompu = false;

function lancer(commande, arguments_, env, journal) {
  const sortie = openSync(`${SORTIES}/${journal}.log`, "w");
  const enfant = spawn(commande, arguments_, { cwd: RACINE, env, stdio: ["ignore", sortie, sortie] });
  closeSync(sortie);
  enfants.add(enfant);
  const fin = new Promise((resolve) => {
    enfant.on("error", () => resolve(1));
    enfant.on("exit", (code) => resolve(code ?? 1));
  }).finally(() => enfants.delete(enfant));
  return { fin };
}

function baseLocale() {
  const etat = JSON.parse(
    execFileSync("npx", ["--yes", "supabase@3.8.0", "status", "-o", "json"], {
      cwd: RACINE,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      env: { ...process.env, DO_NOT_TRACK: "1" },
    }),
  );
  return { url: exigerLocale(etat.API_URL), cle: etat.PUBLISHABLE_KEY };
}

/** Le navigateur garde l'adresse reçue à la construction : une construction ordinaire, faite depuis, n'en a pas ou en a une autre. */
function exigerConstructionLocale(url) {
  const dossier = `${RACINE}.next/static`;
  const scripts = readdirSync(dossier, { recursive: true }).filter((nom) => nom.endsWith(".js"));
  if (!scripts.some((nom) => readFileSync(`${dossier}/${nom}`, "utf8").includes(url))) {
    throw new Error("Cette construction n'est pas celle des essais : relancez sans SANS_CONSTRUIRE.");
  }
}

async function attendreApplication(url) {
  for (let essai = 0; essai < 60; essai += 1) {
    const reponse = await fetch(`${APPLICATION}/connexion`).catch(() => null);
    if (reponse?.ok) {
      const politique = reponse.headers.get("content-security-policy") ?? "";
      if (!politique.includes(new URL(url).origin) || politique.includes("supabase.co")) {
        throw new Error("Cette construction ne vise pas la base locale : relancez sans SANS_CONSTRUIRE.");
      }
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error(`L'application des essais n'a pas démarré : voir ${SORTIES}/application.log`);
}

async function executerSuites(env, choix) {
  let echecs = 0;
  for (const vague of VAGUES) {
    const retenues = vague.filter(([nom, mode]) => choix.length === 0 || choix.includes(nom) || choix.includes(`${nom}-${mode}`));
    const resultats = await Promise.all(
      retenues.map(async ([nom, mode]) => {
        const titre = mode ? `${nom}-${mode}` : nom;
        const code = await lancer(
          process.execPath,
          [`essais/suites/${nom}.cjs`],
          { ...env, ...(mode && { MODE: mode }) },
          titre,
        ).fin;
        const lignes = readFileSync(`${SORTIES}/${titre}.log`, "utf8").trim().split("\n");
        const rates = lignes.filter((ligne) => /^(FAIL|FATAL)/.test(ligne));
        const reussis = lignes.filter((ligne) => ligne.startsWith("PASS")).length;
        const correct = code === 0 && rates.length === 0 && reussis > 0;
        console.log(`${correct ? "✓" : "✗"} ${titre} : ${reussis} réussis, ${rates.length} en échec`);
        for (const ligne of rates) console.log(`    ${ligne}`);
        return correct;
      }),
    );
    echecs += resultats.filter((correct) => !correct).length;
    if (interrompu) throw new Error("Essais interrompus.");
  }
  return echecs;
}

mkdirSync(SORTIES, { recursive: true });
const base = baseLocale();
const motDePasse = randomBytes(18).toString("base64url");
// Un nouveau mot de passe à chaque passage : aucun secret à conserver.
await preparerComptes(base, motDePasse);

const arreterEnfants = () => {
  for (const enfant of enfants) enfant.kill("SIGTERM");
};
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) {
  process.on(signal, () => {
    interrompu = true;
    arreterEnfants();
  });
}

let echecs = 1;
try {
  // Restes d'un passage arrêté brutalement (machine éteinte, processus tué).
  await nettoyer(base, motDePasse);
  const { alpha } = await semer(base, motDePasse);
  const env = {
    ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: base.url,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: base.cle,
    LEGALGO_SIGNATURE: SIGNATURE,
    ESSAIS_APPLICATION: APPLICATION,
    ESSAIS_MOT_DE_PASSE: motDePasse,
    ESSAIS_DOSSIER_ALPHA: alpha,
  };
  if (!process.env.SANS_CONSTRUIRE) {
    const code = await lancer("npm", ["run", "build"], env, "construction").fin;
    if (code !== 0) throw new Error(`Construction en échec : voir ${SORTIES}/construction.log`);
  }
  exigerConstructionLocale(base.url);
  if (await fetch(APPLICATION).catch(() => null)) throw new Error(`${APPLICATION} est déjà occupé.`);
  lancer(
    process.execPath,
    ["node_modules/next/dist/bin/next", "start", "-p", new URL(APPLICATION).port],
    env,
    "application",
  );
  await attendreApplication(base.url);
  echecs = await executerSuites(env, process.argv.slice(2));
} catch (erreur) {
  console.error(erreur.message);
} finally {
  arreterEnfants();
  const { dossiers, fichiers } = await nettoyer(base, motDePasse);
  console.log(`Nettoyage : ${dossiers} dossiers et ${fichiers} fichiers supprimés, il n'en reste aucun.`);
  console.log(`Événements conservés dans le journal local : ${sql("select count(*) from public.dossier_events")}.`);
}
process.exit(echecs === 0 ? 0 : 1);
