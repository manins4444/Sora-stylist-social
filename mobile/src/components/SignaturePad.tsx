import { useRef, useState } from "react";
import { Platform, StyleSheet, View, type GestureResponderEvent, type ViewInstance } from "react-native";
import Svg, { Path } from "react-native-svg";
import { captureRef } from "react-native-view-shot";
import { Button } from "@/components/ui";
import { colors } from "@/theme";

type Point = { x: number; y: number };

function toPath(points: Point[]): string {
  if (points.length === 0) return "";
  return points.map((point, index) => `${index === 0 ? "M" : "L"}${point.x.toFixed(1)} ${point.y.toFixed(1)}`).join(" ");
}

function pointFrom(event: GestureResponderEvent): Point {
  return { x: event.nativeEvent.locationX, y: event.nativeEvent.locationY };
}

function pngFromStrokes(strokes: Point[][], width: number, height: number): string | null {
  if (Platform.OS !== "web" || typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  const context = canvas.getContext("2d");
  if (!context) return null;
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.strokeStyle = "#1c1614";
  context.lineWidth = 3.5;
  context.lineCap = "round";
  context.lineJoin = "round";
  for (const stroke of strokes) {
    if (stroke.length === 0) continue;
    context.beginPath();
    context.moveTo(stroke[0]!.x, stroke[0]!.y);
    for (const point of stroke.slice(1)) context.lineTo(point.x, point.y);
    context.stroke();
  }
  return canvas.toDataURL("image/png");
}

export function SignaturePad({ onChange }: { onChange: (dataUrl: string | null) => void }) {
  const padRef = useRef<ViewInstance | null>(null);
  const [strokes, setStrokes] = useState<Point[][]>([]);
  const [live, setLive] = useState<Point[]>([]);
  const current = useRef<Point[]>([]);
  const strokesRef = useRef<Point[][]>([]);
  const sizeRef = useRef({ width: 320, height: 160 });

  async function publish(next: Point[][]) {
    if (next.length === 0) {
      onChange(null);
      return;
    }
    const webPng = pngFromStrokes(next, sizeRef.current.width, sizeRef.current.height);
    if (webPng) {
      onChange(webPng);
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, 40));
    try {
      const dataUrl = await captureRef(padRef, { format: "png", quality: 1, result: "data-uri" });
      onChange(typeof dataUrl === "string" ? dataUrl : null);
    } catch {
      onChange(null);
    }
  }

  function grant(event: GestureResponderEvent) {
    current.current = [pointFrom(event)];
    setLive(current.current);
  }

  function move(event: GestureResponderEvent) {
    current.current = [...current.current, pointFrom(event)];
    setLive(current.current);
  }

  function release() {
    const finished = current.current;
    current.current = [];
    setLive([]);
    if (finished.length === 0) return;
    const next = [...strokesRef.current, finished];
    strokesRef.current = next;
    setStrokes(next);
    void publish(next);
  }

  function clear() {
    strokesRef.current = [];
    current.current = [];
    setStrokes([]);
    setLive([]);
    onChange(null);
  }

  const drawn = live.length > 0 ? [...strokes, live] : strokes;

  return (
    <View style={styles.wrap}>
      <View
        ref={padRef}
        collapsable={false}
        style={styles.pad}
        onLayout={(event) => {
          sizeRef.current = { width: event.nativeEvent.layout.width, height: event.nativeEvent.layout.height };
        }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderGrant={grant}
        onResponderMove={move}
        onResponderRelease={release}
        accessibilityLabel="Client signature"
      >
        <Svg width="100%" height="100%">
          {drawn.map((stroke, index) => (
            <Path
              key={`${index}-${toPath(stroke)}`}
              d={toPath(stroke)}
              stroke={colors.ink}
              strokeWidth={3.5}
              fill="none"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ))}
        </Svg>
      </View>
      <Button label="Clear signature" kind="secondary" onPress={clear} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 10 },
  pad: {
    height: 160,
    backgroundColor: colors.white,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.line,
    overflow: "hidden",
  },
});
