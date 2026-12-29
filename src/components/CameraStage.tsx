"use client";

import { useEffect, useRef, useState, type ChangeEvent, type KeyboardEvent, type PointerEvent } from "react";
import { acquireCameraStream, releaseCameraStream } from "@/lib/camera/shared-stream";
import { holdTip, livePhotoTip, type FrameSample } from "@/lib/media/live-tips";
import { HOLD_TO_RECORD_MS, VIDEO_CAPTURE_MAX_MS } from "@/lib/media/limits";
import { pickRecorderMime, recorderFileName } from "@/lib/media/recorder";

type Preview = { blob: Blob; url: string; kind: "image" | "video" };

export function CameraStage({
  shutterLabel,
  ghostUrl,
  busy,
  onCapture,
}: {
  shutterLabel: string;
  ghostUrl: string | null;
  busy: boolean;
  onCapture: (blob: Blob, fileName: string) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const holdTimerRef = useRef<number | null>(null);
  const maxTimerRef = useRef<number | null>(null);
  const tickRef = useRef<number | null>(null);
  const startedAtRef = useRef(0);
  const holdingRef = useRef(false);
  const recordingRef = useRef(false);
  const [ready, setReady] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [tip, setTip] = useState<string | null>(null);
  const previousFrame = useRef<FrameSample | null>(null);
  const ghostFrame = useRef<FrameSample | null>(null);
  const tipShownAt = useRef(0);
  const tipRef = useRef<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraOff(true);
        return;
      }
      try {
        const stream = await acquireCameraStream();
        if (cancelled) {
          releaseCameraStream();
          return;
        }
        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();
        setReady(video.videoWidth > 0);
      } catch {
        setCameraOff(true);
      }
    }
    void start();
    return () => {
      cancelled = true;
      stopTimers();
      recorderRef.current?.stop();
      if (streamRef.current) releaseCameraStream();
    };
  }, []);

  useEffect(() => {
    ghostFrame.current = null;
    if (!ghostUrl) return;
    const image = new window.Image();
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 80;
      const context = canvas.getContext("2d");
      if (!context) return;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      ghostFrame.current = { width: canvas.width, height: canvas.height, data: pixels.data };
    };
    image.src = ghostUrl;
  }, [ghostUrl]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      const video = videoRef.current;
      if (!video || !video.videoWidth || preview) return;
      const canvas = document.createElement("canvas");
      canvas.width = 64;
      canvas.height = 80;
      const context = canvas.getContext("2d");
      if (!context) return;
      context.drawImage(video, 0, 0, canvas.width, canvas.height);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      const frame = { width: canvas.width, height: canvas.height, data: pixels.data };
      const candidate = livePhotoTip({
        frame,
        previous: previousFrame.current,
        ghost: ghostFrame.current,
        matchingBefore: Boolean(ghostUrl),
      });
      previousFrame.current = frame;
      const held = holdTip(tipRef.current, candidate, tipShownAt.current, Date.now());
      tipRef.current = held.tip;
      tipShownAt.current = held.shownAt;
      setTip(held.tip);
    }, 700);
    return () => window.clearInterval(timer);
  }, [ghostUrl, preview]);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview.url);
    };
  }, [preview]);

  function stopTimers() {
    if (holdTimerRef.current) window.clearTimeout(holdTimerRef.current);
    if (maxTimerRef.current) window.clearTimeout(maxTimerRef.current);
    if (tickRef.current) window.clearInterval(tickRef.current);
    holdTimerRef.current = null;
    maxTimerRef.current = null;
    tickRef.current = null;
  }

  async function takePhoto() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(video, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((file) => resolve(file), "image/jpeg", 0.92));
    if (blob) onCapture(blob, "capture.jpg");
  }

  function startRecording() {
    const stream = streamRef.current;
    if (!stream || typeof MediaRecorder === "undefined") return;
    const mimeType = pickRecorderMime((mime) => MediaRecorder.isTypeSupported(mime));
    chunksRef.current = [];
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    recorderRef.current = recorder;
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = () => {
      recordingRef.current = false;
      setRecording(false);
      stopTimers();
      const type = recorder.mimeType || mimeType || "video/webm";
      const blob = new Blob(chunksRef.current, { type });
      if (blob.size < 1024) return;
      const url = URL.createObjectURL(blob);
      setPreview({ blob, url, kind: "video" });
    };
    recorder.start(200);
    recordingRef.current = true;
    startedAtRef.current = Date.now();
    setElapsedMs(0);
    setRecording(true);
    tickRef.current = window.setInterval(() => {
      setElapsedMs(Date.now() - startedAtRef.current);
    }, 100);
    maxTimerRef.current = window.setTimeout(() => {
      stopRecording();
    }, VIDEO_CAPTURE_MAX_MS);
  }

  function stopRecording() {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") recorder.stop();
    recordingRef.current = false;
  }

  function onPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (!ready || busy || preview) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    holdingRef.current = true;
    holdTimerRef.current = window.setTimeout(() => {
      if (holdingRef.current) startRecording();
    }, HOLD_TO_RECORD_MS);
  }

  function onPointerUp(event: PointerEvent<HTMLButtonElement>) {
    if (!holdingRef.current) return;
    holdingRef.current = false;
    if (holdTimerRef.current) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (recordingRef.current) {
      stopRecording();
      return;
    }
    if (event.type !== "pointercancel") void takePhoto();
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!ready || busy || preview || recording) return;
      void takePhoto();
    }
  }

  function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) {
      const video = file.type.startsWith("video/");
      onCapture(file, file.name || (video ? "upload.mp4" : "upload.jpg"));
    }
    event.target.value = "";
  }

  function confirmPreview() {
    if (!preview) return;
    onCapture(preview.blob, recorderFileName("before", preview.blob.type));
    URL.revokeObjectURL(preview.url);
    setPreview(null);
  }

  function retakePreview() {
    if (preview) URL.revokeObjectURL(preview.url);
    setPreview(null);
  }

  const seconds = (elapsedMs / 1000).toFixed(1);
  const progress = Math.min(1, elapsedMs / VIDEO_CAPTURE_MAX_MS);

  return (
    <div>
      <div className={recording ? "viewfinder recording" : "viewfinder"}>
        {preview ? (
          preview.kind === "video" ? (
            <video className="preview" src={preview.url} controls playsInline />
          ) : (
            <img className="preview" src={preview.url} alt="Captured preview" />
          )
        ) : (
          <>
            <video ref={videoRef} playsInline muted autoPlay />
            {ghostUrl ? <img className="ghost" src={ghostUrl} alt="Faded before shot to line up the angle" /> : <div className="frame" />}
          </>
        )}
        {cameraOff ? <p className="viewfinder-note">Camera is off. You can upload a photo or video.</p> : null}
        {recording ? (
          <div className="record-hud" aria-live="polite">
            <span className="record-dot" />
            Recording {seconds}s
          </div>
        ) : null}
        {!preview && !recording && !cameraOff && tip ? <p className="live-tip">{tip}</p> : null}
      </div>
      <p className="hint muted capture-hint">Tap for a photo. Hold to record a video up to 12 seconds.</p>
      <div className="dock">
        {preview ? (
          <>
            <button className="btn" type="button" disabled={busy} onClick={confirmPreview}>
              Use this clip
            </button>
            <button className="btn btn-secondary" type="button" disabled={busy} onClick={retakePreview}>
              Retake
            </button>
          </>
        ) : (
          <>
            <button
              className={recording ? "btn capture-btn recording" : "btn capture-btn"}
              type="button"
              disabled={!ready || busy}
              onPointerDown={onPointerDown}
              onPointerUp={onPointerUp}
              onPointerCancel={onPointerUp}
              onContextMenu={(event) => event.preventDefault()}
              onKeyDown={onKeyDown}
              aria-label={`${shutterLabel}. Tap for a photo, hold to record a video.`}
            >
              <span
                className="record-ring"
                style={{ background: `conic-gradient(#fff ${progress * 360}deg, rgba(255,255,255,0.25) 0)` }}
                aria-hidden="true"
              />
              {recording ? `Release to stop · ${seconds}s` : shutterLabel}
            </button>
            <label className="btn btn-secondary">
              Use a photo or video from this phone
              <input type="file" accept="image/*,video/*" onChange={onFile} hidden />
            </label>
          </>
        )}
      </div>
    </div>
  );
}
