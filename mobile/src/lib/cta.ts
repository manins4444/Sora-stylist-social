export const DEFAULT_CTA = "Contact me to learn more.";

export const CTA_CHOICES = [
  "Contact me to learn more.",
  "Book your next visit.",
  "Message me with questions.",
  "Come see us at the salon.",
] as const;

export function captionWithContact(
  caption: string | null | undefined,
  contact: { salonName?: string; phone?: string; bookingUrl?: string; cta?: string | null },
): string {
  let text = (caption ?? "").trim();
  if (contact.salonName && !text.includes(contact.salonName)) text = `${text}\n${contact.salonName}`.trim();
  if (contact.phone && !text.includes(contact.phone)) text = `${text}\n${contact.phone}`.trim();
  if (contact.bookingUrl && !text.includes(contact.bookingUrl)) text = `${text}\nBook Now: ${contact.bookingUrl}`.trim();
  return captionWithCta(text, contact.cta);
}

export function captionWithCta(caption: string | null | undefined, cta: string | null | undefined): string {
  const words = (caption ?? "").trim();
  const line = (cta ?? DEFAULT_CTA).trim() || DEFAULT_CTA;
  if (!words) return line;
  if (words.includes(line)) return words;
  return `${words}\n\n${line}`;
}
