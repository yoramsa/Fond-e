import type { NextConfig } from "next";
import { INUTILES, LECTURE } from "./scripts/fichiers-moteur";

const nextConfig: NextConfig = {
  typedRoutes: true,
  poweredByHeader: false,
  serverExternalPackages: [
    "@napi-rs/canvas",
    "heic-convert",
    "mammoth",
    "pdfjs-dist",
    "sharp",
    "tesseract.js",
  ],
  // Seule la route de lecture embarque le moteur. `npm run build` vérifie le résultat.
  outputFileTracingIncludes: { "/api/lecture": LECTURE },
  outputFileTracingExcludes: { "**": INUTILES },
  // La politique de contenu (CSP) change à chaque page : elle est posée par `src/proxy.ts`.
  headers: async () => [
    {
      source: "/:path*",
      headers: [
        // Site de test : aucune page dans les moteurs de recherche. À retirer au lancement public.
        { key: "X-Robots-Tag", value: "noindex, nofollow" },
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
        { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
        { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
      ],
    },
  ],
};

export default nextConfig;
