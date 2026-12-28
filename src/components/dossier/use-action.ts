"use client";

import { startTransition, useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { DocumentActionResult } from "./actions";

/** Exécute une action serveur : un seul envoi à la fois, erreur lisible, page actualisée. */
export function useAction() {
  const router = useRouter();
  const [pending, actualiser] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const suite = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (pending) return;
    suite.current?.();
    suite.current = null;
  }, [pending]);
  /** Ferme une saisie quand la page montre la nouvelle valeur, pas avant : l'ancienne ne réapparaît jamais. */
  const ensuite = (fermer: () => void) => {
    suite.current = fermer;
  };

  async function run(action: () => Promise<DocumentActionResult>): Promise<boolean> {
    if (pending) return false;
    setError(null);
    return new Promise((repondre) => {
      // L'action et la page qu'elle rapporte ne font qu'une attente.
      actualiser(async () => {
        try {
          const result = await action();
          if (!result.success) setError(result.error);
          if (!result.success || !result.aJour) startTransition(() => router.refresh());
          repondre(result.success);
        } catch {
          setError("Connexion interrompue. Réessayez.");
          repondre(false);
        }
      });
    });
  }

  return { run, ensuite, pending, error };
}
