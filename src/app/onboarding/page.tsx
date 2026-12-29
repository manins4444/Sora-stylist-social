import { redirect } from "next/navigation";
import { OnboardingFlow } from "@/components/OnboardingFlow";
import { readOnboarding } from "@/lib/onboarding/profile";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "manager") redirect("/admin");
  const profile = await readOnboarding(session);
  if (profile.onboarded) redirect("/today");
  return <OnboardingFlow initial={profile} />;
}
