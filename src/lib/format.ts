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

/** Empêche un « ? » ou un « : » de se retrouver seul au début d'une ligne. */
export function insecable(texte: string): string {
  return texte.replace(/ ([?!:;»])/g, "\u00a0$1").replace(/« /g, "«\u00a0");
}
