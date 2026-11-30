import { SettingsForm } from "@/components/AdminForms";
import { parseSettings } from "@/lib/salon";
import { getSession } from "@/lib/session";
import { withTenant } from "@/lib/with-tenant";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const tenant = await withTenant(session.tenantId, (tx) => tx.tenant.findFirst({ where: { id: session.tenantId } }));
  if (!tenant) redirect("/login");
  const settings = parseSettings(tenant.settingsJson);
  return (
    <main>
      <h2>Settings</h2>
      <SettingsForm
        demoTools={process.env.DEMO_TOOLS === "true"}
        initial={{
          bookingUrl: tenant.bookingUrl,
          city: tenant.city,
          voiceProfile: tenant.voiceProfile,
          editDisclosure: settings.editDisclosure,
          hashtagPool: settings.hashtagPool.join(" "),
          bannedWords: settings.bannedWords.join(", "),
          emojiAllowed: settings.emojiAllowed,
        }}
      />
    </main>
  );
}
