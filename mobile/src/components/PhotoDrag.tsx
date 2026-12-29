import { useRef, useState } from "react";
import { Image, LayoutChangeEvent, StyleSheet, Text, View } from "react-native";
import { colors } from "@/theme";

export function PhotoDrag({
  label,
  uri,
  onMove,
}: {
  label: string;
  uri: string;
  onMove: (dx: number, dy: number) => void;
}) {
  const size = useRef({ width: 1, height: 1 });
  const start = useRef({ x: 0, y: 0 });
  const shiftRef = useRef({ x: 0, y: 0 });
  const [shift, setShift] = useState({ x: 0, y: 0 });

  function onLayout(event: LayoutChangeEvent) {
    size.current = {
      width: event.nativeEvent.layout.width || 1,
      height: event.nativeEvent.layout.height || 1,
    };
  }

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View
        style={styles.frame}
        onLayout={onLayout}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={(event) => {
          start.current = { x: event.nativeEvent.locationX, y: event.nativeEvent.locationY };
          shiftRef.current = { x: 0, y: 0 };
          setShift({ x: 0, y: 0 });
        }}
        onResponderMove={(event) => {
          const next = {
            x: event.nativeEvent.locationX - start.current.x,
            y: event.nativeEvent.locationY - start.current.y,
          };
          shiftRef.current = next;
          setShift(next);
        }}
        onResponderRelease={() => {
          const dx = (shiftRef.current.x / size.current.width) * 100;
          const dy = (shiftRef.current.y / size.current.height) * 100;
          setShift({ x: 0, y: 0 });
          if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
          onMove(dx, dy);
        }}
      >
        <Image source={{ uri }} style={[styles.image, { transform: [{ translateX: shift.x }, { translateY: shift.y }] }]} resizeMode="cover" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { fontWeight: "800", color: colors.ink },
  frame: { width: "100%", aspectRatio: 4 / 5, borderRadius: 16, overflow: "hidden", backgroundColor: "#111" },
  image: { width: "100%", height: "100%" },
});
