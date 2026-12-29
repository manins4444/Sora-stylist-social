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
import { ReelPreview } from "@/components/ReelPreview";
import { ShareTools } from "@/components/ShareTools";
import { SlideToPost } from "@/components/SlideToPost";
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
import { captionWithContact } from "@/lib/cta";
import { previewAspect } from "@/lib/look";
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
  const [sliderOpen, setSliderOpen] = useState(false);
  const [shareStep, setShareStep] = useState<"instagram" | "tiktok">("instagram");
  const [shareNote, setShareNote] = useState<string | null>(null);
  const [connected, setConnected] = useState({ facebook: false, instagram: false, tiktok: false });
  const [checked, setChecked] = useState({ facebook: true, instagram: true, tiktok: true });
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
        setConnected({
          facebook: Boolean(status.facebook && status.facebookReady),
          instagram: Boolean(status.instagram && status.instagramReady),
          tiktok: Boolean(status.tiktok && status.tiktokReady),
        }),
      )
      .catch(() => setConnected({ facebook: false, instagram: false, tiktok: false }));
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

  function postCaption() {
    if (!view) return captionText;
    return captionWithContact(view.chosenText ?? captionText, { ...view.contact, cta: view.look?.cta });
  }

  function screenCaption() {
    const bookingUrl = view?.contact?.bookingUrl;
    let text = postCaption();
    if (bookingUrl) text = text.replaceAll(bookingUrl, "").replace(/Book Now:\s*/g, "");
    return captionPreview(text);
  }

  async function shareOne(platform: "facebook" | "instagram" | "tiktok") {
    if (!view) return "cancelled" as const;
    const caption = postCaption();
    try {
      await Clipboard.setStringAsync(caption);
      setCopied(true);
    } catch {
      setCopied(false);
    }
    if (connected[platform]) {
      try {
        const direct = await publishPost(view.appointmentId, platform);
        if (direct.mode === "posted" && direct.view) {
          applyView(direct.view);
          return "posted" as const;
        }
      } catch {
        // Fall through to the phone share sheet.
      }
    }
    const plan = sharePlan(view);
    const version = plan.primaryKind === "reel" ? view.reelVersion : view.compositeVersion;
    const uri = await downloadMedia(view.appointmentId, plan.primaryKind, version, plan.primaryName);
    const title = platform === "facebook" ? "Share to Facebook" : platform === "tiktok" ? "Share to TikTok" : "Share to Instagram";
    let outcome: "handed_off" | "downloaded" | "cancelled" = "downloaded";
    if (Platform.OS === "web") {
      outcome = await shareOnWeb(uri, plan.primaryName, plan.primaryMime, title);
    } else if (await Sharing.isAvailableAsync()) {
      try {
        await Sharing.shareAsync(uri, shareSheetOptions(plan.primaryName, plan.primaryMime, title));
        outcome = "handed_off";
      } catch {
        outcome = "cancelled";
      }
    }
    const channel = platform === "facebook" ? "facebook_share_sheet" : platform === "tiktok" ? "tiktok_share_sheet" : "instagram_share_sheet";
    applyView(await recordShare(view.appointmentId, outcome, channel));
    return outcome;
  }

  async function postChecked() {
    if (!view) return;
    const platforms = (["facebook", "instagram", "tiktok"] as const).filter((platform) => checked[platform]);
    if (platforms.length === 0) {
      setError("Check at least one place to post.");
      return;
    }
    setBusy(true);
    setError(null);
    setShareNote(null);
    try {
      const notes: string[] = [];
      for (const platform of platforms) {
        const result = await shareOne(platform);
        if (result === "cancelled") {
          notes.push(`Stopped before ${platform === "facebook" ? "Facebook" : platform === "tiktok" ? "TikTok" : "Instagram"}.`);
          break;
        }
        notes.push(
          result === "posted"
            ? `Posted to ${platform === "facebook" ? "Facebook" : platform === "tiktok" ? "TikTok" : "Instagram"}.`
            : `Opened the share sheet for ${platform === "facebook" ? "Facebook" : platform === "tiktok" ? "TikTok" : "Instagram"}.`,
        );
      }
      setShareNote(notes.join(" "));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not post.");
    } finally {
      setBusy(false);
    }
  }

  async function shareTo(platform: "instagram" | "tiktok" | "both" | "connected") {
    if (!view) return;
    setBusy(true);
    setError(null);
    setShareNote(null);
    const caption = postCaption();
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
        {step === "share" || step === "shared" ? (
          <Text style={styles.shareTitle}>
            {view.clientFirstName} · {view.serviceName}
          </Text>
        ) : (
          <>
            <Text style={styles.title}>
              {view.clientFirstName}
              {"\n"}
              {view.serviceName}
            </Text>
            <Muted>{view.timeLabel}</Muted>
          </>
        )}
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
            <Text style={styles.h2}>The words for this post</Text>
            <Muted>The app already picked words. Tap another set if you want different words.</Muted>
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
                <Text style={styles.captionBody}>{variant.text}</Text>
              </Pressable>
            ))}
            <Text style={styles.choiceLabel}>Or type your own words</Text>
            <TextInput multiline value={captionText} onChangeText={setCaptionText} style={styles.textarea} />
            <Button label="Use these words" disabled={busy || !captionId} onPress={() => void choose()} />
            <Button label="Back to the picture" kind="secondary" onPress={() => setOverride(null)} />
          </View>
        ) : null}

        {step === "share" || step === "shared" ? (
          <View style={styles.stack}>
            {sliderOpen && beforeUri && afterUri ? <CompareSlider beforeUri={beforeUri} afterUri={afterUri} /> : null}
            {!sliderOpen && reelUri ? <ReelPreview uri={reelUri} /> : null}
            {!sliderOpen && !reelUri && compositeUri ? (
              <Image
                source={{ uri: compositeUri }}
                style={[styles.side, styles.shareSide, { aspectRatio: previewAspect(view.look?.shape) }]}
                resizeMode="contain"
              />
            ) : null}
            {view.manualTakedown ? (
              <ErrorText>Consent was withdrawn. Delete the post by hand. This app cannot remove it.</ErrorText>
            ) : null}
            {!view.manualTakedown ? (
              <View style={styles.shareControls}>
                <View style={styles.checkRow}>
                  {(["facebook", "instagram", "tiktok"] as const).map((platform) => (
                    <Pressable
                      key={platform}
                      style={styles.check}
                      onPress={() => setChecked((current) => ({ ...current, [platform]: !current[platform] }))}
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: checked[platform] }}
                      accessibilityLabel={platform === "facebook" ? "Facebook" : platform === "instagram" ? "Instagram" : "TikTok"}
                    >
                      <View style={[styles.box, checked[platform] ? styles.boxOn : null]}>
                        {checked[platform] ? <Text style={styles.checkMark}>✓</Text> : null}
                      </View>
                      <Text style={styles.checkLabel}>
                        {platform === "facebook" ? "Facebook" : platform === "instagram" ? "Instagram" : "TikTok"}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                {(["facebook", "instagram", "tiktok"] as const).some((platform) => checked[platform] && !connected[platform]) ? (
                  <Text style={styles.shareHint}>Accounts that are not connected will open this phone’s share sheet.</Text>
                ) : null}
                <SlideToPost disabled={busy} onPost={() => void postChecked()} />
              </View>
            ) : null}
            <Text style={styles.captionPreview} numberOfLines={4}>
              {screenCaption()}
            </Text>
            {view.contact ? (
              <View>
                <Text style={styles.captionPreview}>{view.contact.salonName}</Text>
                <Text style={styles.captionPreview}>{view.contact.phone}</Text>
                <Text style={styles.captionPreview}>Book Now with {view.contact.stylistName || "your stylist"}</Text>
                <Text style={styles.captionPreview}>{view.look?.cta || "Contact me to learn more."}</Text>
              </View>
            ) : null}
            {copied ? <Text style={styles.ok}>The words were copied. Paste them if the other app asks.</Text> : null}
            {shareNote ? <Text style={styles.ok}>{shareNote}</Text> : null}
            {step === "shared" && shareStep === "instagram" ? <Text style={styles.ok}>This share was saved.</Text> : null}
            <ShareTools
              view={view}
              beforeUri={beforeUri}
              afterUri={afterUri}
              beforeLabel={beforeLabel}
              afterLabel={afterLabel}
              sliderOpen={sliderOpen}
              busy={busy}
              onBeforeLabel={setBeforeLabel}
              onAfterLabel={setAfterLabel}
              onLook={(next) => void changeLook(next)}
              onAction={(action) => void runLookAction(action)}
              onCompare={() => setSliderOpen((open) => !open)}
              onPrivateLink={() => {
                void createShareLink(view.appointmentId)
                  .then(async (url) => {
                    await Clipboard.setStringAsync(url);
                    setShareNote("Private link copied. It stops working if the client takes consent back.");
                  })
                  .catch((cause) => setError(cause instanceof Error ? cause.message : "Could not make that link."));
              }}
              onSave={(kind) => void download(kind)}
              onCaption={() => setOverride("caption")}
              onRemember={() => void saveDefaultLook({ ...(view.look ?? {}) })}
            />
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
  shareTitle: { fontSize: 22, lineHeight: 26, fontWeight: "700", color: colors.ink },
  lead: { marginVertical: 8, color: colors.ink },
  stack: { gap: 10, marginTop: 8 },
  release: { backgroundColor: "#faf6f1", borderRadius: 16, padding: 12, color: colors.ink, lineHeight: 22 },
  choice: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44 },
  choiceLabel: { fontWeight: "700", color: colors.ink, flex: 1 },
  radio: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.line },
  radioOn: { borderColor: colors.accent, backgroundColor: colors.accent },
  shareControls: { gap: 8 },
  checkRow: { flexDirection: "row", justifyContent: "space-between", gap: 8 },
  check: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, flex: 1 },
  box: {
    width: 28,
    height: 28,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.ink,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  boxOn: { backgroundColor: colors.white, borderColor: colors.accent },
  checkMark: { color: colors.accent, fontSize: 20, fontWeight: "800", lineHeight: 22 },
  checkLabel: { fontWeight: "700", color: colors.ink, fontSize: 14 },
  shareHint: { color: colors.ink, fontSize: 14, lineHeight: 18 },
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
  captionBody: { fontSize: 17, lineHeight: 24, color: colors.ink },
  captionPreview: { fontSize: 17, lineHeight: 24, color: colors.ink },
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
  shareSide: { maxHeight: 280, alignSelf: "center" },
  ok: { color: colors.good, fontWeight: "800" },
  h2: { fontSize: 24, fontWeight: "600" },
  hiddenCamera: { height: 0, overflow: "hidden", opacity: 0 },
});
