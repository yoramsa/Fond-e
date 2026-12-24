import type { NextConfig } from "next";

// Fichiers lus à l'exécution par la lecture locale (PDF, OCR), que le traçage ne voit pas.
const LECTURE_LOCALE = [
  "./node_modules/pdfjs-dist/legacy/build/{pdf,pdf.worker}.mjs",
  "./node_modules/pdfjs-dist/{cmaps,standard_fonts,wasm}/**/*",
  "./node_modules/@napi-rs/canvas*/**/*",
  "./node_modules/tesseract.js/src/**/*",
  "./node_modules/tesseract.js-core/*lstm*",
  "./node_modules/@tesseract.js-data/fra/4.0.0_best_int/*",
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
  outputFileTracingIncludes: { "/cabinet/dossiers/**": LECTURE_LOCALE },
};

export default nextConfig;
