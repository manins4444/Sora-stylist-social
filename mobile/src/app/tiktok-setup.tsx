import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import * as Clipboard from "expo-clipboard";
import * as Linking from "expo-linking";
import { SafeAreaView } from "react-native-safe-area-context";
import { Button, Eyebrow, Field, Muted, Title } from "@/components/ui";
import { suggestedTikTokUsername } from "@/lib/look";
import { colors, radius } from "@/theme";

export default function TikTokSetupScreen() {
  const [name, setName] = useState("");
  const [copied, setCopied] = useState(false);
  const username = suggestedTikTokUsername(name || "stylist");

  async function copyAndOpen() {
    await Clipboard.setStringAsync(username);
    setCopied(true);
    await Linking.openURL("https://www.tiktok.com/signup");
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Button label="Back" kind="ghost" onPress={() => router.back()} />
        <Eyebrow>TikTok</Eyebrow>
        <Title>Make an account</Title>
        <Muted>TikTok does not let another app create the account for you. We can suggest a name, copy it, and open TikTok’s own signup page.</Muted>
        <Field label="Your name" placeholder="Alicia" value={name} onChangeText={setName} autoCapitalize="words" />
        <View style={styles.card}>
          <Text style={styles.h2}>Suggested username</Text>
          <Text style={styles.user}>{username}</Text>
          <Muted>Paste this on TikTok if you like it. You can change it there.</Muted>
        </View>
        <Button label="Copy name and open TikTok" onPress={() => void copyAndOpen()} />
        {copied ? <Muted>Username copied. After you finish on TikTok, come back and connect the account, or share from this phone.</Muted> : null}
        <Button label="I already made the account" kind="secondary" onPress={() => router.replace("/accounts")} />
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
    gap: 8,
  },
  h2: { fontSize: 22, fontWeight: "600", color: colors.ink },
  user: { fontSize: 28, fontWeight: "700", color: colors.ink },
});
