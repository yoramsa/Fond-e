/**
 * Publie la version des règles modifiées : npm run regles -- "motif du changement"
 * Refuse si une règle a changé sans que son numéro de version ait été augmenté.
 */
import { writeFileSync } from "node:fs";
import { empreinte, REGISTRE, sha, VERSIONS, type VersionPubliee } from "../src/lib/engine/regles";

const motif = process.argv[2]?.trim();
if (!motif) throw new Error('Indiquez le motif : npm run regles -- "motif du changement"');

const verrou: Record<string, VersionPubliee[]> = {};
const refus: string[] = [];
let publiees = 0;

for (const regle of REGISTRE) {
  const historique = VERSIONS[regle.id] ?? [];
  const derniere = historique.at(-1);
  const actuelle = { empreinte: empreinte(regle), code: sha(regle.code ?? "") };
  const inchangee =
    derniere && derniere.empreinte === actuelle.empreinte && derniere.code === actuelle.code;
  if (inchangee) {
    verrou[regle.id] = historique;
  } else if (derniere && regle.version <= derniere.version) {
    refus.push(`${regle.id} : passez à la version ${derniere.version + 1}`);
  } else {
    const date = new Date().toISOString().slice(0, 10);
    verrou[regle.id] = [...historique, { version: regle.version, date, motif, ...actuelle }];
    publiees += 1;
  }
}

if (refus.length > 0) {
  console.error(`Règles modifiées sans nouvelle version :\n${refus.join("\n")}`);
  process.exit(1);
}
writeFileSync("src/lib/engine/regles/verrou.json", `${JSON.stringify(verrou, null, 2)}\n`);
console.log(`${publiees} règle(s) publiée(s) sur ${REGISTRE.length}.`);
