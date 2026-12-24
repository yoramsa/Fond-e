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
