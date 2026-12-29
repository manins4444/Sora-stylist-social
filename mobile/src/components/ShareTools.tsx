import { useEffect, useState, type ReactNode } from "react";
import { Pressable, StyleSheet, Text, TextInput, View } from "react-native";
import { router } from "expo-router";
import type { CaptureView } from "@/api/types";
import { PhotoDrag } from "@/components/PhotoDrag";
import { Button, Muted } from "@/components/ui";
import { clampOffset, LAYOUT_CHOICES, LOOK_CHOICES, SHAPE_CHOICES } from "@/lib/look";
import { CTA_CHOICES } from "@/lib/cta";
import { SHARE_GROUPS, shareGroup, shareOption, type ShareGroupId, type ShareOptionId } from "@/lib/share-options";
import { colors, radius } from "@/theme";

export function ShareTools({
  view,
  beforeUri,
  afterUri,
  beforeLabel,
  afterLabel,
  sliderOpen,
  busy,
  onBeforeLabel,
  onAfterLabel,
  onLook,
  onAction,
  onCompare,
  onPrivateLink,
  onSave,
  onCaption,
  onRemember,
}: {
  view: CaptureView;
  beforeUri: string | null;
  afterUri: string | null;
  beforeLabel: string;
  afterLabel: string;
  sliderOpen: boolean;
  busy: boolean;
  onBeforeLabel: (value: string) => void;
  onAfterLabel: (value: string) => void;
  onLook: (next: Record<string, unknown>) => void;
  onAction: (action: "undo" | "reset" | "enhance") => void;
  onCompare: () => void;
  onPrivateLink: () => void;
  onSave: (kind: "before" | "after" | "composite" | "reel") => void;
  onCaption: () => void;
  onRemember: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState<ShareGroupId | null>(null);
  const [picked, setPicked] = useState<ShareOptionId | null>(null);
  const [help, setHelp] = useState<string | null>(null);
  const [helpKey, setHelpKey] = useState(0);

  useEffect(() => {
    if (!help) return;
    const timer = setTimeout(() => setHelp(null), 4000);
    return () => clearTimeout(timer);
  }, [help, helpKey]);

  function openGroup(id: ShareGroupId) {
    const next = shareGroup(id);
    setHelp(next.help);
    setHelpKey((value) => value + 1);
    if (next.options.length === 1) {
      choose(next.options[0]!);
      return;
    }
    setGroup(id);
  }

  function choose(id: ShareOptionId) {
    setOpen(false);
    setGroup(null);
    setPicked(id);
    setHelp(shareOption(id).help);
    setHelpKey((value) => value + 1);
    if (id === "caption") onCaption();
    if (id === "compare") onCompare();
    if (id === "privateLink") onPrivateLink();
    if (id === "connections") router.push("/settings");
    if (id === "tiktokHelp") router.push("/tiktok-setup");
    if (id === "undo") onAction("undo");
    if (id === "reset") onAction("reset");
    if (id === "light") onAction("enhance");
    if (id === "remember") onRemember();
  }

  return (
    <View style={styles.wrap}>
      <Pressable
        style={styles.picker}
        onPress={() => {
          setOpen((value) => !value);
          setGroup(null);
        }}
        accessibilityRole="button"
      >
        <Text style={styles.pickerLabel}>{open ? "Close" : "Change something"}</Text>
      </Pressable>
      {open && !group ? (
        <View style={styles.list}>
          {SHARE_GROUPS.map((item) => (
            <Pressable key={item.id} style={styles.item} onPress={() => openGroup(item.id)}>
              <Text style={styles.itemLabel}>{item.label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {open && group ? (
        <View style={styles.list}>
          <Pressable style={styles.item} onPress={() => setGroup(null)}>
            <Text style={styles.itemLabel}>Back</Text>
          </Pressable>
          {shareGroup(group).options.map((id) => (
            <Pressable key={id} style={styles.item} onPress={() => choose(id)}>
              <Text style={styles.itemLabel}>{shareOption(id).label}</Text>
            </Pressable>
          ))}
        </View>
      ) : null}
      {help ? (
        <View style={styles.help}>
          <Text style={styles.helpText}>{help}</Text>
        </View>
      ) : null}
      {picked === "cta" ? (
        <ChoiceList>
          {CTA_CHOICES.map((choice) => (
            <Button key={choice} label={choice} kind="secondary" selected={(view.look?.cta ?? CTA_CHOICES[0]) === choice} onPress={() => onLook({ cta: choice })} />
          ))}
        </ChoiceList>
      ) : null}
      {picked === "look" ? (
        <ChoiceList>
          {LOOK_CHOICES.map((choice) => (
            <Button
              key={choice.id}
              label={choice.plain}
              kind="secondary"
              selected={view.look?.template === choice.id}
              onPress={() => onLook({ template: choice.id })}
            />
          ))}
        </ChoiceList>
      ) : null}
      {picked === "shape" ? (
        <ChoiceList>
          {SHAPE_CHOICES.map((choice) => (
            <Button key={choice.id} label={choice.label} kind="secondary" selected={view.look?.shape === choice.id} onPress={() => onLook({ shape: choice.id })} />
          ))}
        </ChoiceList>
      ) : null}
      {picked === "layout" ? (
        <ChoiceList>
          {LAYOUT_CHOICES.map((choice) => (
            <Button key={choice.id} label={choice.label} kind="secondary" selected={view.look?.layout === choice.id} onPress={() => onLook({ layout: choice.id })} />
          ))}
        </ChoiceList>
      ) : null}
      {picked === "labels" ? (
        <Button
          label={view.look?.labels === false ? "Show the words" : "Hide the words"}
          kind="secondary"
          disabled={busy}
          onPress={() => onLook({ labels: view.look?.labels === false })}
        />
      ) : null}
      {picked === "words" ? (
        <ChoiceList>
          <TextInput value={beforeLabel} onChangeText={onBeforeLabel} placeholder="Before" style={styles.input} />
          <TextInput value={afterLabel} onChangeText={onAfterLabel} placeholder="After" style={styles.input} />
          <Button label="Save these words" disabled={busy} onPress={() => onLook({ beforeLabel, afterLabel })} />
        </ChoiceList>
      ) : null}
      {picked === "wordStyle" ? (
        <ChoiceList>
          <Button label="Plain words" kind="secondary" selected={view.look?.labelStyle !== "bubble"} onPress={() => onLook({ labelStyle: "classic" })} />
          <Button label="Soft words" kind="secondary" selected={view.look?.labelStyle === "bubble"} onPress={() => onLook({ labelStyle: "bubble" })} />
        </ChoiceList>
      ) : null}
      {picked === "wordPlace" ? (
        <ChoiceList>
          <Button label="Words at the top" kind="secondary" selected={view.look?.labelPosition === "top"} onPress={() => onLook({ labelPosition: "top" })} />
          <Button label="Words at the bottom" kind="secondary" selected={view.look?.labelPosition !== "top"} onPress={() => onLook({ labelPosition: "bottom" })} />
        </ChoiceList>
      ) : null}
      {picked === "moveBefore" && beforeUri ? (
        <PhotoDrag
          label="Drag the before photo"
          uri={beforeUri}
          onMove={(dx, dy) =>
            onLook({
              offsetBeforeX: clampOffset((view.look?.offsetBeforeX ?? 0) + dx),
              offsetBeforeY: clampOffset((view.look?.offsetBeforeY ?? 0) + dy),
            })
          }
        />
      ) : null}
      {picked === "moveAfter" && afterUri ? (
        <PhotoDrag
          label="Drag the after photo"
          uri={afterUri}
          onMove={(dx, dy) =>
            onLook({
              offsetAfterX: clampOffset((view.look?.offsetAfterX ?? 0) + dx),
              offsetAfterY: clampOffset((view.look?.offsetAfterY ?? 0) + dy),
            })
          }
        />
      ) : null}
      {picked === "zoom" ? (
        <ChoiceList>
          <Button label="Make the before photo bigger" kind="secondary" onPress={() => onLook({ zoomBefore: Math.min(200, (view.look?.zoomBefore ?? 100) + 10) })} />
          <Button label="Make the after photo bigger" kind="secondary" onPress={() => onLook({ zoomAfter: Math.min(200, (view.look?.zoomAfter ?? 100) + 10) })} />
          <Button label="Start the size over" kind="secondary" onPress={() => onLook({ zoomBefore: 100, zoomAfter: 100, offsetBeforeX: 0, offsetBeforeY: 0, offsetAfterX: 0, offsetAfterY: 0 })} />
        </ChoiceList>
      ) : null}
      {picked === "divider" ? (
        <ChoiceList>
          <Button label="Dark line" kind="secondary" onPress={() => onLook({ dividerColor: "#1c1614" })} />
          <Button label="Light line" kind="secondary" onPress={() => onLook({ dividerColor: "#ffffff" })} />
          <Button label="Salon color line" kind="secondary" onPress={() => onLook({ dividerColor: "#7d2e3a" })} />
        </ChoiceList>
      ) : null}
      {picked === "background" ? (
        <ChoiceList>
          <Button label="Dark background" kind="secondary" onPress={() => onLook({ background: "solid", backgroundColor: "#1c1614" })} />
          <Button label="Light background" kind="secondary" onPress={() => onLook({ background: "solid", backgroundColor: "#f3eee7" })} />
          <Button label="Soft blurred background" kind="secondary" onPress={() => onLook({ background: "blur" })} />
        </ChoiceList>
      ) : null}
      {picked === "swap" ? <Button label="Swap the photos" kind="secondary" onPress={() => onLook({ swapped: !view.look?.swapped })} /> : null}
      {picked === "salonName" ? (
        <Button label={view.look?.watermark ? "Hide the salon name" : "Show the salon name"} kind="secondary" onPress={() => onLook({ watermark: !view.look?.watermark })} />
      ) : null}
      {null}
      {picked === "quality" ? (
        <ChoiceList>
          <Button label="Standard quality" kind="secondary" selected={view.look?.quality !== "high"} onPress={() => onLook({ quality: "standard" })} />
          <Button label="Higher quality" kind="secondary" selected={view.look?.quality === "high"} onPress={() => onLook({ quality: "high" })} />
        </ChoiceList>
      ) : null}
      {picked === "compare" ? <Muted>{sliderOpen ? "Drag across the picture to compare." : "The finished picture is showing."}</Muted> : null}
      {picked === "pictureOrVideo" ? (
        <ChoiceList>
          <Button label="Make a picture" kind="secondary" onPress={() => onLook({ output: "picture" })} />
          <Button
            label="Make a short video"
            kind="secondary"
            onPress={() => onLook({ output: "video", videoStyle: view.beforeMediaType === "video" && view.afterMediaType === "video" ? "reel" : "wipe" })}
          />
        </ChoiceList>
      ) : null}
      {picked === "videoChange" ? (
        <ChoiceList>
          <Button label="Slide from before to after" kind="secondary" onPress={() => onLook({ output: "video", videoStyle: "wipe" })} />
          <Button label="Fade from before to after" kind="secondary" onPress={() => onLook({ output: "video", videoStyle: "fade" })} />
        </ChoiceList>
      ) : null}
      {picked === "videoLength" ? (
        <ChoiceList>
          <Button label="5 seconds" kind="secondary" onPress={() => onLook({ output: "video", videoSeconds: 5 })} />
          <Button label="10 seconds" kind="secondary" onPress={() => onLook({ output: "video", videoSeconds: 10 })} />
          <Button label="15 seconds" kind="secondary" onPress={() => onLook({ output: "video", videoSeconds: 15 })} />
        </ChoiceList>
      ) : null}
      {picked === "save" ? (
        <ChoiceList>
          {view.reelVersion ? <Button label="Save the short video" kind="secondary" onPress={() => onSave("reel")} /> : null}
          <Button label="Save the picture" kind="secondary" onPress={() => onSave("composite")} />
          <Button label="Save the before photo" kind="secondary" onPress={() => onSave("before")} />
          <Button label="Save the after photo" kind="secondary" onPress={() => onSave("after")} />
        </ChoiceList>
      ) : null}
    </View>
  );
}

function ChoiceList({ children }: { children: ReactNode }) {
  return <View style={styles.choices}>{children}</View>;
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  picker: {
    minHeight: 60,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  pickerLabel: { fontSize: 18, fontWeight: "800", color: colors.ink },
  list: {
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    backgroundColor: colors.paper,
    overflow: "hidden",
  },
  item: { minHeight: 56, justifyContent: "center", paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: colors.line },
  itemLabel: { fontSize: 18, fontWeight: "700", color: colors.ink },
  help: { backgroundColor: "#faf6f1", borderRadius: 16, padding: 14 },
  helpText: { fontSize: 17, lineHeight: 24, color: colors.ink },
  choices: { gap: 10 },
  input: {
    minHeight: 56,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    fontSize: 18,
  },
});
