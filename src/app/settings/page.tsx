import { redirect } from "next/navigation";
import { SettingsConnections } from "@/components/SettingsConnections";
import { readOnboarding } from "@/lib/onboarding/profile";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "manager") redirect("/admin/settings");
  const profile = await readOnboarding(session);
  return <SettingsConnections initial={profile} />;
}
