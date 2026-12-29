export const PROMPT_VERSION = "caption-prompt-v1";

export type CaptionStyle = "warm" | "short" | "expert";

export type CaptionContext = {
  salonName: string;
  salonVoice: string;
  stylistDisplayName: string;
  stylistHandle: string;
  serviceNames: string[];
  city: string;
  bookingLink: string;
  salonPhone: string;
  editDisclosure: string;
  hashtagPool: string[];
  bannedWords: string[];
  language: string;
  emojiAllowed: boolean;
};

export type CaptionDraft = {
  style: CaptionStyle;
  text: string;
  model: string;
  promptVersion: string;
};

export type CaptionOptions = {
  blockedNames?: string[];
};

const BANNED_CONTEXT_KEYS = ["client", "clientName", "firstName", "lastName", "phone", "email", "clientRef"];

export function assertCaptionContext(ctx: CaptionContext): void {
  for (const key of Object.keys(ctx)) {
    if (BANNED_CONTEXT_KEYS.includes(key)) {
      throw new Error(`Caption context cannot include ${key}.`);
    }
  }
}

/** Drop a client token that is also part of the stylist's name so captions can still name the stylist. */
export function clientNamesToBlock(clientFirstName: string | null | undefined, stylistDisplayName: string): string[] {
  if (!clientFirstName) return [];
  const stylistTokens = new Set(stylistDisplayName.toLowerCase().split(/\s+/).filter(Boolean));
  return clientFirstName
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2 && !stylistTokens.has(token.toLowerCase()));
}

export function stylistHandle(raw: string): string {
  const trimmed = raw.trim().replace(/^@+/, "");
  return trimmed ? `@${trimmed}` : "";
}

