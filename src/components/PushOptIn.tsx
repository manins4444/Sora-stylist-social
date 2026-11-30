"use client";

import { useEffect, useState } from "react";

function urlBase64ToUint8Array(value: string): Uint8Array {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  return Uint8Array.from([...raw].map((char) => char.charCodeAt(0)));
}

export function PushOptIn() {
  const [state, setState] = useState<"unknown" | "on" | "off" | "unsupported" | "installed-needed">("unknown");
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      ("standalone" in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
    if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
      setState("unsupported");
      return;
    }
    const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
    if (ios && !standalone) {
      setState("installed-needed");
      return;
    }
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    setState(Notification.permission === "granted" ? "on" : "off");
  }, []);

  async function enable() {
    setMessage(null);
    try {
      const ready = await navigator.serviceWorker.register("/sw.js");
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setState("off");
        setMessage("Reminders stay in the Up next list on this screen.");
        return;
      }
      const keyResponse = await fetch("/api/push/vapid-public-key");
      const keyBody = (await keyResponse.json()) as { publicKey: string | null };
      if (!keyBody.publicKey) {
        setMessage("Push is not configured on the server yet. Up next still lists who is coming.");
        return;
      }
      const subscription = await ready.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyBody.publicKey) as BufferSource,
      });
      const response = await fetch("/api/push/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(subscription),
      });
      if (!response.ok) {
        setMessage("Could not save this phone for reminders.");
        return;
      }
      setState("on");
    } catch {
      setMessage("This phone did not allow reminders. Up next still works.");
    }
  }

  return (
    <section className="card">
      {state === "on" ? <p className="ok">Photo reminders are on for this phone.</p> : null}
      {state === "installed-needed" ? (
        <p>On iPhone, add Salon Sora to your Home Screen, then open it from the icon to allow reminders.</p>
      ) : null}
      {state === "unsupported" ? <p>This browser will keep reminders in the Up next list.</p> : null}
      {state === "off" || state === "unknown" ? (
        <button className="btn" type="button" onClick={enable}>
          Turn on photo reminders
        </button>
      ) : null}
      {message ? <p className="muted">{message}</p> : null}
    </section>
  );
}
