// Ce que partagent les suites. Elles ne connaissent que l'adresse donnée par lancer.mjs, et
// refusent toute adresse qui ne serait pas cette machine.
const fs = require("node:fs");
const path = require("node:path");

function locale(nom) {
  const adresse = process.env[nom];
  if (!adresse) throw new Error("Lancez les essais avec : node essais/lancer.mjs");
  if (!["127.0.0.1", "localhost"].includes(new URL(adresse).hostname)) {
    throw new Error(`Essais refusés : ${nom} ne désigne pas la machine locale.`);
  }
  return adresse;
}

const DIR = path.join(__dirname, "..", "test-results");
fs.mkdirSync(DIR, { recursive: true });

module.exports = {
  BASE: locale("ESSAIS_APPLICATION"),
  url: locale("NEXT_PUBLIC_SUPABASE_URL"),
  key: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  CLE: process.env.LEGALGO_SIGNATURE,
  pw: process.env.ESSAIS_MOT_DE_PASSE,
  /** Dossier semé dans le cabinet Alpha, pour vérifier qu'un autre cabinet ne l'ouvre pas. */
  dossierAlpha: process.env.ESSAIS_DOSSIER_ALPHA,
  mode: process.env.MODE,
  DIR,
  piece: (nom) => path.join(__dirname, "pieces", nom),
  // Sans proxy : le navigateur des essais ne peut joindre que cette machine.
  navigateur: { args: ["--no-proxy-server"] },
};
