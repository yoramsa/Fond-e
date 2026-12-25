/**
 * Met à disposition du navigateur l'afficheur de PDF, copié de la version installée. Il est servi
 * tel quel, par notre propre serveur, et chargé seulement quand une personne ouvre un document.
 */
import fs from "node:fs";
import path from "node:path";

const SOURCE = path.join(process.cwd(), "node_modules/pdfjs-dist");
const CIBLE = path.join(process.cwd(), "public/visionneuse");

fs.rmSync(CIBLE, { recursive: true, force: true });
fs.mkdirSync(CIBLE, { recursive: true });
for (const fichier of ["pdf.min.mjs", "pdf.worker.min.mjs"]) {
  fs.copyFileSync(path.join(SOURCE, "legacy/build", fichier), path.join(CIBLE, fichier));
}
for (const dossier of ["cmaps", "standard_fonts", "wasm"]) {
  fs.cpSync(path.join(SOURCE, dossier), path.join(CIBLE, dossier), { recursive: true });
}
