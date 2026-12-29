import { useRef, useState } from "react";
import { PanResponder, Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "@/theme";

export function SlideToPost({ disabled, onPost }: { disabled?: boolean; onPost: () => void }) {
  const [offset, setOffset] = useState(0);
  const width = useRef(280);
  const start = useRef(0);

  const responder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => !disabled,
      onMoveShouldSetPanResponder: () => !disabled,
      onPanResponderGrant: () => {
        start.current = offset;
      },
      onPanResponderMove: (_event, gesture) => {
        const next = Math.max(0, Math.min(width.current - 64, start.current + gesture.dx));
        setOffset(next);
      },
      onPanResponderRelease: (_event, gesture) => {
        const next = Math.max(0, Math.min(width.current - 64, start.current + gesture.dx));
        if (next > (width.current - 64) * 0.82) {
          setOffset(0);
          onPost();
          return;
        }
        setOffset(0);
      },
    }),
  ).current;

  return (
    <View style={styles.wrap}>
      <View
        style={[styles.track, disabled ? styles.disabled : null]}
        onLayout={(event) => {
          width.current = event.nativeEvent.layout.width;
        }}
        accessibilityRole="button"
        accessibilityLabel="Slide to post"
        accessibilityHint="Slide the circle to the right to post. If you use a screen reader, double tap to post."
        accessibilityState={{ disabled: Boolean(disabled) }}
        onAccessibilityTap={() => {
          if (!disabled) onPost();
        }}
      >
        <Text style={styles.label}>Slide to post</Text>
        <View style={[styles.thumb, { transform: [{ translateX: offset }] }]} {...responder.panHandlers}>
          <Text style={styles.thumbLabel}>Post</Text>
        </View>
      </View>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Post now"
        disabled={disabled}
        onPress={() => {
          if (!disabled) onPost();
        }}
        style={styles.alt}
      >
        <Text style={styles.altLabel}>Post now</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 8 },
  track: {
    minHeight: 72,
    borderRadius: 999,
    backgroundColor: colors.accent,
    justifyContent: "center",
    overflow: "hidden",
  },
  label: {
    color: colors.white,
    fontWeight: "800",
    fontSize: 20,
    textAlign: "center",
  },
  thumb: {
    position: "absolute",
    left: 6,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  thumbLabel: { color: colors.accent, fontWeight: "800" },
  disabled: { opacity: 0.45 },
  alt: { minHeight: 48, alignItems: "center", justifyContent: "center" },
  altLabel: { color: colors.accent, fontWeight: "800", fontSize: 16 },
});
