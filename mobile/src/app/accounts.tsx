import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import * as Linking from "expo-linking";
import { SafeAreaView } from "react-native-safe-area-context";
import { fetchSocialStatus, startSocialConnect } from "@/api/client";
import type { SocialStatus } from "@/api/types";
import { Button, ErrorText, Eyebrow, Muted, Title } from "@/components/ui";
import { colors, radius } from "@/theme";

export default function AccountsScreen() {
  const [status, setStatus] = useState<SocialStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setStatus(await fetchSocialStatus());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load your accounts.");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function connect(platform: "instagram" | "tiktok") {
    setError(null);
    try {
      const url = await startSocialConnect(platform);
      await Linking.openURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Connect is not ready yet. You can still share from this phone.");
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Button label="Today" kind="ghost" onPress={() => router.replace("/today")} />
        <Eyebrow>Your accounts</Eyebrow>
        <Title>Connect once</Title>
        <Muted>Connect your own Instagram and TikTok. After that, the app can post for you when those apps allow it. Until then, you share from this phone.</Muted>
        {error ? <ErrorText>{error}</ErrorText> : null}
        <View style={styles.card}>
          <Text style={styles.h2}>Instagram</Text>
          <Muted>{status?.instagram ? `Connected${status.instagram.username ? ` as ${status.instagram.username}` : ""}.` : "Not connected yet."}</Muted>
          {!status?.instagramReady ? <Muted>Direct Instagram posting is not turned on yet. Sharing from this phone still works.</Muted> : null}
          <Button label={status?.instagram ? "Connect Instagram again" : "Connect Instagram"} onPress={() => void connect("instagram")} />
        </View>
        <View style={styles.card}>
          <Text style={styles.h2}>TikTok</Text>
          <Muted>{status?.tiktok ? "Connected." : "Not connected yet."}</Muted>
          {!status?.tiktokReady ? <Muted>Direct TikTok posting is not turned on yet. Sharing from this phone still works.</Muted> : null}
          <Button label={status?.tiktok ? "Connect TikTok again" : "Connect TikTok"} onPress={() => void connect("tiktok")} />
          <Button label="I need a TikTok account" kind="secondary" onPress={() => router.push("/tiktok-setup")} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingBottom: 48, gap: 10 },
  card: {
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    padding: 18,
    gap: 10,
  },
  h2: { fontSize: 22, fontWeight: "600", color: colors.ink },
});
