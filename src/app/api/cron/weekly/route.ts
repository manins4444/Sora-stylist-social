import { timingSafeEqual } from "crypto";
import { jsonError } from "@/lib/http";
import { runWeeklyReports } from "@/lib/reports/weekly";

function secretOk(provided: string, expected: string): boolean {
  const left = Buffer.from(provided);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export async function POST(request: Request) {
  const expected = process.env.CRON_SECRET;
  if (!expected) return jsonError("CRON_SECRET is not configured.", 503);
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token || !secretOk(token, expected)) return jsonError("That cron secret is not right.", 401);
  const result = await runWeeklyReports();
  return Response.json(result);
}
