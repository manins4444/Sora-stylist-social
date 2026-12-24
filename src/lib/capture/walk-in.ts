export const WALK_IN_PROVIDER = "walk_in";
export const DEFAULT_WALK_IN_SERVICE = "Walk-in";
export const WALK_IN_STATUS = "checked_in";

const MAX_FIRST_NAME = 40;
const MAX_SERVICE_NAME = 80;

export type WalkInInput = {
  clientFirstName?: string | null;
  serviceName?: string | null;
};

export type NormalizedWalkIn = {
  clientFirstName: string;
  serviceName: string;
};

export function isWalkInProvider(provider: string | null | undefined): boolean {
  return provider === WALK_IN_PROVIDER;
}

/** Keep the first word only, matching the rest of the app's first-name privacy rule. */
export function normalizeWalkInFirstName(value: string | null | undefined): string {
  const first = (value ?? "").trim().split(/\s+/)[0] ?? "";
  return first.slice(0, MAX_FIRST_NAME);
}

export function normalizeWalkInServiceName(value: string | null | undefined): string {
  const trimmed = (value ?? "").trim().replace(/\s+/g, " ");
  if (!trimmed) return DEFAULT_WALK_IN_SERVICE;
  return trimmed.slice(0, MAX_SERVICE_NAME);
}

export function normalizeWalkInInput(input: WalkInInput = {}): NormalizedWalkIn {
  return {
    clientFirstName: normalizeWalkInFirstName(input.clientFirstName),
    serviceName: normalizeWalkInServiceName(input.serviceName),
  };
}

export function walkInTimeLabel(startAtLabel: string): string {
  return `Walk-in · ${startAtLabel}`;
}
