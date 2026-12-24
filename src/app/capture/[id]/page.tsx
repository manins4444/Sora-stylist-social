import { redirect } from "next/navigation";
import { CaptureFlow } from "@/components/CaptureFlow";
import { getCaptureView } from "@/lib/capture/actions";
import { getSession } from "@/lib/session";

export const dynamic = "force-dynamic";

export default async function CapturePage({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const { id } = await params;
  try {
    const view = await getCaptureView(session, id);
    return <CaptureFlow initial={view} homeHref={session.role === "manager" ? "/admin" : "/today"} />;
  } catch {
    redirect(session.role === "manager" ? "/admin" : "/today");
  }
}
