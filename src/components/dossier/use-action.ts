"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { DocumentActionResult } from "./actions";

/** Exécute une action serveur : un seul envoi à la fois, erreur lisible, page actualisée. */
export function useAction() {
  const router = useRouter();
  const [enCours, setEnCours] = useState(false);
  const [actualise, actualiser] = useTransition();
  const pending = enCours || actualise;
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

  return { run, ensuite, pending, error };
}
