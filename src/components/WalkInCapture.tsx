"use client";

import { useState } from "react";

export function WalkInCapture({ services = [] }: { services?: string[] }) {
  const [clientFirstName, setClientFirstName] = useState("");
  const [serviceName, setServiceName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const listId = "walk-in-services";

  async function start() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/capture/walk-in", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clientFirstName, serviceName }),
      });
      const data = (await response.json()) as { appointmentId?: string; error?: string };
      if (!response.ok || !data.appointmentId) throw new Error(data.error || "Could not start the capture.");
      window.location.href = `/capture/${data.appointmentId}`;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start the capture.");
      setBusy(false);
    }
  }

  return (
    <section className="card card-hot walk-in">
      <p className="eyebrow">No appointment needed</p>
      <h2>Start Before & After</h2>
      <p className="muted">Walk-in, unbooked visit, or a quick test. Leave the fields blank to start right away.</p>
      <div className="stack">
        <label>
          Client first name
          <input
            name="clientFirstName"
            autoComplete="off"
            autoCapitalize="words"
            placeholder="Optional"
            value={clientFirstName}
            onChange={(event) => setClientFirstName(event.target.value)}
          />
        </label>
        <label>
          Service
          <input
            name="serviceName"
            list={services.length > 0 ? listId : undefined}
            autoComplete="off"
            placeholder="Optional, defaults to Walk-in"
            value={serviceName}
            onChange={(event) => setServiceName(event.target.value)}
          />
        </label>
        {services.length > 0 ? (
          <datalist id={listId}>
            {services.map((service) => (
              <option key={service} value={service} />
            ))}
          </datalist>
        ) : null}
        {error ? (
          <p className="error" role="alert">
            {error}
          </p>
        ) : null}
        <button className="btn" type="button" disabled={busy} onClick={start}>
          {busy ? "Starting…" : "Start Before & After"}
        </button>
      </div>
    </section>
  );
}
