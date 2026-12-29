let shared: MediaStream | null = null;
let users = 0;

export async function acquireCameraStream(): Promise<MediaStream> {
  if (shared && shared.getVideoTracks().some((track) => track.readyState === "live")) {
    users += 1;
    return shared;
  }
  shared = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
  users = 1;
  return shared;
}

export function releaseCameraStream(): void {
  users = Math.max(0, users - 1);
  if (users > 0 || !shared) return;
  const stream = shared;
  shared = null;
  window.setTimeout(() => {
    if (users === 0 && shared === null) {
      stream.getTracks().forEach((track) => track.stop());
    }
  }, 1500);
}
