"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { DocumentActionResult } from "./actions";

/** Exécute une action serveur : un seul envoi à la fois, erreur lisible, page actualisée. */
export function useAction() {
  const router = useRouter();
  const [enCours, setEnCours] = useState(false);
  const [actualise, actualiser] = useTransition();
  const pending = enCours || actualise;
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<DocumentActionResult>): Promise<boolean> {
    if (pending) return false;
    setEnCours(true);
    setError(null);
    try {
      const result = await action();
      if (!result.success) setError(result.error);
      actualiser(() => router.refresh());
      return result.success;
    } catch {
      setError("Connexion interrompue. Réessayez.");
      return false;
    } finally {
      setEnCours(false);
    }
  }

  return { run, pending, error };
}
