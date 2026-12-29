import Link from "next/link";
import { redirect } from "next/navigation";
import { LogoutButton } from "@/components/LogoutButton";
import { PushOptIn } from "@/components/PushOptIn";
import { WalkInCapture } from "@/components/WalkInCapture";
import { readOnboarding } from "@/lib/onboarding/profile";
import { getSession } from "@/lib/session";
import { appointmentActionLabel, loadTodayBook } from "@/lib/today/book";

export const dynamic = "force-dynamic";

export default async function TodayPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role === "manager") redirect("/admin");
  if (!(await readOnboarding(session)).onboarded) redirect("/onboarding");
  const book = await loadTodayBook(session);

  return (
    <main className="app-narrow">
      <header className="topbar">
        <div>
          <p className="eyebrow">Salon Sora</p>
          <h1>Today</h1>
        </div>
        <LogoutButton />
      </header>
      <p className="lede">{book.label}</p>
      <p>{session.name}</p>
      <p>
        <Link href="/dashboard">Your posts</Link>
      </p>
      {book.shareReminder ? (
        <section className="card card-hot">
          <h2>{book.shareReminder.title}</h2>
          <p>{book.shareReminder.body}</p>
          <a className="btn" href={`/capture/${book.shareReminder.appointmentId}`}>
            Open this before and after
          </a>
        </section>
      ) : null}
      <WalkInCapture services={book.services} currentVisit={book.currentVisit} />
      <p>
        <Link href="/settings">Settings</Link>
      </p>
      <PushOptIn />
      <section>
        <h2>Up next</h2>
        {book.upcoming.length === 0 ? <p className="muted">No photo reminder due right now.</p> : null}
        {book.upcoming.map((card) => (
          <Link key={card.id} className="card card-hot" href={`/capture/${card.id}`}>
            <p className="time">{card.time}</p>
            <strong>{card.due ? `Take a before photo of ${card.name}` : `${card.name} is coming up`}</strong>
            <p>{card.service}</p>
          </Link>
        ))}
      </section>
      <section>
        <h2>Today</h2>
        {book.appointments.length === 0 ? <p className="muted">No appointments on your book today.</p> : null}
        {book.appointments.map((card) => {
          const label = appointmentActionLabel(card);
          const href = card.status === "cancelled" ? undefined : `/capture/${card.id}`;
          const body = (
            <>
              <div className="time">{card.time}</div>
              <div>
                <strong>{card.name}</strong>
                <div>{card.service}</div>
              </div>
              <span className={card.upNext ? "chip chip-now" : "chip"}>{label}</span>
            </>
          );
          return href ? (
            <Link key={card.id} className="appt" href={href}>
              {body}
            </Link>
          ) : (
            <div key={card.id} className="appt">
              {body}
            </div>
          );
        })}
      </section>
    </main>
  );
}
