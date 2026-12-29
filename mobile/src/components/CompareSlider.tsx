import { useState } from "react";
import { Image, LayoutChangeEvent, StyleSheet, View } from "react-native";

export function CompareSlider({ beforeUri, afterUri }: { beforeUri: string; afterUri: string }) {
  const [width, setWidth] = useState(1);
  const [split, setSplit] = useState(0.5);

  function onLayout(event: LayoutChangeEvent) {
    setWidth(event.nativeEvent.layout.width || 1);
  }

  function move(locationX: number) {
    setSplit(Math.min(0.95, Math.max(0.05, locationX / width)));
  }

  return (
    <View
      style={styles.wrap}
      onLayout={onLayout}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={(event) => move(event.nativeEvent.locationX)}
      onResponderMove={(event) => move(event.nativeEvent.locationX)}
    >
      <Image source={{ uri: afterUri }} style={styles.image} />
      <View style={[styles.clip, { width: width * split }]}>
        <Image source={{ uri: beforeUri }} style={[styles.image, { width }]} />
      </View>
      <View style={[styles.handle, { left: width * split - 2 }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%", aspectRatio: 4 / 5, borderRadius: 18, overflow: "hidden", backgroundColor: "#111" },
  image: { width: "100%", height: "100%" },
  clip: { position: "absolute", left: 0, top: 0, bottom: 0, overflow: "hidden" },
  handle: { position: "absolute", top: 0, bottom: 0, width: 4, backgroundColor: "#fff" },
});
