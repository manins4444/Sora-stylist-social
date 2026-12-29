import { actionFailed, authed, isSession } from "@/lib/api";
import { loadTodayBook } from "@/lib/today/book";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  try {
    const session = await authed(request);
    if (!isSession(session)) return session;
    const book = await loadTodayBook(session);
    return Response.json(book);
  } catch (error) {
    return actionFailed(error);
  }
}
