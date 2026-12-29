import { useState } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Sharing from "expo-sharing";
import { Directory, File, Paths } from "expo-file-system";
import { apiBaseUrl } from "@/api/config";
import { authHeaderMap } from "@/api/client";
import { Button, ErrorText, Eyebrow, Muted, Title } from "@/components/ui";
import { colors } from "@/theme";

export default function RecentScreen() {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function saveRecent() {
    setBusy(true);
    setError(null);
    try {
      const headers = await authHeaderMap();
      const folder = new Directory(Paths.cache, "sora-share");
      folder.create({ idempotent: true });
      const destination = new File(folder, "recent-comparisons.zip");
      const file = await File.downloadFileAsync(`${apiBaseUrl()}/api/exports/recent`, destination, { headers, idempotent: true });
      if (await Sharing.isAvailableAsync()) await Sharing.shareAsync(file.uri);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save recent pictures.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Button label="Today" kind="ghost" onPress={() => router.replace("/today")} />
        <Eyebrow>Your pictures</Eyebrow>
        <Title>Recent comparisons</Title>
        <Muted>Save your own recent before-and-after pictures together. Other stylists are not included.</Muted>
        {error ? <ErrorText>{error}</ErrorText> : null}
        <Button label={busy ? "Saving…" : "Save recent pictures"} disabled={busy} onPress={() => void saveRecent()} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingBottom: 48, gap: 10 },
});
