import { useEffect, useState } from "react";
import { Image, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { router, useLocalSearchParams } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Clipboard from "expo-clipboard";
import * as Sharing from "expo-sharing";
import {
  createShareLink,
  fetchCapture,
  fetchSocialStatus,
  lookAction,
  publishPost,
  recordShare,
  saveCaption,
  saveConsent,
  saveDefaultLook,
  saveLook,
  uploadCapture,
} from "@/api/client";
import type { CaptureStep, CaptureView, CapturedMedia, Likeness } from "@/api/types";
import { CameraStage } from "@/components/CameraStage";
import { CompareSlider } from "@/components/CompareSlider";
import { PhotoDrag } from "@/components/PhotoDrag";
import { ReelPreview } from "@/components/ReelPreview";
import { SignaturePad } from "@/components/SignaturePad";
import { Button, ErrorText, Eyebrow, Muted } from "@/components/ui";
import { downloadMedia } from "@/lib/files";
import {
  canSaveConsent,
  captionPreview,
  captionStyleName,
  downloadName,
  ghostKind,
  ghostVersion,
  releaseText,
  sharePlan,
  stepLabel,
} from "@/lib/flow";
import { clampOffset, LAYOUT_CHOICES, LOOK_CHOICES, outputLabel, previewAspect, SHAPE_CHOICES } from "@/lib/look";
import { shareSheetOptions } from "@/lib/share";
import { shareOnWeb } from "@/lib/web-share";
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
  const [compositeUri, setCompositeUri] = useState<string | null>(null);
  const [reelUri, setReelUri] = useState<string | null>(null);
  const [ghostUri, setGhostUri] = useState<string | null>(null);
  const [beforeUri, setBeforeUri] = useState<string | null>(null);
  const [afterUri, setAfterUri] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [sliderOpen, setSliderOpen] = useState(false);
  const [shareStep, setShareStep] = useState<"instagram" | "tiktok">("instagram");
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [captionOpen, setCaptionOpen] = useState(false);
  const [bothConnected, setBothConnected] = useState(false);
  const [beforeLabel, setBeforeLabel] = useState("Before");
  const [afterLabel, setAfterLabel] = useState("After");

  const step = override ?? view?.step ?? "before";

  function applyView(next: CaptureView) {
    setView(next);
    setOverride(null);
    const chosen = next.variants.find((item) => item.chosen) ?? next.variants[0];
    if (chosen) {
      setCaptionId(chosen.id);
      setCaptionText(next.chosenText ?? chosen.text);
    }
    if (next.look?.beforeLabel) setBeforeLabel(next.look.beforeLabel);
    if (next.look?.afterLabel) setAfterLabel(next.look.afterLabel);
  }

  useEffect(() => {
    if (!appointmentId) return;
    void fetchCapture(appointmentId)
      .then(applyView)
      .catch((cause) => setError(cause instanceof Error ? cause.message : "Could not open this visit."));
    void fetchSocialStatus()
      .then((status) =>
        setBothConnected(
          Boolean(
            (status.instagram && status.instagramReady) ||
              (status.tiktok && status.tiktokReady) ||
              (status.facebook && status.facebookReady),
          ),
        ),
      )
      .catch(() => setBothConnected(false));
  }, [appointmentId]);

  useEffect(() => {
    if (!view) return;
    const kind = ghostKind(view);
    if (!kind) return;
    let cancelled = false;
    void downloadMedia(view.appointmentId, kind, ghostVersion(view), `ghost-${ghostVersion(view) ?? "1"}.jpg`)
      .then((uri) => {
        if (!cancelled) setGhostUri(uri);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load the before shot overlay.");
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
    if (view.beforeVersion) {
      void downloadMedia(view.appointmentId, view.beforeMediaType === "video" ? "before_poster" : "before", view.beforePosterVersion ?? view.beforeVersion, "before-preview.jpg")
        .then(setBeforeUri)
        .catch(() => undefined);
    }
    if (view.afterVersion) {
      void downloadMedia(view.appointmentId, view.afterMediaType === "video" ? "after_poster" : "after", view.afterPosterVersion ?? view.afterVersion, "after-preview.jpg")
        .then(setAfterUri)
        .catch(() => undefined);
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

  async function changeLook(next: Record<string, unknown>) {
    if (!view) return;
    setBusy(true);
    setError(null);
    try {
      applyView(await saveLook(view.appointmentId, { ...(view.look ?? {}), ...next }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update the look.");
    } finally {
      setBusy(false);
    }
  }

  async function runLookAction(action: "undo" | "reset" | "enhance") {
    if (!view) return;
    setBusy(true);
    setError(null);
    try {
      applyView(await lookAction(view.appointmentId, action));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not update the look.");
    } finally {
      setBusy(false);
    }
  }

  async function shareTo(platform: "instagram" | "tiktok" | "both" | "connected") {
    if (!view) return;
    setBusy(true);
    setError(null);
    setShareNote(null);
    const caption = view.chosenText ?? captionText;
    try {
      await Clipboard.setStringAsync(caption);
      setCopied(true);
    } catch {
      setCopied(false);
    }
    try {
      const direct = await publishPost(view.appointmentId, platform);
      if ((direct.mode === "posted" || direct.mode === "partial") && direct.view) {
        applyView(direct.view);
        setShareNote(platform === "both" || platform === "connected" ? "Posted to the connected accounts." : platform === "instagram" ? "Posted to Instagram." : "Posted to TikTok.");
        setShareStep(platform === "instagram" ? "tiktok" : "instagram");
        setBusy(false);
        return;
      }
      if (direct.reason) setShareNote(direct.reason);
    } catch {
      // Direct posting is optional. Fall through to the phone share sheet.
    }
    let outcome: "handed_off" | "downloaded" | "cancelled" = "downloaded";
    try {
      const plan = sharePlan(view);
      const version = plan.primaryKind === "reel" ? view.reelVersion : view.compositeVersion;
      const uri = await downloadMedia(view.appointmentId, plan.primaryKind, version, plan.primaryName);
      if (Platform.OS === "web") {
        outcome = await shareOnWeb(
          uri,
          plan.primaryName,
          plan.primaryMime,
          platform === "tiktok" ? "Share to TikTok" : "Share to Instagram",
        );
      } else if (await Sharing.isAvailableAsync()) {
        try {
          await Sharing.shareAsync(
            uri,
            shareSheetOptions(plan.primaryName, plan.primaryMime, platform === "tiktok" ? "Share to TikTok" : "Share to Instagram"),
          );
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
      applyView(await recordShare(view.appointmentId, outcome, platform === "tiktok" ? "tiktok_share_sheet" : "instagram_share_sheet"));
      if (platform === "instagram" && outcome !== "cancelled") setShareStep("tiktok");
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

        {step === "before" || step === "consent" || step === "after" ? (
          <View style={step === "consent" ? styles.hiddenCamera : null}>
            {step === "after" ? <Text style={styles.lead}>Line up the same chair, distance, and angle with the faded before shot.</Text> : null}
            <CameraStage
              shutterLabel={step === "after" ? "Take after photo" : "Take before photo"}
              ghostUri={step === "after" ? ghostUri : null}
              busy={busy}
              onCapture={(media) => void upload(step === "after" ? "after" : "before", media)}
            />
          </View>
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
            <SignaturePad onChange={setSignature} />
            <Button
              label="Client agrees"
              disabled={!canSaveConsent({ agreed: true, signature, likeness }) || busy}
              onPress={() => {
                setAgreed(true);
                void grant();
              }}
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

        {null}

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
            <Text style={styles.h2}>{outputLabel(view.output, Boolean(view.reelVersion))}</Text>
            <Muted>This is ready to share. The app already picked the usual salon look.</Muted>
            {sliderOpen && beforeUri && afterUri ? <CompareSlider beforeUri={beforeUri} afterUri={afterUri} /> : null}
            {!sliderOpen && reelUri ? <ReelPreview uri={reelUri} /> : null}
            {!sliderOpen && !reelUri && compositeUri ? (
              <Image source={{ uri: compositeUri }} style={[styles.side, { aspectRatio: previewAspect(view.look?.shape) }]} resizeMode="contain" />
            ) : null}
            {view.manualTakedown ? (
              <ErrorText>Consent was withdrawn. Delete the post by hand. This app cannot remove it.</ErrorText>
            ) : null}
            {!view.manualTakedown && shareStep === "instagram" && bothConnected ? (
              <Button label="Post to connected accounts" disabled={busy} onPress={() => void shareTo("connected")} />
            ) : null}
            {!view.manualTakedown && shareStep === "instagram" && !bothConnected ? (
              <Button label="Share to Instagram" disabled={busy} onPress={() => void shareTo("instagram")} />
            ) : null}
            {!view.manualTakedown && shareStep === "tiktok" ? (
              <Button label="Now send to TikTok" disabled={busy} onPress={() => void shareTo("tiktok")} />
            ) : null}
            <Text numberOfLines={captionOpen ? undefined : 2}>{captionOpen ? view.chosenText : captionPreview(view.chosenText)}</Text>
            <Button label={captionOpen ? "Hide full caption" : "Show full caption"} kind="ghost" onPress={() => setCaptionOpen((open) => !open)} />
            <Button label="Change caption" kind="secondary" onPress={() => setOverride("caption")} />
            {view.honestEdit ? <Text style={styles.ok}>Same lighting fix on both shots. No beauty filter.</Text> : null}
            {copied ? <Text style={styles.ok}>Caption copied. Paste it if the other app asks.</Text> : null}
            {shareNote ? <Text style={styles.ok}>{shareNote}</Text> : null}
            {step === "shared" && shareStep === "instagram" ? <Text style={styles.ok}>This share was logged.</Text> : null}
            {shareStep === "tiktok" ? (
              <Button label="I need a TikTok account" kind="secondary" onPress={() => router.push("/tiktok-setup")} />
            ) : null}
            <Button label={moreOpen ? "Hide extra choices" : "More options"} kind="secondary" onPress={() => setMoreOpen((open) => !open)} />
            {moreOpen ? (
              <View style={styles.card}>
                <Text style={styles.h2}>Look</Text>
                <Muted>
                  Now using {LOOK_CHOICES.find((choice) => choice.id === view.look?.template)?.label ?? "Classic"} and{" "}
                  {SHAPE_CHOICES.find((choice) => choice.id === view.look?.shape)?.label ?? "Tall post"}.
                </Muted>
                {LOOK_CHOICES.map((choice) => (
                  <Button
                    key={choice.id}
                    label={`${choice.label} · ${choice.plain}`}
                    kind="secondary"
                    selected={view.look?.template === choice.id}
                    onPress={() => void changeLook({ template: choice.id })}
                  />
                ))}
                <Text style={styles.h2}>Shape</Text>
                {SHAPE_CHOICES.map((choice) => (
                  <Button
                    key={choice.id}
                    label={choice.label}
                    kind="secondary"
                    selected={view.look?.shape === choice.id}
                    onPress={() => void changeLook({ shape: choice.id })}
                  />
                ))}
                <Text style={styles.h2}>Layout</Text>
                {LAYOUT_CHOICES.map((choice) => (
                  <Button
                    key={choice.id}
                    label={choice.label}
                    kind="secondary"
                    selected={view.look?.layout === choice.id}
                    onPress={() => void changeLook({ layout: choice.id })}
                  />
                ))}
                <Button label={view.look?.labels === false ? "Show Before and After words" : "Hide Before and After words"} kind="secondary" onPress={() => void changeLook({ labels: view.look?.labels === false })} />
                <TextInput value={beforeLabel} onChangeText={setBeforeLabel} placeholder="Before" style={styles.textarea} />
                <TextInput value={afterLabel} onChangeText={setAfterLabel} placeholder="After" style={styles.textarea} />
                <Button label="Save these words" kind="secondary" onPress={() => void changeLook({ beforeLabel, afterLabel })} />
                <Button label="Classic words" kind="secondary" onPress={() => void changeLook({ labelStyle: "classic" })} />
                <Button label="Soft words" kind="secondary" onPress={() => void changeLook({ labelStyle: "bubble" })} />
                <Button label="Words at the top" kind="secondary" onPress={() => void changeLook({ labelPosition: "top" })} />
                <Button label="Words at the bottom" kind="secondary" onPress={() => void changeLook({ labelPosition: "bottom" })} />
                <Button label="Zoom before in" kind="secondary" onPress={() => void changeLook({ zoomBefore: Math.min(200, (view.look?.zoomBefore ?? 100) + 10) })} />
                <Button label="Zoom after in" kind="secondary" onPress={() => void changeLook({ zoomAfter: Math.min(200, (view.look?.zoomAfter ?? 100) + 10) })} />
                {beforeUri ? (
                  <PhotoDrag
                    label="Drag the before photo"
                    uri={beforeUri}
                    onMove={(dx, dy) =>
                      void changeLook({
                        offsetBeforeX: clampOffset((view.look?.offsetBeforeX ?? 0) + dx),
                        offsetBeforeY: clampOffset((view.look?.offsetBeforeY ?? 0) + dy),
                      })
                    }
                  />
                ) : null}
                {afterUri ? (
                  <PhotoDrag
                    label="Drag the after photo"
                    uri={afterUri}
                    onMove={(dx, dy) =>
                      void changeLook({
                        offsetAfterX: clampOffset((view.look?.offsetAfterX ?? 0) + dx),
                        offsetAfterY: clampOffset((view.look?.offsetAfterY ?? 0) + dy),
                      })
                    }
                  />
                ) : null}
                <Button label="Reset zoom and position" kind="secondary" onPress={() => void changeLook({ zoomBefore: 100, zoomAfter: 100, offsetBeforeX: 0, offsetBeforeY: 0, offsetAfterX: 0, offsetAfterY: 0 })} />
                <Button label="Dark divider" kind="secondary" onPress={() => void changeLook({ dividerColor: "#1c1614" })} />
                <Button label="Light divider" kind="secondary" onPress={() => void changeLook({ dividerColor: "#ffffff" })} />
                <Button label="Salon divider" kind="secondary" onPress={() => void changeLook({ dividerColor: "#7d2e3a" })} />
                <Button label="Dark background" kind="secondary" onPress={() => void changeLook({ background: "solid", backgroundColor: "#1c1614" })} />
                <Button label="Light background" kind="secondary" onPress={() => void changeLook({ background: "solid", backgroundColor: "#f3eee7" })} />
                <Button label="Soft blurred background" kind="secondary" onPress={() => void changeLook({ background: "blur" })} />
                <Button label="Swap before and after" kind="secondary" onPress={() => void changeLook({ swapped: !view.look?.swapped })} />
                <Button label="Undo last change" kind="secondary" onPress={() => void runLookAction("undo")} />
                <Button label="Reset the look" kind="secondary" onPress={() => void runLookAction("reset")} />
                <Button label="Even the light and framing" kind="secondary" onPress={() => void runLookAction("enhance")} />
                <Button label={view.look?.watermark ? "Hide salon name" : "Show salon name"} kind="secondary" onPress={() => void changeLook({ watermark: !view.look?.watermark })} />
                <Button label="Save this as my usual look" kind="secondary" onPress={() => void saveDefaultLook({ ...(view.look ?? {}) })} />
                <Button label="Standard quality" kind="secondary" onPress={() => void changeLook({ quality: "standard" })} />
                <Button label="Higher quality" kind="secondary" onPress={() => void changeLook({ quality: "high" })} />
                <Button label={sliderOpen ? "Show the finished picture" : "Slide to compare"} kind="secondary" onPress={() => setSliderOpen((open) => !open)} />
                <Button label="Make a picture" kind="secondary" onPress={() => void changeLook({ output: "picture" })} />
                <Button label="Make a short video" kind="secondary" onPress={() => void changeLook({ output: "video", videoStyle: view.beforeMediaType === "video" && view.afterMediaType === "video" ? "reel" : "wipe" })} />
                <Button label="Wipe from before to after" kind="secondary" onPress={() => void changeLook({ output: "video", videoStyle: "wipe" })} />
                <Button label="Fade from before to after" kind="secondary" onPress={() => void changeLook({ output: "video", videoStyle: "fade" })} />
                <Button label="5 second video" kind="secondary" onPress={() => void changeLook({ output: "video", videoSeconds: 5 })} />
                <Button label="10 second video" kind="secondary" onPress={() => void changeLook({ output: "video", videoSeconds: 10 })} />
                <Button label="15 second video" kind="secondary" onPress={() => void changeLook({ output: "video", videoSeconds: 15 })} />
                <Button
                  label="Copy a private compare link"
                  kind="secondary"
                  onPress={() => {
                    void createShareLink(view.appointmentId)
                      .then(async (url) => {
                        await Clipboard.setStringAsync(url);
                        setShareNote("Private link copied. It stops working if consent is withdrawn.");
                      })
                      .catch((cause) => setError(cause instanceof Error ? cause.message : "Could not make that link."));
                  }}
                />
                {view.reelVersion ? <Button label="Download the short video" kind="secondary" onPress={() => void download("reel")} /> : null}
                <Button label="Download the picture" kind="secondary" onPress={() => void download("composite")} />
                <Button label="Download before" kind="secondary" onPress={() => void download("before")} />
                <Button label="Download after" kind="secondary" onPress={() => void download("after")} />
                <Button label="Connections" kind="secondary" onPress={() => router.push("/settings")} />
              </View>
            ) : null}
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
  side: { width: "100%", borderRadius: 18, backgroundColor: "#111" },
  ok: { color: colors.good, fontWeight: "800" },
  h2: { fontSize: 24, fontWeight: "600" },
  hiddenCamera: { height: 0, overflow: "hidden", opacity: 0 },
});
