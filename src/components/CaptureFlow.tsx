"use client";

import { useState } from "react";
import { CameraStage } from "@/components/CameraStage";
import { SignaturePad } from "@/components/SignaturePad";
import type { CaptureView } from "@/lib/capture/types";
import { releaseText, type CaptureStep, type Likeness } from "@/lib/consent/policy";
import { recorderFileName } from "@/lib/media/recorder";

function stepLabel(step: CaptureStep): string {
  switch (step) {
    case "before":
      return "1 of 3 · Before";
    case "consent":
      return "2 of 3 · Consent";
    case "after":
      return "3 of 3 · After";
    case "caption":
      return "Caption";
    case "share":
      return "Share";
    case "shared":
      return "Done";
    case "declined":
      return "Declined";
    case "withdrawn":
      return "Withdrawn";
    default: {
      const neverStep: never = step;
      return neverStep;
    }
  }
}

function styleName(style: string): string {
  switch (style) {
    case "warm":
      return "Warm";
    case "short":
      return "Short";
    case "expert":
      return "From the chair";
    default:
      return style;
  }
}

async function readJson(response: Response): Promise<{ view?: CaptureView; error?: string }> {
  return (await response.json()) as { view?: CaptureView; error?: string };
}

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.click();
  URL.revokeObjectURL(url);
}

