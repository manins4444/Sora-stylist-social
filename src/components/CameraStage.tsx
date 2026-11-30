"use client";

import { useEffect, useRef, useState, type ChangeEvent } from "react";

export function CameraStage({
  shutterLabel,
  ghostUrl,
  busy,
  onCapture,
}: {
  shutterLabel: string;
  ghostUrl: string | null;
  busy: boolean;
  onCapture: (blob: Blob) => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);

  useEffect(() => {
    let stream: MediaStream | null = null;
    let cancelled = false;
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraOff(true);
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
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
      stream?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  async function shutter() {
    const video = videoRef.current;
    if (!video || !video.videoWidth) return;
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const context = canvas.getContext("2d");
    if (!context) return;
    context.drawImage(video, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob((file) => resolve(file), "image/jpeg", 0.92));
    if (blob) onCapture(blob);
  }

  function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (file) onCapture(file);
    event.target.value = "";
  }

  return (
    <div>
      <div className="viewfinder">
        <video ref={videoRef} playsInline muted autoPlay />
        {ghostUrl ? <img className="ghost" src={ghostUrl} alt="Faded before photo to line up the angle" /> : <div className="frame" />}
        {cameraOff ? <p className="viewfinder-note">Camera is off. You can upload a photo.</p> : null}
      </div>
      <div className="dock">
        <button className="btn" type="button" onClick={shutter} disabled={!ready || busy}>
          {shutterLabel}
        </button>
        <label className="btn btn-secondary">
          Use a photo from this phone
          <input type="file" accept="image/*" onChange={onFile} hidden />
        </label>
      </div>
    </div>
  );
}
