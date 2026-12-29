export const SALON_TZ = "America/New_York";

export const SALON = {
  slug: "sora",
  name: "Salon Sora",
  city: "Boca Raton",
  timezone: SALON_TZ,
  meevoTenantId: "102884",
  bookingUrl: "https://na0.meevo.com/onlinebooking/index.html?tenantId=102884",
  phone: "(561) 338-7597",
  phoneTel: "+15613387597",
  disclosure: "Photos taken in the salon. Same lighting fix on both. No hair retouching.",
  voice: "Warm, plain, and specific. No hype.",
  hashtags: [
    "#SalonSora",
    "#BocaRatonHair",
    "#BocaRatonSalon",
    "#BocaRaton",
    "#Balayage",
    "#Haircut",
    "#Highlights",
    "#HairColor",
    "#Blowout",
    "#Gloss",
  ],
  bannedWords: [
    "repairs damage",
    "grows hair",
    "lasts forever",
    "guaranteed",
    "cures",
    "cure",
    "anti-aging",
    "wrinkle",
  ],
} as const;

export type SalonSettings = {
  hashtagPool: string[];
  editDisclosure: string;
  bannedWords: string[];
  emojiAllowed: boolean;
  language: string;
};

export const DEFAULT_SETTINGS: SalonSettings = {
  hashtagPool: [...SALON.hashtags],
  editDisclosure: SALON.disclosure,
  bannedWords: [...SALON.bannedWords],
  emojiAllowed: false,
  language: "en",
};

export function parseSettings(value: unknown): SalonSettings {
  const record = value && typeof value === "object" ? (value as Record<string, unknown>) : {};
  const strings = (input: unknown, fallback: string[]) =>
    Array.isArray(input) ? input.filter((item): item is string => typeof item === "string" && item.trim().length > 0) : fallback;
  return {
    hashtagPool: strings(record.hashtagPool, DEFAULT_SETTINGS.hashtagPool),
    editDisclosure:
      typeof record.editDisclosure === "string" && record.editDisclosure.trim()
        ? record.editDisclosure.trim()
        : DEFAULT_SETTINGS.editDisclosure,
    bannedWords: strings(record.bannedWords, DEFAULT_SETTINGS.bannedWords),
    emojiAllowed: record.emojiAllowed === true,
    language: typeof record.language === "string" && record.language.trim() ? record.language.trim() : "en",
  };
}

export function settingsJson(settings: SalonSettings): SalonSettings {
  return {
    hashtagPool: settings.hashtagPool.map((tag) => (tag.startsWith("#") ? tag : `#${tag}`)),
    editDisclosure: settings.editDisclosure.trim(),
    bannedWords: settings.bannedWords.map((word) => word.trim()).filter(Boolean),
    emojiAllowed: settings.emojiAllowed,
    language: settings.language.trim() || "en",
  };
}
