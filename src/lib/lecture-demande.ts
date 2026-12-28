/** Ce que l'interface et le moteur de lecture échangent. Aucun code du moteur ici. */
export type DemandeLecture = {
  documentId: string;
  mode: "locale" | "ia";
  /** Nom public du lien du client, quand c'est lui qui vient de déposer le document. */
  acces?: string;
};
export type ReponseLecture = { success: true } | { success: false; error: string };

const enCours = new Map<string, Promise<ReponseLecture>>();

/**
 * Demande au moteur de lire un document, puis rend la main : la lecture continue
 * sur le serveur, même si la page est fermée. Deux demandes identiques et
 * simultanées n'en font qu'une ; au-delà, c'est la base qui écarte les doublons.
 */
export function demanderLecture(
  documentId: string,
  mode: DemandeLecture["mode"] = "locale",
  acces?: string
): Promise<ReponseLecture> {
  const cle = `${mode}:${documentId}`;
  const demande = enCours.get(cle) ?? envoyer({ documentId, mode, acces }).finally(() => enCours.delete(cle));
  enCours.set(cle, demande);
  return demande;
}

async function envoyer(demande: DemandeLecture): Promise<ReponseLecture> {
  const reponse = await fetch("/api/lecture", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(demande),
    keepalive: true,
  });
  return (await reponse.json()) as ReponseLecture;
}
