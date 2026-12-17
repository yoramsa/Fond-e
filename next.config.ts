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
  outputFileTracingIncludes: {
    "/**": ["./src/lib/templates/**"],
  },
};

export default nextConfig;
