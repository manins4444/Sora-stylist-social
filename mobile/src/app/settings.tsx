import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import * as Linking from "expo-linking";
import { SafeAreaView } from "react-native-safe-area-context";
import { fetchOnboarding, fetchSocialStatus, saveOnboarding, startSocialConnect } from "@/api/client";
import { clearSession } from "@/api/session-store";
import type { SocialStatus } from "@/api/types";
import { TabBar } from "@/components/TabBar";
import { Button, ErrorText, Eyebrow, Field, Muted, Title } from "@/components/ui";
import { registerPhonePush } from "@/lib/push";
import { colors, radius } from "@/theme";

export default function SettingsScreen() {
  const [status, setStatus] = useState<SocialStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [captures, setCaptures] = useState("2");
  const [posts, setPosts] = useState("1");
  const [bookingUrl, setBookingUrl] = useState("");
  const [salonBookingUrl, setSalonBookingUrl] = useState("");

  const load = useCallback(async () => {
    setError(null);
    try {
      const [social, profile] = await Promise.all([fetchSocialStatus(), fetchOnboarding()]);
      setStatus(social);
      setName(profile.name);
      setEmail(profile.email);
      setPhone(profile.phone);
      setCaptures(String(profile.dailyCaptureGoal));
      setPosts(String(profile.dailyPostGoal));
      setBookingUrl(profile.bookingUrl);
      setSalonBookingUrl(profile.salonBookingUrl);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load settings.");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function connect(platform: "instagram" | "facebook" | "tiktok") {
    setError(null);
    try {
      const url = await startSocialConnect(platform);
      await Linking.openURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Connect is not ready yet. You can still share from this phone.");
    }
  }

  async function saveGoals() {
    setError(null);
    try {
      await saveOnboarding({
        name,
        email,
        phone,
        dailyCaptureGoal: Number(captures),
        dailyPostGoal: Number(posts),
        bookingUrl,
      });
      setNotice("Saved.");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save.");
    }
  }

  async function signOut() {
    await clearSession();
    router.replace("/login");
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Eyebrow>Salon Sora</Eyebrow>
        <Title>Settings</Title>
        <Muted>Connect once. The salon keeps the connection and renews it.</Muted>
        {error ? <ErrorText>{error}</ErrorText> : null}
        {notice ? <Muted>{notice}</Muted> : null}
        <ConnectionCard
          title="Instagram"
          connected={Boolean(status?.instagram)}
          detail={status?.instagram?.username ? `Connected as ${status.instagram.username}` : "Not connected yet."}
          onPress={() => void connect("instagram")}
        />
        <ConnectionCard
          title="Facebook"
          connected={Boolean(status?.facebook)}
          detail={status?.facebook?.username ? `Connected as ${status.facebook.username}` : "Not connected yet."}
          onPress={() => void connect("facebook")}
        />
        <ConnectionCard
          title="TikTok"
          connected={Boolean(status?.tiktok)}
          detail={status?.tiktok ? "Connected." : "Not connected yet."}
          onPress={() => void connect("tiktok")}
        />
        <View style={styles.card}>
          <Text style={styles.h2}>Meevo</Text>
          <Muted>{status?.meevo.connected ? "Connected" : "Not connected"}</Muted>
          <Muted>{status?.meevo.message ?? "Appointment import stays in place until Meevo issues official API access."}</Muted>
        </View>
        <View style={styles.card}>
          <Text style={styles.h2}>Your details</Text>
          <Field label="Name" value={name} onChangeText={setName} />
          <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
          <Field label="Before-and-afters each day" value={captures} onChangeText={setCaptures} keyboardType="number-pad" />
          <Field label="Posts each day" value={posts} onChangeText={setPosts} keyboardType="number-pad" />
          <Field
            label="Your booking link"
            value={bookingUrl}
            onChangeText={setBookingUrl}
            autoCapitalize="none"
            placeholder={salonBookingUrl || "Leave blank to use the salon booking page"}
          />
          <Muted>Leave this blank to use the salon booking page.</Muted>
          <Button label="Save" onPress={() => void saveGoals()} />
        </View>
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

function ConnectionCard({
  title,
  connected,
  detail,
  onPress,
}: {
  title: string;
  connected: boolean;
  detail: string;
  onPress: () => void;
}) {
  return (
    <View style={styles.card}>
      <Text style={styles.h2}>{title}</Text>
      <Muted>{connected ? "Connected" : "Not connected"}</Muted>
      <Muted>{detail}</Muted>
      <Button label={connected ? `Connect ${title} again` : `Connect ${title}`} onPress={onPress} />
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingBottom: 24, gap: 10 },
  card: {
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radius.card,
    padding: 18,
    gap: 8,
  },
  h2: { fontSize: 22, fontWeight: "600", color: colors.ink },
});
