export const LOOK_CHOICES = [
  { id: "classic", label: "Classic", plain: "Side by side" },
  { id: "clean", label: "Clean", plain: "One above the other" },
  { id: "story", label: "Tall", plain: "Tall picture" },
  { id: "salon", label: "Salon", plain: "Soft edges" },
] as const;

export const SHAPE_CHOICES = [
  { id: "portrait", label: "Tall post" },
  { id: "square", label: "Square" },
  { id: "story", label: "Story size" },
  { id: "landscape", label: "Wide" },
] as const;

export const LAYOUT_CHOICES = [
  { id: "side", label: "Side by side" },
  { id: "stacked", label: "Stacked" },
  { id: "split", label: "Split" },
] as const;

export function previewAspect(shape: string | undefined): number {
  if (shape === "square") return 1;
  if (shape === "story") return 9 / 16;
  if (shape === "landscape") return 16 / 9;
  return 4 / 5;
}

export function clampOffset(value: number): number {
  return Math.min(40, Math.max(-40, Math.round(value)));
}

export function outputLabel(output: "picture" | "video" | undefined, reel: boolean): string {
  if (output === "video" || reel) return "Short video";
  return "Picture";
}

export function suggestedTikTokUsername(displayName: string): string {
  const base = displayName
    .normalize("NFKD")
    .replace(/[^\w\s]/g, "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "")
    .slice(0, 18);
  return `${base || "stylist"}hair`.slice(0, 24);
}
