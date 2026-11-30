const PIN_PATTERN = /^\d{4,6}$/;

export function isValidPin(pin: string): boolean {
  return PIN_PATTERN.test(pin);
}

export function normalizeStaffCode(code: string): string {
  return code.trim().toLowerCase();
}
