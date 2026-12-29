import { StyleSheet } from "react-native";
import { useVideoPlayer, VideoView } from "expo-video";

export function ReelPreview({ uri }: { uri: string }) {
  const player = useVideoPlayer(uri, (instance) => {
    instance.loop = false;
  });
  return <VideoView player={player} style={styles.video} nativeControls contentFit="contain" />;
}

const styles = StyleSheet.create({
  video: {
    width: "100%",
    aspectRatio: 9 / 16,
    borderRadius: 18,
    backgroundColor: "#111",
  },
});
