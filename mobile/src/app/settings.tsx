import { useState } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { clearSession } from "@/api/session-store";
import { TabBar } from "@/components/TabBar";
import { Button, ErrorText, Eyebrow, Muted, Title } from "@/components/ui";
import { registerPhonePush } from "@/lib/push";
import { colors } from "@/theme";

export default function SettingsScreen() {
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function signOut() {
    await clearSession();
    router.replace("/login");
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Eyebrow>Salon Sora</Eyebrow>
        <Title>Settings</Title>
        <Muted>Accounts, saved pictures, and phone notices live here.</Muted>
        {error ? <ErrorText>{error}</ErrorText> : null}
        {notice ? <Muted>{notice}</Muted> : null}
        <Button label="Instagram and TikTok" kind="secondary" onPress={() => router.push("/accounts")} />
        <Button label="Save recent pictures" kind="secondary" onPress={() => router.push("/recent")} />
        <Button
          label="Turn on phone notices"
          kind="secondary"
          onPress={() => {
            setError(null);
            void registerPhonePush(true)
              .then(() => setNotice("Phone notices are on if this phone allowed them."))
              .catch(() => setError("Could not turn on phone notices."));
          }}
        />
        <Button label="Sign out" kind="secondary" onPress={() => void signOut()} />
      </ScrollView>
      <TabBar current="settings" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingBottom: 24, gap: 10 },
});
