import type { NextConfig } from "next";

// Légalgo est une application largement dynamique et personnalisée
// (dossiers, authentification, espace cabinet) : on reste sur le rendu
// dynamique classique plutôt que Cache Components, pour éviter la
// cérémonie Suspense/`use cache: private` sur la quasi-totalité des
// pages protégées.
const nextConfig: NextConfig = {
  // Import de pièces par action serveur : la limite par défaut (1 Mo) est trop basse.
  // Vercel plafonne de toute façon une requête à 4,5 Mo.
  experimental: {
    serverActions: { bodySizeLimit: "4mb" },
    // Pages du cabinet gardées en mémoire dans le navigateur ; toute action
    // qui modifie des données (revalidatePath) vide ce cache.
    staleTimes: { dynamic: 30, static: 180 },
  },
  // Le modèle Word des statuts SASU (src/lib/statutsSasu.ts) est lu avec
  // fs.readFileSync à l'exécution : un chemin dynamique, donc invisible
  // au traçage de fichiers de Next.js sans cette inclusion explicite.
  // Lecture des documents (PDF, scans, photos) sur le serveur : ces paquets
  // chargent des fichiers (wasm, worker, binaire natif) par des chemins
  // dynamiques, ils restent donc hors du bundle et sont copiés tels quels.
  serverExternalPackages: ["pdfjs-dist", "tesseract.js", "tesseract.js-core", "sharp", "@napi-rs/canvas"],
  outputFileTracingIncludes: {
    "/**": ["./src/lib/templates/**"],
    "/cabinet/**": [
      "./node_modules/bmp-js/**",
      "./node_modules/idb-keyval/**",
      "./node_modules/is-electron/**",
      "./node_modules/is-url/**",
      "./node_modules/node-fetch/**",
      "./node_modules/regenerator-runtime/**",
      "./node_modules/wasm-feature-detect/**",
      "./node_modules/zlibjs/**",
      "./node_modules/tesseract.js/**",
      "./node_modules/tesseract.js-core/**",
      "./node_modules/pdfjs-dist/legacy/build/**",
      "./node_modules/pdfjs-dist/standard_fonts/**",
    ],
    "/api/worker": [
      "./node_modules/bmp-js/**",
      "./node_modules/idb-keyval/**",
      "./node_modules/is-electron/**",
      "./node_modules/is-url/**",
      "./node_modules/node-fetch/**",
      "./node_modules/regenerator-runtime/**",
      "./node_modules/wasm-feature-detect/**",
      "./node_modules/zlibjs/**",
      "./node_modules/tesseract.js/**",
      "./node_modules/tesseract.js-core/**",
      "./node_modules/pdfjs-dist/legacy/build/**",
      "./node_modules/pdfjs-dist/standard_fonts/**",
    ],
  },
};

export default nextConfig;
