/**
 * La demande vient-elle de nos propres pages ? Next.js le vérifie pour ses actions
 * serveur, pas pour les routes d'API. Sans en-tête `Origin`, on refuse.
 */
export function memeOrigine(headers: Headers): boolean {
  const origine = headers.get("origin");
  if (!origine || !URL.canParse(origine)) return false;
  const hote = headers.get("x-forwarded-host") ?? headers.get("host");
  return new URL(origine).host === hote;
}
