const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** First names are cleared 24 hours after the appointment start. */
export function firstNameExpiry(startAt: Date): Date {
  return new Date(startAt.getTime() + DAY);
}

export function shouldRedactFirstName(input: { piiExpiresAt: Date; now: Date; alreadyRedacted: boolean }): boolean {
  if (input.alreadyRedacted) return false;
  return input.now.getTime() >= input.piiExpiresAt.getTime();
}

/** Unshared photos are deleted after 90 days. Shared posts keep their files until a decline or withdrawal. */
export function shouldDeleteUnusedPhotos(input: {
  shared: boolean;
  createdAt: Date;
  now: Date;
  alreadyDeleted: boolean;
}): boolean {
  if (input.alreadyDeleted || input.shared) return false;
  return input.now.getTime() - input.createdAt.getTime() > 90 * DAY;
}

export function displayFirstName(name: string | null | undefined): string {
  const trimmed = name?.trim();
  return trimmed ? trimmed : "Client";
}
