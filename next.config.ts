import type { NextConfig } from "next";

// Fichiers lus à l'exécution par la lecture locale (PDF, OCR), que le traçage ne voit pas.
const LECTURE_LOCALE = [
  "node_modules/pdfjs-dist/legacy/build/{pdf,pdf.worker}.mjs",
  "node_modules/pdfjs-dist/{cmaps,standard_fonts,wasm}/**/*",
  "node_modules/@napi-rs/canvas*/**/*",
  "node_modules/tesseract.js/src/**/*",
  // Dépendances chargées par le fil d'exécution de l'OCR.
  "node_modules/{bmp-js,is-url,regenerator-runtime,wasm-feature-detect,node-fetch,whatwg-url,tr46,webidl-conversions}/**/*",
  // Sous Node, tesseract.js charge toujours ces versions, jamais les variantes « lstm ».
  "node_modules/tesseract.js-core/{package.json,tesseract-core{,-simd,-relaxedsimd}.{js,wasm}}",
  "node_modules/@tesseract.js-data/fra/4.0.0_best_int/*",
];

const nextConfig: NextConfig = {
  typedRoutes: true,
  serverExternalPackages: [
    "@napi-rs/canvas",
    "heic-convert",
    "mammoth",
    "pdfjs-dist",
    "sharp",
    "tesseract.js",
  ],
  // Forme vérifiée sur la compilation : « /cabinet/dossiers/** » est ignorée sans avertissement.
  outputFileTracingIncludes: { "**/dossiers/**": LECTURE_LOCALE },
};

export default nextConfig;
