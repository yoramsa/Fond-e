"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import type { DocumentActionResult } from "@/app/cabinet/(espace)/dossiers/[id]/actions";

/** Exécute une action serveur : un seul envoi à la fois, erreur lisible, page actualisée. */
export function useAction() {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<DocumentActionResult>): Promise<boolean> {
    if (pending) return false;
    setPending(true);
    setError(null);
    try {
      const result = await action();
      if (!result.success) setError(result.error);
      router.refresh();
      return result.success;
    } catch {
      setError("Connexion interrompue. Réessayez.");
      return false;
    } finally {
      setPending(false);
    }
  }

  return { run, pending, error };
}
