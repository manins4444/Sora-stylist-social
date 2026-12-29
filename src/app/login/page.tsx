import { redirect } from "next/navigation";
import { LoginForm } from "@/components/LoginForm";
import { readOnboarding } from "@/lib/onboarding/profile";
import { getSession } from "@/lib/session";

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const session = await getSession();
  const next = (await searchParams).next;
  const safeNext = next && next.startsWith("/") && !next.startsWith("//") ? next : null;
  if (session) {
    if (session.role !== "manager") {
      if (!(await readOnboarding(session)).onboarded) redirect("/onboarding");
    }
    redirect(safeNext ?? (session.role === "manager" ? "/admin" : "/today"));
  }
  const showHints = process.env.NODE_ENV !== "production" && process.env.DEMO_HINTS !== "false";
  return (
    <main className="app-narrow">
      <p className="eyebrow">Boca Raton</p>
      <h1>Salon Sora</h1>
      <p className="lede">Before and after, from your phone to your Instagram.</p>
      <LoginForm showHints={showHints} nextPath={safeNext} />
      <p className="muted">Nothing is posted until the client signs and you tap share.</p>
    </main>
  );
}
