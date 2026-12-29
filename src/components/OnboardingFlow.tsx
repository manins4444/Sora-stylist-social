"use client";

import { useState } from "react";
import type { OnboardingProfile } from "@/lib/onboarding/profile";

const STEPS = ["profile", "instagram", "facebook", "tiktok", "meevo", "captures", "posts"] as const;
type Step = (typeof STEPS)[number];

export function OnboardingFlow({ initial }: { initial: OnboardingProfile }) {
  const [step, setStep] = useState<Step>("profile");
  const [name, setName] = useState(initial.name);
  const [email, setEmail] = useState(initial.email);
  const [phone, setPhone] = useState(initial.phone);
  const [captures, setCaptures] = useState(initial.dailyCaptureGoal);
  const [posts, setPosts] = useState(initial.dailyPostGoal);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function next() {
    const index = STEPS.indexOf(step);
    const following = STEPS[index + 1];
    if (following) setStep(following);
  }

  async function save(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await response.json()) as { error?: string };
      if (!response.ok) throw new Error(data.error || "Could not save that.");
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save that.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function connect(platform: "instagram" | "facebook" | "tiktok") {
    setError(null);
    const response = await fetch(`/api/social/${platform}/start`);
    const data = (await response.json()) as { url?: string; error?: string };
    if (!response.ok || !data.url) {
      setError(data.error || "Connect is not ready yet. You can skip for now.");
      return;
    }
    window.location.href = data.url;
  }

  return (
    <main className="app-narrow">
      <p className="eyebrow">First sign-in</p>
      <h1>Set up your chair</h1>
      {error ? <p className="error">{error}</p> : null}
      {step === "profile" ? (
        <section className="stack">
          <h2>Your name, phone, and email</h2>
          <p className="muted">These stay on the salon server. The weekly report uses the same phone and email.</p>
          <label>
            Name
            <input value={name} onChange={(event) => setName(event.target.value)} />
          </label>
          <label>
            Phone
            <input value={phone} onChange={(event) => setPhone(event.target.value)} inputMode="tel" />
          </label>
          <label>
            Email
            <input value={email} onChange={(event) => setEmail(event.target.value)} inputMode="email" />
          </label>
          <button
            className="btn"
            type="button"
            disabled={busy}
            onClick={() => {
              void save({ name, email, phone }).then((ok) => {
                if (ok) next();
              });
            }}
          >
            Continue
          </button>
        </section>
      ) : null}
      {step === "instagram" || step === "facebook" || step === "tiktok" ? (
        <section className="stack">
          <h2>Connect {step === "instagram" ? "Instagram" : step === "facebook" ? "Facebook" : "TikTok"}</h2>
          <p className="muted">This opens the official sign-in. Salon Sora never asks for that password.</p>
          <button className="btn" type="button" onClick={() => void connect(step)}>
            Connect {step === "instagram" ? "Instagram" : step === "facebook" ? "Facebook" : "TikTok"}
          </button>
          <button className="btn btn-secondary" type="button" onClick={next}>
            Skip for now
          </button>
        </section>
      ) : null}
      {step === "meevo" ? (
        <section className="stack">
          <h2>Meevo appointments</h2>
          <p className="muted">
            Meevo does not offer a stylist sign-in. The salon can connect the official read-only API once Millennium Systems issues credentials. Until then, appointments come from the imported report. No Meevo password is stored.
          </p>
          <button className="btn btn-secondary" type="button" onClick={next}>
            Skip for now
          </button>
        </section>
      ) : null}
      {step === "captures" ? (
        <section className="stack">
          <h2>How many before-and-afters each day?</h2>
          <div className="stack">
            {[1, 2, 3, 4, 5].map((value) => (
              <button key={value} className={captures === value ? "btn" : "btn btn-secondary"} type="button" onClick={() => setCaptures(value)}>
                {value}
              </button>
            ))}
          </div>
          <button
            className="btn"
            type="button"
            disabled={busy}
            onClick={() => {
              void save({ dailyCaptureGoal: captures }).then((ok) => {
                if (ok) next();
              });
            }}
          >
            Continue
          </button>
        </section>
      ) : null}
      {step === "posts" ? (
        <section className="stack">
          <h2>How many posts each day?</h2>
          <div className="stack">
            {[1, 2, 3, 4, 5].map((value) => (
              <button key={value} className={posts === value ? "btn" : "btn btn-secondary"} type="button" onClick={() => setPosts(value)}>
                {value}
              </button>
            ))}
          </div>
          <button
            className="btn"
            type="button"
            disabled={busy}
            onClick={() => {
              void save({ dailyPostGoal: posts, finish: true }).then((ok) => {
                if (ok) window.location.href = "/today";
              });
            }}
          >
            Finish
          </button>
        </section>
      ) : null}
    </main>
  );
}
