import { getSession } from "@/lib/session";
import { stylistDashboard } from "@/lib/reports/dashboard";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  const report = await stylistDashboard(session);
  return (
    <main>
      <p className="eyebrow">Your posts</p>
      <h2>This week</h2>
      <p className="lead">A simple look at what you posted and how those posts are doing.</p>
      <section className="card">
        <p>
          <strong>{report.posts}</strong> posts this week. Last week: {report.lastWeekPosts}.
        </p>
        {report.engagementReady ? (
          <p>
            Likes {report.likes ?? 0}. Comments {report.comments ?? 0}. Views {report.views ?? "not available"}. Shares{" "}
            {report.shares ?? "not available"}.
          </p>
        ) : (
          <p>Engagement is not in yet. Connect Instagram or TikTok, then check again after a post has been up for a while.</p>
        )}
      </section>
      <section className="card">
        <h3>Photo tips</h3>
        {report.tips.map((tip) => (
          <p key={tip}>{tip}</p>
        ))}
      </section>
    </main>
  );
}
