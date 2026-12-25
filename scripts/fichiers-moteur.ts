/** Fichiers que la lecture ouvre à l'exécution et que la compilation ne peut pas deviner. */
export const LECTURE = [
  "node_modules/pdfjs-dist/legacy/build/{pdf,pdf.worker}.mjs",
  "node_modules/pdfjs-dist/{cmaps,standard_fonts,wasm}/**/*",
  "node_modules/@napi-rs/{canvas,canvas-linux-x64-gnu}/**/*",
  "node_modules/tesseract.js/src/**/*",
  // Dépendances chargées par le fil d'exécution de l'OCR.
  "node_modules/bmp-js/{index.js,package.json,lib/*}",
  "node_modules/{is-url,regenerator-runtime,wasm-feature-detect,node-fetch,whatwg-url,tr46,webidl-conversions}/**/*",
  // Sous Node, tesseract.js charge toujours ces versions, jamais les variantes « lstm ».
  "node_modules/tesseract.js-core/{package.json,tesseract-core{,-simd,-relaxedsimd}.{js,wasm}}",
  "node_modules/@tesseract.js-data/fra/4.0.0_best_int/*",
];

/** Variantes pour d'autres systèmes et doublons, jamais ouverts sur Vercel. */
export const INUTILES = [
  "node_modules/@napi-rs/canvas-linux-x64-musl/**/*",
  "node_modules/@img/*linuxmusl*/**/*",
  "node_modules/@img/sharp-wasm32/**/*",
  "node_modules/pdfjs-dist/{build,web,legacy/web,legacy/image_decoders,image_decoders,types}/**/*",
  "node_modules/pdfjs-dist/legacy/build/{*.min.mjs,*.map,pdf.sandbox*}",
];
