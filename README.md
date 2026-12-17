# Légalgo

Outil réservé aux cabinets d'expertise comptable : le cabinet importe les pièces d'un client, Légalgo suit le parcours de création d'une SASU (7 étapes, 36 tâches), le cabinet complète et valide.

Sans IA ni OCR : les informations sont saisies par le cabinet. Les services externes (signature, annonce légale, INPI) sont simulés.

## Stack

Next.js (App Router, TypeScript), Supabase (Postgres, Auth, Storage), Vercel (région `fra1`, à côté de la base).

## Démarrer

```bash
npm install
cp .env.example .env.local
npm run db:migrate
CABINET_ADMIN_EMAIL="prenom.nom@cabinet.example" CABINET_ADMIN_NAME="Prénom Nom" npm run db:seed:cabinet
npm run dev
```

Connexion sur `/cabinet/connexion`, double authentification (TOTP) obligatoire.

## Tests

`npm run test:unit`. Cloisonnement entre cabinets : `npx supabase test db` (`supabase/tests/`).

## Documentation

`CAHIER_DES_CHARGES.md`, `ARCHITECTURE.md`, `WORKFLOW.md`, `SECURITY.md`, `ROADMAP.md`.

## Avant de vrais clients

Rédiger les pages légales (mentions légales, confidentialité, conditions d'utilisation) et faire valider les règles juridiques.
