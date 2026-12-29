"use client";

import { useState } from "react";

export function StylistCreateForm() {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setError(null);
    const response = await fetch("/api/admin/stylists", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        displayName: form.get("displayName"),
        staffCode: form.get("staffCode"),
        pin: form.get("pin"),
        igHandle: form.get("igHandle"),
        role: form.get("role"),
      }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setError(data.error ?? "Could not add that stylist.");
      return;
    }
    setMessage("Stylist added. Give them the staff code and PIN. The PIN is not shown again.");
    event.currentTarget.reset();
    window.setTimeout(() => window.location.reload(), 600);
  }

  return (
    <form className="card stack" onSubmit={onSubmit}>
      <h2>Add a stylist</h2>
      <label>
        Name
        <input name="displayName" required />
      </label>
      <label>
        Staff code
        <input name="staffCode" required autoCapitalize="none" />
      </label>
      <label>
        PIN
        <input name="pin" required inputMode="numeric" pattern="[0-9]{4,6}" />
      </label>
      <label>
        Instagram handle
        <input name="igHandle" placeholder="name" />
      </label>
      <label>
        Role
        <select name="role" defaultValue="stylist">
          <option value="stylist">Stylist</option>
          <option value="manager">Manager</option>
        </select>
      </label>
      {error ? <p className="error">{error}</p> : null}
      {message ? <p className="ok">{message}</p> : null}
      <button className="btn" type="submit">
        Add stylist
      </button>
    </form>
  );
}

export function StylistRowActions({ id, active, bookingUrl }: { id: string; active: boolean; bookingUrl: string }) {
  const [pin, setPin] = useState("");
  const [link, setLink] = useState(bookingUrl);
  const [message, setMessage] = useState<string | null>(null);

  async function save(body: { pin?: string; active?: boolean; bookingUrl?: string }) {
    const response = await fetch(`/api/admin/stylists/${id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = (await response.json()) as { error?: string };
    setMessage(response.ok ? "Saved." : (data.error ?? "Could not save."));
    if (response.ok) window.setTimeout(() => window.location.reload(), 400);
  }

  return (
    <div className="stack">
      <input value={pin} onChange={(event) => setPin(event.target.value)} inputMode="numeric" placeholder="New PIN" aria-label="New PIN" />
      <button className="btn btn-secondary" type="button" onClick={() => save({ pin })}>
        Set PIN
      </button>
      <button className="btn btn-secondary" type="button" onClick={() => save({ active: !active })}>
        {active ? "Turn off" : "Turn on"}
      </button>
      <input value={link} onChange={(event) => setLink(event.target.value)} placeholder="Booking link" aria-label="Booking link" />
      <button className="btn btn-secondary" type="button" onClick={() => save({ bookingUrl: link })}>
        Save booking link
      </button>
      {message ? <span className="muted">{message}</span> : null}
    </div>
  );
}

export function ImportForm() {
  const [result, setResult] = useState<{ imported: number; errors: { row: number; message: string }[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    const body = new FormData(event.currentTarget);
    const response = await fetch("/api/admin/import", { method: "POST", body });
    const data = (await response.json()) as { imported?: number; errors?: { row: number; message: string }[]; error?: string };
    setBusy(false);
    if (!response.ok) {
      setError(data.error ?? "Import failed.");
      return;
    }
    setResult({ imported: data.imported ?? 0, errors: data.errors ?? [] });
  }

  return (
    <form className="card stack" onSubmit={onSubmit}>
      <label>
        Meevo appointment report
        <input name="file" type="file" accept=".csv,.xlsx,.xls" required />
      </label>
      <button className="btn" type="submit" disabled={busy}>
        {busy ? "Importing…" : "Import appointments"}
      </button>
      <a href="/api/admin/import">Download a sample CSV</a>
      {error ? <p className="error">{error}</p> : null}
      {result ? (
        <div>
          <p className="ok">{result.imported} appointments saved.</p>
          {result.errors.map((item) => (
            <p key={`${item.row}-${item.message}`}>
              Row {item.row}: {item.message}
            </p>
          ))}
        </div>
      ) : null}
    </form>
  );
}

export function SettingsForm({
  initial,
  demoTools,
}: {
  initial: {
    bookingUrl: string;
    city: string;
    voiceProfile: string;
    editDisclosure: string;
    hashtagPool: string;
    bannedWords: string;
    emojiAllowed: boolean;
  };
  demoTools: boolean;
}) {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const response = await fetch("/api/admin/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bookingUrl: form.get("bookingUrl"),
        city: form.get("city"),
        voiceProfile: form.get("voiceProfile"),
        editDisclosure: form.get("editDisclosure"),
        hashtagPool: form.get("hashtagPool"),
        bannedWords: form.get("bannedWords"),
        emojiAllowed: form.get("emojiAllowed") === "on",
      }),
    });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) setError(data.error ?? "Could not save settings.");
    else {
      setError(null);
      setMessage("Settings saved.");
    }
  }

  async function refreshDemo() {
    const response = await fetch("/api/admin/demo-refresh", { method: "POST" });
    const data = (await response.json()) as { error?: string };
    setMessage(response.ok ? "Demo appointments moved onto today." : (data.error ?? "Could not refresh."));
  }

  return (
    <form className="card stack" onSubmit={onSubmit}>
      <label>
        Booking link
        <input name="bookingUrl" defaultValue={initial.bookingUrl} />
      </label>
      <label>
        City
        <input name="city" defaultValue={initial.city} />
      </label>
      <label>
        Voice
        <textarea name="voiceProfile" defaultValue={initial.voiceProfile} />
      </label>
      <label>
        Edit disclosure
        <textarea name="editDisclosure" defaultValue={initial.editDisclosure} />
      </label>
      <label>
        Hashtags
        <textarea name="hashtagPool" defaultValue={initial.hashtagPool} />
      </label>
      <label>
        Banned phrases, comma separated
        <textarea name="bannedWords" defaultValue={initial.bannedWords} />
      </label>
      <label className="check">
        <input name="emojiAllowed" type="checkbox" defaultChecked={initial.emojiAllowed} />
        <span>Allow emoji in captions</span>
      </label>
      {error ? <p className="error">{error}</p> : null}
      {message ? <p className="ok">{message}</p> : null}
      <button className="btn" type="submit">
        Save settings
      </button>
      {demoTools ? (
        <button className="btn btn-secondary" type="button" onClick={refreshDemo}>
          Reset demo appointments to today
        </button>
      ) : null}
      <p className="muted">The release wording is a draft for an attorney. It is not legal advice.</p>
    </form>
  );
}

export function WithdrawButton({ appointmentId }: { appointmentId: string }) {
  const [message, setMessage] = useState<string | null>(null);

  async function withdraw() {
    const response = await fetch(`/api/admin/consents/${appointmentId}/withdraw`, { method: "POST" });
    const data = (await response.json()) as { error?: string };
    if (!response.ok) {
      setMessage(data.error ?? "Could not record the withdrawal.");
      return;
    }
    window.location.reload();
  }

  return (
    <div className="stack">
      <button className="btn btn-secondary" type="button" onClick={withdraw}>
        Record withdrawal
      </button>
      {message ? <span className="muted">{message}</span> : null}
    </div>
  );
}
