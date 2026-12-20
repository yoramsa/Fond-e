export const safeBack = (b: string | undefined | null) => (b && b.startsWith("/cabinet") && !b.startsWith("//") && !b.includes("\\") ? b : "/cabinet/dossiers");
export const withBack = (href: string, b: string | undefined | null) => {
  if (!b) return href;
  return `${href}${href.includes("?") ? "&" : "?"}b=${encodeURIComponent(safeBack(b))}`;
};
