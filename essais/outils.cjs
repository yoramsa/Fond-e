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

/** Un client semblable existe déjà : les suites emploient souvent le même nom pour des personnes différentes. */
async function autrePersonne(p) {
  const autre = p.getByRole("button", { name: "Non, c'est quelqu'un d'autre" });
  await autre.or(p.locator("input[name=contact]").first()).first().waitFor();
  if (await autre.isVisible()) await autre.click();
}

/** Le vrai parcours du cabinet : le client, le contact, les documents, puis « Confier à Légalgo ». */
async function preparer(p, { nom, email = "client@exemple.fr", societe, contact, fichiers }) {
  await p.waitForSelector("#client_full_name");
  await p.fill("#client_full_name", nom);
  await p.fill("#client_email", email);
  if (societe) await p.fill("#company_name", societe);
  await p.getByRole("button", { name: "Continuer" }).click();
  await autrePersonne(p);
  await p.locator(`input[name=contact][value=${contact}]`).check();
  await p.getByRole("button", { name: "Continuer" }).click();
  await p.getByRole("heading", { name: "Déposez ce que vous avez déjà" }).waitFor();
  if (fichiers) await p.locator("input[type=file]").first().setInputFiles(fichiers);
}

/** La sortie est dans le menu du compte, comme sur un téléphone. */
async function sortir(p) {
  await p.locator('summary[aria-label^="Compte de"]:visible').first().click();
  await p.getByRole("button", { name: "Se déconnecter" }).click();
  await p.waitForURL("**/connexion");
}

module.exports = {
  autrePersonne,
  preparer,
  sortir,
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
