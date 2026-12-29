import { useEffect, useMemo, useState } from "react";
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Clipboard from "expo-clipboard";
import * as Sharing from "expo-sharing";
import {
  authHeaderMap,
  fetchCapture,
  recordShare,
  saveCaption,
  saveConsent,
  uploadCapture,
} from "@/api/client";
import { apiBaseUrl } from "@/api/config";
import type { CaptureStep, CaptureView, CapturedMedia, Likeness } from "@/api/types";
import { CameraStage } from "@/components/CameraStage";
import { ReelPreview } from "@/components/ReelPreview";
import { SignaturePad } from "@/components/SignaturePad";
import { Button, ErrorText, Eyebrow, Muted } from "@/components/ui";
import { downloadMedia } from "@/lib/files";
import {
  canSaveConsent,
  captionStyleName,
  downloadName,
  ghostKind,
  ghostVersion,
  mediaUrl,
  releaseText,
  sharePlan,
  stepLabel,
} from "@/lib/flow";
import { colors, radius } from "@/theme";

export default function CaptureScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const appointmentId = Array.isArray(id) ? id[0] : id;
  const [view, setView] = useState<CaptureView | null>(null);
  const [override, setOverride] = useState<CaptureStep | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [agreed, setAgreed] = useState(false);
  const [likeness, setLikeness] = useState<Likeness>("face");
  const [signature, setSignature] = useState<string | null>(null);
  const [confirmDecline, setConfirmDecline] = useState(false);
  const [captionId, setCaptionId] = useState("");
  const [captionText, setCaptionText] = useState("");
  const [copied, setCopied] = useState(false);
  const [headers, setHeaders] = useState<Record<string, string>>({});
  const [compositeUri, setCompositeUri] = useState<string | null>(null);
  const [reelUri, setReelUri] = useState<string | null>(null);
  const [ghostUri, setGhostUri] = useState<string | null>(null);

  const step = override ?? view?.step ?? "before";

  function applyView(next: CaptureView) {
    setView(next);
    setOverride(null);
    const chosen = next.variants.find((item) => item.chosen) ?? next.variants[0];
    if (chosen) {
      setCaptionId(chosen.id);
      setCaptionText(next.chosenText ?? chosen.text);
    }
  }

  useEffect(() => {
    if (!appointmentId) return;
    void authHeaderMap().then(setHeaders);
    void fetchCapture(appointmentId)
      .then(applyView)
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Could not open this visit."));
  }, [appointmentId]);

  useEffect(() => {
    if (!view) return;
    const kind = ghostKind(view);
    if (!kind) return;
    let cancelled = false;
    void downloadMedia(view.appointmentId, kind, ghostVersion(view), "ghost.jpg")
      .then((uri) => {
        if (!cancelled) setGhostUri(uri);
      })
      .catch(() => {
        if (!cancelled) setGhostUri(mediaUrl(apiBaseUrl(), view.appointmentId, kind, ghostVersion(view)));
      });
    return () => {
      cancelled = true;
    };
  }, [view]);

  useEffect(() => {
    if (!view || (view.step !== "share" && view.step !== "shared" && step !== "share" && step !== "shared")) return;
    if (view.reelVersion) {
      void downloadMedia(view.appointmentId, "reel", view.reelVersion, "transformation-reel.mp4").then(setReelUri).catch(() => undefined);
    } else if (view.compositeVersion) {
      void downloadMedia(view.appointmentId, "composite", view.compositeVersion, "before-after.jpg").then(setCompositeUri).catch(() => undefined);
    }
  }, [view, step]);

  async function upload(kind: "before" | "after", media: CapturedMedia) {
    if (!view) return;
    setBusy(true);
    setError(null);
    try {
      applyView(await uploadCapture(view.appointmentId, kind, media));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save that shot.");
    } finally {
      setBusy(false);
    }
  }

  async function grant() {
    if (!view || !signature) return;
    setBusy(true);
    setError(null);
    try {
      applyView(await saveConsent(view.appointmentId, { accepted: true, likeness, signature }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save consent.");
    } finally {
      setBusy(false);
    }
  }

  async function decline() {
    if (!view) return;
    setBusy(true);
    setError(null);
    try {
      applyView(await saveConsent(view.appointmentId, { accepted: false }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not record the decline.");
    } finally {
      setBusy(false);
    }
  }

  async function choose() {
    if (!view) return;
    setBusy(true);
    setError(null);
    try {
      applyView(await saveCaption(view.appointmentId, captionId, captionText.trim()));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the caption.");
    } finally {
      setBusy(false);
    }
  }

  async function share() {
    if (!view) return;
    setBusy(true);
    setError(null);
    const caption = view.chosenText ?? captionText;
    try {
      await Clipboard.setStringAsync(caption);
      setCopied(true);
    } catch {
      setCopied(false);
    }
    let outcome: "handed_off" | "downloaded" | "cancelled" = "downloaded";
    try {
      const plan = sharePlan(view);
      const version = plan.primaryKind === "reel" ? view.reelVersion : view.compositeVersion;
      const uri = await downloadMedia(view.appointmentId, plan.primaryKind, version, plan.primaryName);
      if (await Sharing.isAvailableAsync()) {
        try {
          await Sharing.shareAsync(uri, {
            mimeType: plan.primaryMime,
            dialogTitle: "Share to Instagram",
            UTI: plan.primaryKind === "reel" ? "public.mpeg-4" : "public.jpeg",
          });
          outcome = "handed_off";
        } catch {
          outcome = "cancelled";
        }
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not prepare the share.");
      setBusy(false);
      return;
    }
    try {
      applyView(await recordShare(view.appointmentId, outcome));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not log the share.");
    } finally {
      setBusy(false);
    }
  }

  async function download(kind: "before" | "after" | "composite" | "reel") {
    if (!view) return;
    const version =
      kind === "before" ? view.beforeVersion : kind === "after" ? view.afterVersion : kind === "composite" ? view.compositeVersion : view.reelVersion;
    const mediaType = kind === "before" ? view.beforeMediaType : kind === "after" ? view.afterMediaType : kind === "reel" ? "video" : "image";
    const uri = await downloadMedia(view.appointmentId, kind, version, downloadName(kind, mediaType));
    if (await Sharing.isAvailableAsync()) {
      await Sharing.shareAsync(uri);
    }
  }

  const ghostHeaders = useMemo(() => headers, [headers]);

  if (!view) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.content}>
          {error ? <ErrorText>{error}</ErrorText> : <Muted>Opening visit…</Muted>}
          <Button label="Today" kind="secondary" onPress={() => router.replace("/today")} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Pressable onPress={() => router.replace("/today")}>
          <Text style={styles.back}>Today</Text>
        </Pressable>
        <Eyebrow>{stepLabel(step)}</Eyebrow>
        <Text style={styles.title}>
          {view.clientFirstName}
          {"\n"}
          {view.serviceName}
        </Text>
        <Muted>{view.timeLabel}</Muted>
        {error ? <ErrorText>{error}</ErrorText> : null}

        {step === "before" ? (
          <CameraStage shutterLabel="Take before photo" ghostUri={null} busy={busy} onCapture={(media) => void upload("before", media)} />
        ) : null}

        {step === "consent" ? (
          <View style={styles.stack}>
            <Text style={styles.release}>{releaseText("Salon Sora")}</Text>
            <Pressable style={styles.choice} onPress={() => setLikeness("face")}>
              <View style={[styles.radio, likeness === "face" ? styles.radioOn : null]} />
              <Text style={styles.choiceLabel}>Face is in the photo</Text>
            </Pressable>
            <Pressable style={styles.choice} onPress={() => setLikeness("back_of_head")}>
              <View style={[styles.radio, likeness === "back_of_head" ? styles.radioOn : null]} />
              <Text style={styles.choiceLabel}>Back of the head only</Text>
            </Pressable>
            <Pressable style={styles.check} onPress={() => setAgreed((value) => !value)}>
              <View style={[styles.box, agreed ? styles.boxOn : null]} />
              <Text style={styles.choiceLabel}>The client has read this and agrees.</Text>
            </Pressable>
            <SignaturePad onChange={setSignature} />
            <Button
              label="Save consent"
              disabled={!canSaveConsent({ agreed, signature, likeness }) || busy}
              onPress={() => void grant()}
            />
            {confirmDecline ? (
              <View style={styles.card}>
                <Text>Delete the photos and stop? Nothing will be shared.</Text>
                <Button label="Yes, delete photos" kind="danger" disabled={busy} onPress={() => void decline()} />
                <Button label="Go back" kind="secondary" onPress={() => setConfirmDecline(false)} />
              </View>
            ) : (
              <Button label="Client declines" kind="secondary" onPress={() => setConfirmDecline(true)} />
            )}
            <Button label="Retake before photo" kind="secondary" onPress={() => setOverride("before")} />
          </View>
        ) : null}

        {step === "after" ? (
          <View>
            <Text style={styles.lead}>Line up the same chair, distance, and angle with the faded before shot.</Text>
            <CameraStage
              shutterLabel="Take after photo"
              ghostUri={ghostUri}
              ghostHeaders={ghostHeaders}
              busy={busy}
              onCapture={(media) => void upload("after", media)}
            />
          </View>
        ) : null}

        {step === "caption" ? (
          <View style={styles.stack}>
            {view.variants.map((variant) => (
              <Pressable
                key={variant.id}
                style={[styles.caption, variant.id === captionId ? styles.captionOn : null]}
                onPress={() => {
                  setCaptionId(variant.id);
                  setCaptionText(variant.text);
                }}
              >
                <Text style={styles.captionStyle}>{captionStyleName(variant.style)}</Text>
                <Text>{variant.text}</Text>
              </Pressable>
            ))}
            <Text style={styles.choiceLabel}>Edit the caption</Text>
            <TextInput
              multiline
              value={captionText}
              onChangeText={setCaptionText}
              style={styles.textarea}
            />
            <Button label="Use this caption" disabled={busy || !captionId} onPress={() => void choose()} />
            <Button label="Retake after photo" kind="secondary" onPress={() => setOverride("after")} />
          </View>
        ) : null}

        {step === "share" || step === "shared" ? (
          <View style={styles.stack}>
            {reelUri ? <ReelPreview uri={reelUri} /> : null}
            {!reelUri && compositeUri ? <Image source={{ uri: compositeUri }} style={styles.side} /> : null}
            <Text>{view.chosenText}</Text>
            {view.honestEdit ? <Text style={styles.ok}>Same lighting fix on both shots. No beauty filter.</Text> : null}
            {view.manualTakedown ? (
              <ErrorText>Consent was withdrawn. Delete the Instagram post by hand. This app cannot remove it.</ErrorText>
            ) : null}
            {copied ? <Text style={styles.ok}>Caption copied. Instagram needs you to paste it.</Text> : null}
            {step === "shared" ? <Text style={styles.ok}>This share was logged.</Text> : null}
            {step === "share" && !view.manualTakedown ? (
              <Button label="Share to Instagram" disabled={busy} onPress={() => void share()} />
            ) : null}
            {view.reelVersion ? <Button label="Download the reel" kind="secondary" onPress={() => void download("reel")} /> : null}
            <Button label="Download the side-by-side" kind="secondary" onPress={() => void download("composite")} />
            <Button label="Download before" kind="secondary" onPress={() => void download("before")} />
            <Button label="Download after" kind="secondary" onPress={() => void download("after")} />
          </View>
        ) : null}

        {step === "declined" ? (
          <View style={styles.card}>
            <Text style={styles.h2}>The client declined.</Text>
            <Text>Photos from this visit were deleted and will not be shared.</Text>
          </View>
        ) : null}

        {step === "withdrawn" ? (
          <View style={styles.card}>
            <Text style={styles.h2}>Consent was withdrawn.</Text>
            <Text>Photos stored here were deleted. If a post already went to Instagram, delete it in the Instagram app.</Text>
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingBottom: 48, gap: 8 },
  back: { fontWeight: "800", minHeight: 44, textAlignVertical: "center", color: colors.ink },
  title: { fontSize: 34, lineHeight: 36, fontWeight: "600", color: colors.ink },
  lead: { marginVertical: 8, color: colors.ink },
  stack: { gap: 10, marginTop: 8 },
  release: { backgroundColor: "#faf6f1", borderRadius: 16, padding: 12, color: colors.ink, lineHeight: 22 },
  choice: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 },
  choiceLabel: { fontWeight: "700", color: colors.ink, flex: 1 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.line },
  radioOn: { borderColor: colors.accent, backgroundColor: colors.accent },
  check: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  box: { width: 28, height: 28, borderRadius: 6, borderWidth: 2, borderColor: colors.line, backgroundColor: colors.white },
  boxOn: { backgroundColor: colors.accent, borderColor: colors.accent },
  card: {
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    padding: 18,
    gap: 10,
  },
  caption: {
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: 14,
    gap: 6,
  },
  captionOn: { borderColor: colors.accent },
  captionStyle: { color: colors.accent, fontWeight: "800", textTransform: "uppercase", letterSpacing: 0.6, fontSize: 12 },
  textarea: {
    minHeight: 140,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.white,
    padding: 12,
    textAlignVertical: "top",
  },
  side: { width: "100%", aspectRatio: 8 / 5, borderRadius: 18, backgroundColor: "#111" },
  ok: { color: colors.good, fontWeight: "800" },
  h2: { fontSize: 24, fontWeight: "600" },
});
