export const LOGIN_WINDOW_MS = 15 * 60 * 1000;
export const LOGIN_MAX_FAILURES = 5;

export function failuresInWindow(
  attempts: { at: Date; success: boolean }[],
  now: Date,
  windowMs = LOGIN_WINDOW_MS,
): number {
  return attempts.filter((attempt) => !attempt.success && now.getTime() - attempt.at.getTime() < windowMs).length;
}

export function evaluateLockout(failures: number, max = LOGIN_MAX_FAILURES): { locked: boolean; remaining: number } {
  const locked = failures >= max;
  return { locked, remaining: locked ? 0 : max - failures };
}
