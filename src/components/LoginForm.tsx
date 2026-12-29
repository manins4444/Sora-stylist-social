"use client";

import { useState } from "react";

export function LoginForm({ showHints, nextPath }: { showHints: boolean; nextPath?: string | null }) {
  const [staffCode, setStaffCode] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function press(key: string) {
    if (key === "del") {
      setPin((current) => current.slice(0, -1));
      return;
    }
    setPin((current) => (current.length >= 6 ? current : current + key));
  }

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ staffCode, pin, next: nextPath ?? undefined }),
      });
      const data = (await response.json()) as { error?: string; redirect?: string };
      if (!response.ok || !data.redirect) {
        setError(data.error ?? "That code or PIN is not right.");
        setBusy(false);
        return;
      }
      window.location.href = data.redirect;
    } catch {
      setError("Could not sign in. Try again.");
      setBusy(false);
    }
  }

  const keys = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];

  return (
    <form className="card stack" onSubmit={onSubmit}>
      <label>
        Staff code
        <input
          name="staffCode"
          autoComplete="username"
          autoCapitalize="none"
          value={staffCode}
          onChange={(event) => setStaffCode(event.target.value)}
        />
      </label>
      <label>
        PIN
        <input
          name="pin"
          type="password"
          inputMode="numeric"
          autoComplete="current-password"
          pattern="[0-9]*"
          value={pin}
          onChange={(event) => setPin(event.target.value.replace(/\D/g, "").slice(0, 6))}
        />
      </label>
      <div className="keypad" aria-hidden="true">
        {keys.map((key) =>
          key === "" ? (
            <span key="gap" />
          ) : (
            <button key={key} className="key" type="button" onClick={() => press(key)}>
              {key === "del" ? "Delete" : key}
            </button>
          ),
        )}
      </div>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}
      {showHints ? (
        <p className="hint muted">Demo stylist alicia, PIN 2580. Test stylist test, PIN 2468 (no appointments). Manager mani, PIN 8024.</p>
      ) : null}
      <button className="btn" type="submit" disabled={busy}>
        {busy ? "Signing in…" : "Sign in"}
      </button>
    </form>
  );
}
