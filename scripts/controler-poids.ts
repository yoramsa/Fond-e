/**
 * Contrôle, à chaque compilation, de ce que chaque fonction embarque. Un moteur
 * dupliqué, un fichier inutile ou un fichier manquant arrête la compilation :
 * rien ne peut être mis en ligne dans cet état.
 */
import fs from "node:fs";
import path from "node:path";

const MO = 1024 * 1024;
const RACINE = process.cwd();
const SORTIE = path.join(RACINE, ".next/server");
const ROUTE_LECTURE = "/api/lecture";
const MAX_LECTURE = 90 * MO;
const MAX_AUTRE = 8 * MO;

/** Le moteur : interdit partout ailleurs que dans la route de lecture. */
const MOTEUR =
  /node_modules\/(@napi-rs|@img|sharp|pdfjs-dist|tesseract\.js|tesseract\.js-core|@tesseract\.js-data|heic-convert|heic-decode|libheif-js|mammoth)\//;
/** Autres systèmes, doublons et fichiers de démonstration : interdits partout. */
const INTERDITS =
  /linux-?x64-?musl|linuxmusl|sharp-wasm32|\.map$|\.min\.mjs$|pdfjs-dist\/(build|web|types|legacy\/web)\/|bmp-js\/test|(^|\/)supabase\/|\.env/;
/** Sans l'un d'eux, la lecture échouerait une fois en ligne. */
const INDISPENSABLES = [
  "node_modules/@napi-rs/canvas-linux-x64-gnu/",
  "node_modules/@img/sharp-linux-x64/",
  "node_modules/@img/sharp-libvips-linux-x64/",
  "node_modules/@tesseract.js-data/fra/4.0.0_best_int/fra.traineddata.gz",
  "node_modules/tesseract.js/src/worker-script/node/index.js",
  "node_modules/tesseract.js-core/tesseract-core.wasm",
  "node_modules/tesseract.js-core/tesseract-core-simd.wasm",
  "node_modules/tesseract.js-core/tesseract-core-relaxedsimd.wasm",
  "node_modules/bmp-js/index.js",
  "node_modules/wasm-feature-detect/",
  "node_modules/regenerator-runtime/",
  "node_modules/is-url/",
  "node_modules/node-fetch/",
  "node_modules/pdfjs-dist/legacy/build/pdf.mjs",
  "node_modules/pdfjs-dist/legacy/build/pdf.worker.mjs",
  "node_modules/pdfjs-dist/cmaps/",
  "node_modules/pdfjs-dist/standard_fonts/",
  "node_modules/pdfjs-dist/wasm/",
  "node_modules/heic-convert/",
  "node_modules/libheif-js/",
  "node_modules/mammoth/",
];

type Fonction = { route: string; fichiers: Map<string, number>; poids: number };

function traces(dossier: string): string[] {
  return fs.readdirSync(dossier, { withFileTypes: true, recursive: true })
    .filter((entree) => entree.isFile() && /\/?(page|route)\.js\.nft\.json$/.test(entree.name))
    .map((entree) => path.join(entree.parentPath, entree.name));
}

function lire(trace: string): Fonction {
  const { files } = JSON.parse(fs.readFileSync(trace, "utf8")) as { files: string[] };
  const fichiers = new Map<string, number>();
  for (const relatif of [...files, path.basename(trace, ".nft.json")]) {
    const chemin = path.resolve(path.dirname(trace), relatif);
    const etat = fs.statSync(chemin, { throwIfNoEntry: false });
    if (etat?.isFile()) fichiers.set(path.relative(RACINE, chemin), etat.size);
  }
  const route = path.relative(path.join(SORTIE, "app"), trace)
    .replace(/\/?(page|route)\.js\.nft\.json$/, "")
    .replace(/\([^)]+\)\/?/g, "")
    .replace(/\/$/, "");
  return { route: `/${route}`, fichiers, poids: [...fichiers.values()].reduce((a, b) => a + b, 0) };
}

const mo = (octets: number) => `${(octets / MO).toFixed(1)} Mo`;
const fonctions = traces(path.join(SORTIE, "app")).map(lire).sort((a, b) => b.poids - a.poids);
const problemes: string[] = [];

for (const { route, fichiers, poids } of fonctions) {
  const lecture = route === ROUTE_LECTURE;
  const max = lecture ? MAX_LECTURE : MAX_AUTRE;
  if (poids > max) problemes.push(`${route} pèse ${mo(poids)}, au-delà de la limite de ${mo(max)}.`);

  const noms = [...fichiers.keys()];
  const interdits = noms.filter((nom) => INTERDITS.test(nom));
  if (interdits.length > 0) {
    problemes.push(`${route} embarque ${interdits.length} fichier(s) inutile(s), dont ${interdits[0]}.`);
  }
  const moteur = noms.filter((nom) => MOTEUR.test(nom));
  if (!lecture && moteur.length > 0) {
    problemes.push(`${route} embarque le moteur de lecture (${moteur[0]}). Seule ${ROUTE_LECTURE} le doit.`);
  }
  if (lecture) {
    for (const requis of INDISPENSABLES.filter((prefixe) => !noms.some((nom) => nom.startsWith(prefixe)))) {
      problemes.push(`${route} n'embarque pas ${requis}, indispensable à la lecture.`);
    }
  }
}
if (!fonctions.some(({ route }) => route === ROUTE_LECTURE)) {
  problemes.push(`Aucune fonction ${ROUTE_LECTURE} trouvée : le contrôle ne vaut rien.`);
}

console.log("\nPoids des fonctions (avant compression)");
for (const { route, poids } of fonctions) console.log(`${mo(poids).padStart(9)}  ${route}`);
if (problemes.length > 0) {
  console.error(`\nCompilation refusée :\n${problemes.map((probleme) => `  - ${probleme}`).join("\n")}\n`);
  process.exit(1);
}
console.log("Poids conforme : un seul exemplaire du moteur, aucun fichier inutile, aucun manquant.\n");
