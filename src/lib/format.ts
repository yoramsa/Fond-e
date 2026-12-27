// Le serveur tourne en UTC sur Vercel : le fuseau doit être explicite.
const TIME_ZONE = "Europe/Paris";

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", {
    timeZone: TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("fr-FR", { timeZone: TIME_ZONE });
}

/** Ancienneté en jours de calendrier. */
export function depuis(iso: string, now: Date = new Date()): string {
  const jour = (date: Date) => Date.parse(date.toLocaleDateString("sv-SE", { timeZone: TIME_ZONE }));
  const jours = Math.round((jour(now) - jour(new Date(iso))) / 86_400_000);
  return jours <= 0 ? "Depuis aujourd'hui" : jours === 1 ? "Depuis hier" : `Depuis ${jours} jours`;
}

/** Garde ensemble « est-elle » et « voulez-vous », et ne laisse jamais un « ? » seul au début d'une ligne. */
export function insecable(texte: string): string {
  return texte.replace(/ ([?!:;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0").replace(/-(?=(?:je|tu|il|elle|on|nous|vous|ce|t-)\b)/g, "-\u2060");
}

/** Durée écoulée, en très court : « 2 h », « hier », « 6 j ». */
export function anciennete(iso: string, now: Date = new Date()): string {
  const jour = (date: Date) => Date.parse(date.toLocaleDateString("sv-SE", { timeZone: TIME_ZONE }));
  const jours = Math.round((jour(now) - jour(new Date(iso))) / 86_400_000);
  if (jours > 1) return `${jours} j`;
  if (jours === 1) return "hier";
  const minutes = Math.max(0, Math.floor((now.getTime() - Date.parse(iso)) / 60_000));
  return minutes < 1 ? "à l'instant" : minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h`;
}

/** « Aujourd'hui », « Hier » ou « 18 décembre ». */
export function jourRelatif(iso: string, now: Date = new Date()): string {
  const jour = (date: Date) => date.toLocaleDateString("sv-SE", { timeZone: TIME_ZONE });
  const date = new Date(iso);
  if (jour(date) === jour(now)) return "Aujourd'hui";
  if (jour(date) === jour(new Date(now.getTime() - 86_400_000))) return "Hier";
  return date.toLocaleDateString("fr-FR", {
    timeZone: TIME_ZONE,
    day: "numeric",
    month: "long",
    year: jour(date).slice(0, 4) === jour(now).slice(0, 4) ? undefined : "numeric",
  });
}

export const formatHeure = (iso: string, secondes = false): string =>
  new Date(iso).toLocaleTimeString("fr-FR", {
    timeZone: TIME_ZONE,
    hour: "2-digit",
    minute: "2-digit",
    second: secondes ? "2-digit" : undefined,
  });

export const pluriel = (n: number, un: string, plusieurs: string): string => `${n} ${n > 1 ? plusieurs : un}`;

export const prenomDe = (nom: string): string => nom.trim().split(/\s+/)[0] ?? nom;

/** « 732 829 320 ». */
export const formatSiren = (siren: string): string => siren.replace(/\s/g, "").replace(/(\d{3})(?=\d)/g, "$1\u00a0");
