import { redirect } from "next/navigation";
import { LoginForm } from "@/components/LoginForm";
import { getSession } from "@/lib/session";

export default async function LoginPage() {
  const session = await getSession();
  if (session) redirect(session.role === "manager" ? "/admin" : "/today");
  const showHints = process.env.NODE_ENV !== "production" && process.env.DEMO_HINTS !== "false";
  return (
    <main className="app-narrow">
      <p className="eyebrow">Boca Raton</p>
      <h1>Salon Sora</h1>
      <p className="lede">Before and after, from your phone to your Instagram.</p>
      <LoginForm showHints={showHints} />
      <p className="muted">Nothing is posted until the client signs and you tap share.</p>
    </main>
  );
}
