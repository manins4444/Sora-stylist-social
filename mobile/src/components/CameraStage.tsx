import { useEffect, useRef, useState } from "react";
import { Image, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { CameraView, useCameraPermissions, useMicrophonePermissions } from "expo-camera";
import { Accelerometer } from "expo-sensors";
import * as ImagePicker from "expo-image-picker";
import { useVideoPlayer, VideoView } from "expo-video";
import { Button } from "@/components/ui";
import type { CapturedMedia } from "@/api/types";
import { HOLD_TO_RECORD_MS, VIDEO_CAPTURE_MAX_MS } from "@/lib/flow";
import { holdTip, livePhotoTip, motionIsUnsteady, NATIVE_TIP_MS, rotatingTip, type FrameSample } from "@/lib/live-tips";
import { colors } from "@/theme";

function PreviewVideo({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.loop = true;
  });
  return <VideoView player={player} style={StyleSheet.absoluteFill} nativeControls contentFit="cover" />;
}

export function CameraStage({
  shutterLabel,
  ghostUri,
  busy,
  onCapture,
}: {
  shutterLabel: string;
  ghostUri: string | null;
  busy: boolean;
  onCapture: (media: CapturedMedia) => void;
}) {
  const cameraRef = useRef<CameraView>(null);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tickTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const startedAt = useRef(0);
  const holding = useRef(false);
  const recordingRef = useRef(false);
  const [permission, requestPermission] = useCameraPermissions();
  const [micPermission, requestMicPermission] = useMicrophonePermissions();
  const [ready, setReady] = useState(false);
  const [recording, setRecording] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [preview, setPreview] = useState<CapturedMedia | null>(null);
  const [cameraOff, setCameraOff] = useState(false);
  const [tip, setTip] = useState<string | null>(null);
  const previousFrame = useRef<FrameSample | null>(null);
  const ghostFrame = useRef<FrameSample | null>(null);
  const tipIndex = useRef(0);
  const tipShownAt = useRef(0);
  const tipRef = useRef<string | null>(null);
  const motionSamples = useRef<{ x: number; y: number; z: number }[]>([]);

  useEffect(() => {
    if (permission && !permission.granted && permission.canAskAgain) void requestPermission();
  }, [permission, requestPermission]);

  useEffect(() => {
    const camera = cameraRef;
    return () => {
      if (holdTimer.current) clearTimeout(holdTimer.current);
      if (tickTimer.current) clearInterval(tickTimer.current);
      camera.current?.stopRecording();
    };
  }, []);

  function stopTimers() {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    if (tickTimer.current) clearInterval(tickTimer.current);
    holdTimer.current = null;
    tickTimer.current = null;
  }

  async function takePhoto() {
    const camera = cameraRef.current;
    if (!camera || !ready || busy) return;
    try {
      const photo = await camera.takePictureAsync({ quality: 0.92, shutterSound: false });
      if (!photo?.uri) return;
      onCapture({ uri: photo.uri, mimeType: "image/jpeg", fileName: "capture.jpg", kind: "image" });
    } catch {
      setCameraOff(true);
    }
  }

  async function startRecording() {
    const camera = cameraRef.current;
    if (!camera || recordingRef.current) return;
    if (!micPermission?.granted) {
      const mic = await requestMicPermission();
      if (!mic.granted) return;
    }
    recordingRef.current = true;
    setRecording(true);
    startedAt.current = Date.now();
    setElapsedMs(0);
    tickTimer.current = setInterval(() => setElapsedMs(Date.now() - startedAt.current), 100);
    try {
      const result = await camera.recordAsync({
        maxDuration: VIDEO_CAPTURE_MAX_MS / 1000,
        codec: "avc1",
      });
      recordingRef.current = false;
      setRecording(false);
      stopTimers();
      if (!result?.uri) return;
      setPreview({
        uri: result.uri,
        mimeType: "video/mp4",
        fileName: "capture.mp4",
        kind: "video",
      });
    } catch {
      recordingRef.current = false;
      setRecording(false);
      stopTimers();
    }
  }

  function onPressIn() {
    if (!ready || busy || preview) return;
    holding.current = true;
    holdTimer.current = setTimeout(() => {
      if (holding.current) void startRecording();
    }, HOLD_TO_RECORD_MS);
  }

  function onPressOut() {
    if (!holding.current) return;
    holding.current = false;
    if (holdTimer.current) {
      clearTimeout(holdTimer.current);
      holdTimer.current = null;
    }
    if (recordingRef.current) {
      cameraRef.current?.stopRecording();
      return;
    }
    void takePhoto();
  }

  async function pickFromLibrary() {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permissionResult.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ["images", "videos"],
      quality: 0.92,
      videoMaxDuration: 15,
    });
    if (result.canceled || !result.assets[0]) return;
    const asset = result.assets[0];
    const video = asset.type === "video" || (asset.mimeType ?? "").startsWith("video/");
    onCapture({
      uri: asset.uri,
      mimeType: asset.mimeType || (video ? "video/mp4" : "image/jpeg"),
      fileName: asset.fileName || (video ? "upload.mp4" : "upload.jpg"),
      kind: video ? "video" : "image",
    });
  }

  useEffect(() => {
    ghostFrame.current = null;
    if (!ghostUri || Platform.OS !== "web" || typeof document === "undefined") return;
    const image = document.createElement("img");
    image.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 48;
      canvas.height = 60;
      const context = canvas.getContext("2d");
      if (!context) return;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
      ghostFrame.current = { width: canvas.width, height: canvas.height, data: pixels.data };
    };
    image.src = ghostUri;
  }, [ghostUri]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    let active = true;
    Accelerometer.setUpdateInterval(180);
    const subscription = Accelerometer.addListener((sample) => {
      if (!active) return;
      motionSamples.current = [...motionSamples.current.slice(-8), sample];
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    const web = Platform.OS === "web";
    const showTip = () => {
      if (preview || recording) return;
      if (web && typeof document !== "undefined") {
        const video = document.querySelector("video");
        if (video && video.videoWidth > 0) {
          const canvas = document.createElement("canvas");
          canvas.width = 48;
          canvas.height = 60;
          const context = canvas.getContext("2d");
          if (context) {
            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
            const frame = { width: canvas.width, height: canvas.height, data: pixels.data };
            const candidate = livePhotoTip(frame, previousFrame.current, Boolean(ghostUri), ghostFrame.current);
            previousFrame.current = frame;
            const held = holdTip(tipRef.current, candidate, tipShownAt.current, Date.now());
            tipRef.current = held.tip;
            tipShownAt.current = held.shownAt;
            setTip(held.tip);
            return;
          }
        }
      }
      const unsteady = motionIsUnsteady(motionSamples.current);
      const candidate = unsteady ? "Hold steady" : rotatingTip(tipIndex.current, Boolean(ghostUri));
      if (!unsteady) tipIndex.current += 1;
      const held = holdTip(tipRef.current, candidate, tipShownAt.current, Date.now(), unsteady ? 1200 : NATIVE_TIP_MS);
      tipRef.current = held.tip;
      tipShownAt.current = held.shownAt;
      setTip(held.tip);
    };
    showTip();
    const timer = setInterval(showTip, web ? 700 : NATIVE_TIP_MS);
    return () => clearInterval(timer);
  }, [ghostUri, preview, recording]);

  const seconds = (elapsedMs / 1000).toFixed(1);
  const granted = permission?.granted ?? false;

  return (
    <View>
      <View style={[styles.viewfinder, recording ? styles.recording : null]}>
        {preview ? (
          preview.kind === "video" ? (
            <PreviewVideo uri={preview.uri} />
          ) : (
            <Image source={{ uri: preview.uri }} style={StyleSheet.absoluteFill} />
          )
        ) : granted ? (
          <>
            <CameraView
              ref={cameraRef}
              style={StyleSheet.absoluteFill}
              facing="back"
              mode="video"
              mute
              videoQuality="720p"
              onCameraReady={() => setReady(true)}
              onMountError={() => setCameraOff(true)}
            />
            {ghostUri ? (
              <Image source={{ uri: ghostUri }} style={styles.ghost} />
            ) : (
              <View style={styles.frame} pointerEvents="none" />
            )}
          </>
        ) : (
          <Text style={styles.note}>Camera permission is needed for before and after shots.</Text>
        )}
        {cameraOff ? <Text style={styles.note}>Camera is off. You can upload a photo or video.</Text> : null}
        {recording ? (
          <View style={styles.hud}>
            <View style={styles.dot} />
            <Text style={styles.hudText}>Recording {seconds}s</Text>
          </View>
        ) : null}
        {!preview && !recording && !cameraOff && granted && tip ? (
          <View style={styles.tip}>
            <Text style={styles.tipText}>{tip}</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.hint}>Tap for a photo. Hold to record a video up to 12 seconds.</Text>
      {null}
      <View style={styles.dock}>
        {preview ? (
          <>
            <Button
              label="Use this clip"
              disabled={busy}
              onPress={() => {
                onCapture(preview);
                setPreview(null);
              }}
            />
            <Button label="Retake" kind="secondary" disabled={busy} onPress={() => setPreview(null)} />
          </>
        ) : (
          <>
            <Pressable
              disabled={!ready || busy || !granted}
              onPressIn={onPressIn}
              onPressOut={onPressOut}
              style={[styles.shutter, recording ? styles.shutterRecording : null, !ready || busy || !granted ? styles.disabled : null]}
              accessibilityLabel={`${shutterLabel}. Tap for a photo, hold to record a video.`}
            >
              <Text style={styles.shutterLabel}>{recording ? `Release to stop · ${seconds}s` : shutterLabel}</Text>
            </Pressable>
            {!granted ? <Button label="Allow camera" onPress={() => void requestPermission()} /> : null}
            <Button label="Use a photo or video from this phone" kind="secondary" onPress={() => void pickFromLibrary()} />
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  viewfinder: {
    aspectRatio: 4 / 5,
    backgroundColor: "#161311",
    borderRadius: 24,
    overflow: "hidden",
  },
  recording: {
    borderWidth: 4,
    borderColor: "#c0392b",
  },
  ghost: {
    ...StyleSheet.absoluteFill,
    opacity: 0.4,
  },
  frame: {
    position: "absolute",
    top: "11%",
    bottom: "11%",
    left: "13%",
    right: "13%",
    borderWidth: 2,
    borderColor: "rgba(255,255,255,0.9)",
    borderRadius: 18,
  },
  note: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 16,
    color: colors.white,
    textAlign: "center",
  },
  hud: {
    position: "absolute",
    top: 14,
    left: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: "rgba(20,12,10,0.72)",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: "#ff4d4d",
  },
  hudText: {
    color: colors.white,
    fontWeight: "800",
  },
  hint: {
    color: colors.muted,
    marginTop: 10,
  },
  dock: {
    gap: 10,
    marginTop: 16,
  },
  shutter: {
    minHeight: 60,
    borderRadius: 999,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
  },
  shutterRecording: {
    backgroundColor: "#8a1f1f",
  },
  shutterLabel: {
    color: colors.white,
    fontWeight: "800",
    fontSize: 16,
  },
  disabled: {
    opacity: 0.45,
  },
  tip: {
    position: "absolute",
    alignSelf: "center",
    bottom: 12,
    backgroundColor: "rgba(20,12,10,0.72)",
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  tipText: {
    color: colors.white,
    fontWeight: "700",
    fontSize: 13,
  },
});
