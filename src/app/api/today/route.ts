import { actionFailed, authed, isSession } from "@/lib/api";
import { withCors } from "@/lib/http";
import { loadTodayBook } from "@/lib/today/book";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const session = await authed(request);
    if (!isSession(session)) return session;
    const book = await loadTodayBook(session);
    return withCors(request, Response.json(book));
  } catch (error) {
    return withCors(request, actionFailed(error));
  }
}
