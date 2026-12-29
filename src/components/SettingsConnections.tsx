"use client";

import { useEffect, useState } from "react";
import type { OnboardingProfile } from "@/lib/onboarding/profile";

type Status = {
  instagramReady: boolean;
  tiktokReady: boolean;
  facebookReady: boolean;
  instagram: { username: string } | null;
  tiktok: { username: string } | null;
  facebook: { username: string } | null;
  meevo: { connected: boolean; message: string };
};

export function SettingsConnections({ initial }: { initial: OnboardingProfile }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [name, setName] = useState(initial.name);
  const [email, setEmail] = useState(initial.email);
  const [phone, setPhone] = useState(initial.phone);
  const [captures, setCaptures] = useState(initial.dailyCaptureGoal);
  const [posts, setPosts] = useState(initial.dailyPostGoal);
  const [bookingUrl, setBookingUrl] = useState(initial.bookingUrl);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void fetch("/api/social/status")
      .then((response) => response.json())
      .then((data: Status) => setStatus(data))
      .catch(() => setError("Could not load connections."));
  }, []);

  async function connect(platform: "instagram" | "facebook" | "tiktok") {
    const response = await fetch(`/api/social/${platform}/start`);
    const data = (await response.json()) as { url?: string; error?: string };
    if (!response.ok || !data.url) {
      setError(data.error || "Connect is not ready yet.");
      return;
    }
    window.location.href = data.url;
  }

  async function save() {
    setError(null);
    const response = await fetch("/api/onboarding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, phone, bookingUrl, dailyCaptureGoal: captures, dailyPostGoal: posts }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error || "Could not save.");
      return;
    }
    setNote("Saved.");
  }

  return (
    <main className="app-narrow">
      <a href="/today">Today</a>
      <h1>Settings</h1>
      {error ? <p className="error">{error}</p> : null}
      {note ? <p className="ok">{note}</p> : null}
      <section className="card stack">
        <h2>Connections</h2>
        <ConnectionRow
          title="Instagram"
          connected={Boolean(status?.instagram)}
          detail={status?.instagram?.username ? `Connected as ${status.instagram.username}` : "Not connected"}
          onConnect={() => void connect("instagram")}
        />
        <ConnectionRow
          title="Facebook"
          connected={Boolean(status?.facebook)}
          detail={status?.facebook?.username ? `Connected as ${status.facebook.username}` : "Not connected"}
          onConnect={() => void connect("facebook")}
        />
        <ConnectionRow
          title="TikTok"
          connected={Boolean(status?.tiktok)}
          detail={status?.tiktok ? "Connected" : "Not connected"}
          onConnect={() => void connect("tiktok")}
        />
        <p>
          <strong>Meevo</strong>
          <br />
          {status?.meevo.connected ? "Connected" : "Not connected"}
        </p>
        <p className="muted">{status?.meevo.message}</p>
      </section>
      <section className="card stack">
        <h2>Your details and daily goals</h2>
        <label>
          Name
          <input value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label>
          Phone
          <input value={phone} onChange={(event) => setPhone(event.target.value)} />
        </label>
        <label>
          Email
          <input value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label>
          Before-and-afters each day
          <input type="number" min={1} max={5} value={captures} onChange={(event) => setCaptures(Number(event.target.value))} />
        </label>
        <label>
          Posts each day
          <input type="number" min={1} max={5} value={posts} onChange={(event) => setPosts(Number(event.target.value))} />
        </label>
        <label>
          Your booking link
          <input value={bookingUrl} onChange={(event) => setBookingUrl(event.target.value)} placeholder={initial.salonBookingUrl} />
        </label>
        <p className="muted">Leave this blank to use the salon booking page.</p>
        <button className="btn" type="button" onClick={() => void save()}>
          Save
        </button>
      </section>
    </main>
  );
}

function ConnectionRow({
  title,
  connected,
  detail,
  onConnect,
}: {
  title: string;
  connected: boolean;
  detail: string;
  onConnect: () => void;
}) {
  return (
    <div>
      <strong>{title}</strong>
      <p className="muted">{connected ? detail : "Not connected"}</p>
      <button className="btn btn-secondary" type="button" onClick={onConnect}>
        {connected ? `Connect ${title} again` : `Connect ${title}`}
      </button>
    </div>
  );
}