export function CaptureFlow({ initial, homeHref = "/today" }: { initial: CaptureView; homeHref?: string }) {
  const [view, setView] = useState(initial);
  const [override, setOverride] = useState<CaptureStep | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [likeness, setLikeness] = useState<Likeness>("face");
  const [signature, setSignature] = useState<string | null>(null);
  const [confirmDecline, setConfirmDecline] = useState(false);
  const [captionId, setCaptionId] = useState(initial.variants.find((item) => item.chosen)?.id ?? initial.variants[0]?.id ?? "");
  const [captionText, setCaptionText] = useState(initial.chosenText ?? initial.variants[0]?.text ?? "");
  const [copied, setCopied] = useState(false);
  const [fallback, setFallback] = useState(false);
  const [shareStep, setShareStep] = useState<"instagram" | "tiktok">("instagram");
  const [checked, setChecked] = useState({ facebook: true, instagram: true, tiktok: true });
  const step = override ?? view.step;

  function applyView(next: CaptureView) {
    setView(next);
    setOverride(null);
    const chosen = next.variants.find((item) => item.chosen) ?? next.variants[0];
    if (chosen) {
      setCaptionId(chosen.id);
      setCaptionText(next.chosenText ?? chosen.text);
    }
  }

  async function upload(kind: "before" | "after", blob: Blob, fileName?: string) {
    setBusy(true);
    setError(null);
    try {
      const body = new FormData();
      body.set("photo", blob, fileName || recorderFileName(kind, blob.type || "image/jpeg"));
      const response = await fetch(`/api/capture/${view.appointmentId}/${kind}`, { method: "POST", body });
      const data = await readJson(response);
      if (!response.ok || !data.view) throw new Error(data.error || "Could not save that shot.");
      applyView(data.view);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save that shot.");
    } finally {
      setBusy(false);
    }
  }

  async function saveConsent() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/capture/${view.appointmentId}/consent`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accepted: true, likeness, signature }),
      });
      const data = await readJson(response);
      if (!response.ok || !data.view) throw new Error(data.error || "Could not save consent.");
      applyView(data.view);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save consent.");
    } finally {
      setBusy(false);
    }
  }

  async function decline() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/capture/${view.appointmentId}/consent`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accepted: false }),
      });
      const data = await readJson(response);
      if (!response.ok || !data.view) throw new Error(data.error || "Could not record the decline.");
      applyView(data.view);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not record the decline.");
    } finally {
      setBusy(false);
    }
  }

  async function saveCaption() {
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/capture/${view.appointmentId}/caption`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ captionId, text: captionText }),
      });
      const data = await readJson(response);
      if (!response.ok || !data.view) throw new Error(data.error || "Could not save the caption.");
      applyView(data.view);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the caption.");
    } finally {
      setBusy(false);
    }
  }

  async function mediaBlob(kind: "before" | "after" | "composite" | "reel", version: string | null) {
    const response = await fetch(`/api/capture/${view.appointmentId}/image/${kind}?v=${version ?? "1"}`);
    if (!response.ok) throw new Error("Could not load that file.");
    return response.blob();
  }

  function ghostUrl(): string | null {
    if (view.beforeMediaType === "video" && view.beforePosterVersion) {
      return `/api/capture/${view.appointmentId}/image/before_poster?v=${view.beforePosterVersion}`;
    }
    if (!view.beforeVersion) return null;
    return `/api/capture/${view.appointmentId}/image/before?v=${view.beforeVersion}`;
  }

  async function share(platform: "instagram" | "tiktok" | "facebook" = "instagram") {
    setBusy(true);
    setError(null);
    const caption = view.chosenText ?? captionText;
    try {
      await navigator.clipboard.writeText(caption);
      setCopied(true);
    } catch {
      setCopied(false);
    }
    let outcome: "handed_off" | "downloaded" | "cancelled" = "downloaded";
    try {
      if (view.reelVersion) {
        const reel = await mediaBlob("reel", view.reelVersion);
        const files = [new File([reel], "transformation-reel.mp4", { type: "video/mp4" })];
        if (navigator.canShare?.({ files })) {
          try {
            await navigator.share({ files, title: "Before and after", text: caption });
            outcome = "handed_off";
          } catch (cause) {
            if (cause instanceof DOMException && cause.name === "AbortError") {
              outcome = "cancelled";
            } else {
              download(reel, "transformation-reel.mp4");
              setFallback(true);
              outcome = "downloaded";
            }
          }
        } else {
          download(reel, "transformation-reel.mp4");
          setFallback(true);
          outcome = "downloaded";
        }
      } else {
        const composite = await mediaBlob("composite", view.compositeVersion);
        const mixed = view.beforeMediaType === "video" || view.afterMediaType === "video";
        const files = mixed
          ? [new File([composite], "before-after.jpg", { type: "image/jpeg" })]
          : [
              new File([composite], "before-after.jpg", { type: "image/jpeg" }),
              new File([await mediaBlob("before", view.beforeVersion)], "before.jpg", { type: "image/jpeg" }),
              new File([await mediaBlob("after", view.afterVersion)], "after.jpg", { type: "image/jpeg" }),
            ];
        if (navigator.canShare?.({ files })) {
          try {
            await navigator.share({ files, title: "Before and after", text: caption });
            outcome = "handed_off";
          } catch (cause) {
            if (cause instanceof DOMException && cause.name === "AbortError") {
              outcome = "cancelled";
            } else {
              download(composite, "before-after.jpg");
              setFallback(true);
              outcome = "downloaded";
            }
          }
        } else {
          download(composite, "before-after.jpg");
          setFallback(true);
          outcome = "downloaded";
        }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not prepare the share.");
      setBusy(false);
      return;
    }
    try {
      const response = await fetch(`/api/capture/${view.appointmentId}/share`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          outcome,
          channel: platform === "tiktok" ? "tiktok_share_sheet" : platform === "facebook" ? "facebook_share_sheet" : "instagram_share_sheet",
        }),
      });
      const data = await readJson(response);
      if (!response.ok || !data.view) throw new Error(data.error || "Could not log the share.");
      applyView(data.view);
      if (platform === "instagram" && outcome !== "cancelled") setShareStep("tiktok");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not log the share.");
    } finally {
      setBusy(false);
    }
  }

  async function postChecked() {
    const platforms = (["facebook", "instagram", "tiktok"] as const).filter((platform) => checked[platform]);
    if (platforms.length === 0) {
      setError("Check at least one place to post.");
      return;
    }
    for (const platform of platforms) {
      await share(platform === "tiktok" ? "tiktok" : "instagram");
    }
  }

  async function downloadKind(kind: "before" | "after" | "composite" | "reel", version: string | null, name: string) {
    const blob = await mediaBlob(kind, version);
    download(blob, name);
  }

  return (
    <main className="app-narrow">
      <a className="back" href={homeHref}>
        {homeHref === "/admin" ? "Manager" : "Today"}
      </a>
      <p className="eyebrow">{stepLabel(step)}</p>
      <h1>
        {view.clientFirstName}
        <br />
        {view.serviceName}
      </h1>
      <p className="muted">{view.timeLabel}</p>
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : null}

      {step === "before" || step === "consent" || step === "after" ? (
        <div hidden={step === "consent"}>
          {step === "after" ? <p>Line up the same chair, distance, and angle with the faded before shot.</p> : null}
          <CameraStage
            shutterLabel={step === "after" ? "Take after photo" : "Take before photo"}
            ghostUrl={step === "after" ? ghostUrl() : null}
            busy={busy}
            onCapture={(blob, fileName) => upload(step === "after" ? "after" : "before", blob, fileName)}
          />
        </div>
      ) : null}

      {step === "consent" ? (
        <section className="stack">
          <article className="release">{releaseText("Salon Sora")}</article>
          <label className="choice">
            <input type="radio" name="likeness" checked={likeness === "face"} onChange={() => setLikeness("face")} />
            Face is in the photo
          </label>
          <label className="choice">
            <input
              type="radio"
              name="likeness"
              checked={likeness === "back_of_head"}
              onChange={() => setLikeness("back_of_head")}
            />
            Back of the head only
          </label>
          <SignaturePad onChange={setSignature} />
          <button
            className="btn"
            type="button"
            disabled={!signature || busy}
            onClick={() => {
              setAgreed(true);
              saveConsent();
            }}
          >
            Client agrees
          </button>
          {confirmDecline ? (
            <div className="card stack">
              <p>Delete the photos and stop? Nothing will be shared.</p>
              <button className="btn btn-danger" type="button" onClick={decline} disabled={busy}>
                Yes, delete photos
              </button>
              <button className="btn btn-secondary" type="button" onClick={() => setConfirmDecline(false)}>
                Go back
              </button>
            </div>
          ) : (
            <button className="btn btn-secondary" type="button" onClick={() => setConfirmDecline(true)}>
              Client declines
            </button>
          )}
          <button className="btn btn-secondary" type="button" onClick={() => setOverride("before")}>
            Retake before photo
          </button>
        </section>
      ) : null}

      {null}

      {step === "caption" ? (
        <section className="stack">
          {view.variants.map((variant) => (
            <button
              key={variant.id}
              type="button"
              className={variant.id === captionId ? "caption selected" : "caption"}
              onClick={() => {
                setCaptionId(variant.id);
                setCaptionText(variant.text);
              }}
            >
              <small>{styleName(variant.style)}</small>
              <div>{variant.text}</div>
            </button>
          ))}
          <label>
            Edit the caption
            <textarea value={captionText} onChange={(event) => setCaptionText(event.target.value)} />
          </label>
          <button className="btn" type="button" disabled={busy || !captionId} onClick={saveCaption}>
            Use this caption
          </button>
          <button className="btn btn-secondary" type="button" onClick={() => setOverride("after")}>
            Retake after photo
          </button>
        </section>
      ) : null}

      {step === "share" || step === "shared" ? (
        <section className="stack">
          {view.reelVersion ? (
            <video
              className="reel-preview"
              controls
              playsInline
              src={`/api/capture/${view.appointmentId}/image/reel?v=${view.reelVersion}`}
            />
          ) : view.compositeVersion ? (
            <img
              className="side-by-side"
              alt="Before and after side by side"
              src={`/api/capture/${view.appointmentId}/image/composite?v=${view.compositeVersion}`}
            />
          ) : null}
          <p>{view.chosenText}</p>
          <p className="muted">The app already picked the picture and the words.</p>
          {view.honestEdit ? <p className="ok">Same lighting fix on both shots. No beauty filter.</p> : null}
          {view.manualTakedown ? (
            <p className="error">Consent was withdrawn. Delete the Instagram post by hand. This app cannot remove it.</p>
          ) : null}
          {copied ? <p className="ok">Caption copied. Paste it if the other app asks.</p> : null}
          {fallback ? (
            <p>
              {view.reelVersion
                ? "Your browser saved the reel. Paste the caption into Instagram."
                : "Your browser saved the side-by-side photo. Paste the caption into Instagram."}
            </p>
          ) : null}
          {step === "shared" ? <p className="ok">This share was logged.</p> : null}
          {!view.manualTakedown ? (
            <>
              <label className="check">
                <input type="checkbox" checked={checked.facebook} onChange={() => setChecked((current) => ({ ...current, facebook: !current.facebook }))} />
                Facebook
              </label>
              <label className="check">
                <input type="checkbox" checked={checked.instagram} onChange={() => setChecked((current) => ({ ...current, instagram: !current.instagram }))} />
                Instagram
              </label>
              <label className="check">
                <input type="checkbox" checked={checked.tiktok} onChange={() => setChecked((current) => ({ ...current, tiktok: !current.tiktok }))} />
                TikTok
              </label>
              <label>
                Slide to post
                <input
                  aria-label="Slide to post"
                  type="range"
                  min={0}
                  max={100}
                  defaultValue={0}
                  disabled={busy}
                  onChange={(event) => {
                    if (Number(event.target.value) >= 95) {
                      event.target.value = "0";
                      void postChecked();
                    }
                  }}
                />
              </label>
              <button className="btn" type="button" disabled={busy} onClick={() => void postChecked()}>
                Post now
              </button>
            </>
          ) : null}
          <details>
            <summary>Change something</summary>
            <button className="btn btn-secondary" type="button" onClick={() => setOverride("caption")}>
              Change the words
            </button>
            {view.reelVersion ? (
              <button className="btn btn-secondary" type="button" onClick={() => downloadKind("reel", view.reelVersion, "transformation-reel.mp4")}>
                Save the short video
              </button>
            ) : null}
            <button className="btn btn-secondary" type="button" onClick={() => downloadKind("composite", view.compositeVersion, "before-after.jpg")}>
              Save the picture
            </button>
          </details>
        </section>
      ) : null}

      {step === "declined" ? (
        <section className="card">
          <h2>The client declined.</h2>
          <p>Photos from this visit were deleted and will not be shared.</p>
        </section>
      ) : null}

      {step === "withdrawn" ? (
        <section className="card">
          <h2>Consent was withdrawn.</h2>
          <p>Photos stored here were deleted. If a post already went to Instagram, delete it in the Instagram app.</p>
        </section>
      ) : null}
    </main>
  );
}