export function pickHashtags(serviceNames: string[], pool: string[]): string[] {
  const picked: string[] = [];
  const add = (tag: string) => {
    const match = pool.find((item) => item.toLowerCase() === tag.toLowerCase());
    if (match && !picked.some((item) => item.toLowerCase() === match.toLowerCase()) && picked.length < 5) {
      picked.push(match);
    }
  };
  add("#SalonSora");
  add("#BocaRatonHair");
  for (const service of serviceNames) {
    for (const tag of pool) {
      const word = tag.replace(/^#/, "");
      if (word.length >= 4 && service.toLowerCase().includes(word.toLowerCase())) add(tag);
    }
  }
  add("#BocaRaton");
  add("#BocaRatonSalon");
  return picked.slice(0, 5);
}

export const SYSTEM_PROMPT = `You write Instagram captions for a hair salon. You get only:
salon_name, salon_voice, stylist_display_name, stylist_handle,
service_names, city, booking_link, edit_disclosure, hashtag_pool,
banned_words, language.
Write exactly 3 caption variants as JSON:
{"variants":[{"style":"warm","text":"..."},{"style":"short","text":"..."},{"style":"expert","text":"..."}]}
Rules for every variant:
1. Never mention or guess anything about the client: no name, age, health, life events, or appearance beyond the hair service.
2. No medical or results promises. Don't say "repairs damage", "grows hair", "lasts forever", "guaranteed", "cures".
3. Describe only the listed services. Don't invent products, prices, discounts, or awards.
4. Tag the stylist with stylist_handle once.
5. End with the salon name, salon phone, and a Book Now line with booking_link, written as given.
6. Include edit_disclosure word for word on its own line.
7. Use at most 5 hashtags, only from hashtag_pool.
8. Match salon_voice. Plain words. No emojis unless salon_voice allows them. Max 300 characters before hashtags.
9. Write in the requested language.
If a rule can't be met, return {"error":"reason"}.`;

export function buildUserPrompt(ctx: CaptionContext): string {
  assertCaptionContext(ctx);
  return JSON.stringify({
    salon_name: ctx.salonName,
    salon_voice: ctx.salonVoice,
    stylist_display_name: ctx.stylistDisplayName,
    stylist_handle: stylistHandle(ctx.stylistHandle),
    service_names: ctx.serviceNames,
    city: ctx.city,
    booking_link: ctx.bookingLink,
    salon_phone: ctx.salonPhone,
    edit_disclosure: ctx.editDisclosure,
    hashtag_pool: ctx.hashtagPool.slice(0, 30),
    banned_words: ctx.bannedWords,
    language: ctx.language,
    emoji_allowed: ctx.emojiAllowed,
  });
}

export type CaptionValidation = { ok: true } | { ok: false; errors: string[] };

export function validateCaption(text: string, ctx: CaptionContext, blockedNames: string[] = []): CaptionValidation {
  const errors: string[] = [];
  const handle = stylistHandle(ctx.stylistHandle);
  if (handle) {
    const count = text.split(handle).length - 1;
    if (count !== 1) errors.push("Mention the stylist handle once.");
  }
  if (!text.includes(ctx.bookingLink)) errors.push("Include the booking link.");
  if (ctx.salonPhone && !text.includes(ctx.salonPhone)) errors.push("Include the salon phone number.");
  if (ctx.salonName && !text.includes(ctx.salonName)) errors.push("Include the salon name.");
  if (!ctx.editDisclosure || !text.includes(ctx.editDisclosure)) errors.push("Include the edit disclosure word for word.");
  const tags = text.match(/#[\p{L}\p{N}_]+/gu) ?? [];
  if (tags.length > 5) errors.push("Use at most 5 hashtags.");
  for (const tag of tags) {
    if (!ctx.hashtagPool.some((item) => item.toLowerCase() === tag.toLowerCase())) {
      errors.push(`Hashtag ${tag} is not in the salon list.`);
    }
  }
  const lowered = text.toLowerCase();
  for (const word of ctx.bannedWords) {
    if (word.trim() && lowered.includes(word.toLowerCase())) errors.push(`Remove “${word}”.`);
  }
  for (const name of blockedNames) {
    const token = name.trim();
    if (token.length < 2) continue;
    const pattern = new RegExp(`\\b${token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
    if (pattern.test(text)) errors.push("Don't mention the client.");
  }
  if (/[\w.+-]+@[\w-]+\.[\w.-]+/.test(text)) errors.push("Don't include an email address.");
  const withoutSalonPhone = ctx.salonPhone ? text.replaceAll(ctx.salonPhone, "") : text;
  if (/\+?\d[\d\s().-]{7,}\d/.test(withoutSalonPhone)) errors.push("Don't include a phone number.");
  if (!ctx.emojiAllowed && /\p{Extended_Pictographic}/u.test(text)) errors.push("Skip the emoji.");
  const body = captionBody(text, ctx);
  if ([...body].length > 300) errors.push("Keep the caption under 300 characters before the hashtags.");
  return errors.length === 0 ? { ok: true } : { ok: false, errors };
}

function captionBody(text: string, ctx: CaptionContext): string {
  return text
    .replaceAll(ctx.editDisclosure, "")
    .replaceAll(ctx.bookingLink, "")
    .replaceAll(ctx.salonPhone, "")
    .replaceAll(ctx.salonName, "")
    .replace(/#[\p{L}\p{N}_]+/gu, "")
    .trim();
}

export function parseCaptionJson(raw: string): { style: CaptionStyle; text: string }[] | null {
  const trimmed = raw.trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
  try {
    const data = JSON.parse(trimmed) as { variants?: { style?: string; text?: string }[] };
    if (!data || !Array.isArray(data.variants)) return null;
    const styles: CaptionStyle[] = ["warm", "short", "expert"];
    const parsed: { style: CaptionStyle; text: string }[] = [];
    for (const style of styles) {
      const found = data.variants.find((item) => item.style === style);
      if (!found || typeof found.text !== "string" || !found.text.trim()) return null;
      parsed.push({ style, text: found.text.trim() });
    }
    return parsed;
  } catch {
    return null;
  }
}
