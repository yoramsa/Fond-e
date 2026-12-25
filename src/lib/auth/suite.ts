const ICI = "https://ici.invalid";

/** Page où revenir après la connexion. Toute adresse qui sortirait du site est écartée. « / » mène à l'espace de chacun. */
export function pageDeRetour(valeur: unknown): string {
  if (typeof valeur !== "string" || !valeur.startsWith("/") || !URL.canParse(valeur, ICI)) return "/";
  // Interprétée comme le ferait un navigateur : « /\exemple.fr » mène ailleurs, « / » non.
  const { origin, pathname, search } = new URL(valeur, ICI);
  return origin === ICI && !pathname.startsWith("//") ? pathname + search : "/";
}
