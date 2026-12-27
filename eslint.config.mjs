import nextPlugin from "eslint-config-next";

const MOTEUR = "Le moteur de lecture n'est chargé que par src/app/api/lecture. Ailleurs, utilisez demanderLecture().";

const config = [
  ...nextPlugin,
  {
    // Frontière du moteur : l'importer ailleurs le recopierait dans une autre fonction.
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/lib/lecture/**", "src/app/api/lecture/**", "src/components/ui/lien.tsx"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [{ name: "next/link", importNames: ["default"], message: "Utilisez @/components/ui/lien : il n'appelle pas le serveur d'avance." }],
          patterns: [
            {
              group: [
                "@/lib/lecture/*",
                "**/lib/lecture/*",
                "@napi-rs/*",
                "@anthropic-ai/*",
                "heic-convert",
                "mammoth",
                "pdfjs-dist",
                "pdfjs-dist/*",
                "sharp",
                "tesseract.js",
              ],
              message: MOTEUR,
            },
          ],
        },
      ],
    },
  },
  {
    // Le moteur métier ne dépend ni de l'interface, ni de la base, ni de la lecture.
    files: ["src/lib/engine/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        { patterns: [{ group: ["react", "next", "next/*", "@supabase/*", "@/app/*", "@/components/*", "@/lib/lecture/*"] }] },
      ],
    },
  },
  {
    ignores: [".next/**", ".vercel/**", "node_modules/**", "next-env.d.ts"],
  },
];

export default config;
