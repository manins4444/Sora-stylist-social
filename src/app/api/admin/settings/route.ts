import { actionFailed, authed, isSession } from "@/lib/api";
import { parseSettings, settingsJson, type SalonSettings } from "@/lib/salon";
import { jsonError } from "@/lib/http";
import { withTenant, writeAudit } from "@/lib/with-tenant";

export async function POST(request: Request) {
  try {
    const session = await authed(request, "manager");
    if (!isSession(session)) return session;
    const body = (await request.json()) as {
      bookingUrl?: string;
      city?: string;
      voiceProfile?: string;
      editDisclosure?: string;
      hashtagPool?: string;
      bannedWords?: string;
      emojiAllowed?: boolean;
    };
    const bookingUrl = body.bookingUrl?.trim() ?? "";
    const city = body.city?.trim() ?? "";
    const voiceProfile = body.voiceProfile?.trim() ?? "";
    const editDisclosure = body.editDisclosure?.trim() ?? "";
    if (!bookingUrl.startsWith("https://") || !city || !voiceProfile || !editDisclosure) {
      return jsonError("Booking link, city, voice, and the edit disclosure are required.", 400);
    }
    const settings: SalonSettings = settingsJson({
      ...parseSettings({}),
      editDisclosure,
      hashtagPool: (body.hashtagPool ?? "")
        .split(/[\s,]+/)
        .map((tag) => tag.trim())
        .filter(Boolean),
      bannedWords: (body.bannedWords ?? "")
        .split(",")
        .map((word) => word.trim())
        .filter(Boolean),
      emojiAllowed: body.emojiAllowed === true,
      language: "en",
    });
    await withTenant(session.tenantId, async (tx) => {
      await tx.tenant.update({
        where: { id: session.tenantId },
        data: { bookingUrl, city, voiceProfile, settingsJson: settings },
      });
      await tx.location.updateMany({ where: { tenantId: session.tenantId }, data: { bookingUrl } });
      await writeAudit(tx, {
        tenantId: session.tenantId,
        actorId: session.stylistId,
        action: "settings.update",
        entity: "tenant",
        entityId: session.tenantId,
        diff: { city, emojiAllowed: settings.emojiAllowed },
      });
    });
    return Response.json({ ok: true });
  } catch (error) {
    return actionFailed(error);
  }
}
