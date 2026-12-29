import type { PhotoMetrics } from "@/lib/media/metrics";

export type RecommendCandidate = {
  appointmentId: string;
  consentGranted: boolean;
  shared: boolean;
  serviceName: string;
  ticketCents: number;
  metrics: PhotoMetrics | null;
  serviceScore: number;
};

export function qualityScore(metrics: PhotoMetrics | null): number {
  if (!metrics) return 0.2;
  const light = 1 - Math.min(1, Math.abs(metrics.brightness - 0.52) / 0.52);
  const sharp = Math.min(1, metrics.sharpness / 0.12);
  const contrast = Math.min(1, metrics.contrast / 0.7);
  return light * 0.4 + sharp * 0.4 + contrast * 0.2;
}

export function ticketScore(ticketCents: number, maxTicket: number): number {
  if (maxTicket <= 0) return 0.4;
  return Math.min(1, ticketCents / maxTicket);
}

export function recommendCapture(candidates: RecommendCandidate[]): RecommendCandidate | null {
  const eligible = candidates.filter((item) => item.consentGranted && !item.shared);
  if (eligible.length === 0) return null;
  const maxTicket = Math.max(...eligible.map((item) => item.ticketCents), 1);
  const maxService = Math.max(...eligible.map((item) => item.serviceScore), 1);
  return [...eligible].sort((a, b) => score(b, maxTicket, maxService) - score(a, maxTicket, maxService))[0] ?? null;
}

function score(item: RecommendCandidate, maxTicket: number, maxService: number): number {
  const performance = Math.min(1, item.serviceScore / maxService);
  return qualityScore(item.metrics) * 0.45 + performance * 0.3 + ticketScore(item.ticketCents, maxTicket) * 0.25;
}

export function estimatedTicketCents(serviceName: string, stored: number): number {
  if (stored > 0) return stored;
  const name = serviceName.toLowerCase();
  if (name.includes("balayage")) return 28000;
  if (name.includes("highlight")) return 22000;
  if (name.includes("gloss") || name.includes("color") || name.includes("colour")) return 9500;
  if (name.includes("cut")) return 7500;
  if (name.includes("blow")) return 5500;
  return 6000;
}
