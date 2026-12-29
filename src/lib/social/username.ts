export function suggestedTikTokUsername(displayName: string): string {
  const base = displayName
    .normalize("NFKD")
    .replace(/[^\w\s]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .slice(0, 18);
  const stem = base || "stylist";
  return `${stem}hair`.slice(0, 24);
}
