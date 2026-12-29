import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { fetchDashboard, saveDashboardPreferences } from "@/api/client";
import type { DashboardReport } from "@/api/types";
import { TabBar } from "@/components/TabBar";
import { Button, ErrorText, Eyebrow, Field, Muted, Title } from "@/components/ui";
import { colors, radius } from "@/theme";

function countLabel(value: number | null, empty: string): string {
  return value == null ? empty : String(value);
}

export default function DashboardScreen() {
  const [report, setReport] = useState<DashboardReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [saved, setSaved] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setReport(await fetchDashboard());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load your report.");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function save(channel: string, weeklyOptOut = false) {
    setError(null);
    setSaved(false);
    try {
      await saveDashboardPreferences({ channel, email, phone, weeklyOptOut });
      setSaved(true);
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save that choice.");
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Eyebrow>Your posts</Eyebrow>
        <Title>My posts</Title>
        <Muted>A simple look at what you posted and how those posts are doing.</Muted>
        {error ? <ErrorText>{error}</ErrorText> : null}
        {report ? (
          <View style={styles.card}>
            <Text style={styles.stat}>{report.posts} posts this week</Text>
            <Text>Last week: {report.lastWeekPosts} posts.</Text>
            {report.engagementReady ? (
              <Text>
                Likes {countLabel(report.likes, "not in yet")}. Comments {countLabel(report.comments, "not in yet")}. Views{" "}
                {countLabel(report.views, "not available")}. Shares {countLabel(report.shares, "not available")}.
              </Text>
            ) : (
              <Muted>Engagement is not in yet. Connect Instagram or TikTok, then check again after a post has been up for a while.</Muted>
            )}
          </View>
        ) : null}
        {(report?.notices.find((notice) => notice.href?.startsWith("/capture/")) ?? report?.notices[0]) ? (
          <View style={styles.card}>
            <Text style={styles.h2}>{(report?.notices.find((notice) => notice.href?.startsWith("/capture/")) ?? report?.notices[0])!.title}</Text>
            <Text>{(report?.notices.find((notice) => notice.href?.startsWith("/capture/")) ?? report?.notices[0])!.body}</Text>
            {(report?.notices.find((notice) => notice.href?.startsWith("/capture/")) ?? report?.notices[0])!.href?.startsWith("/capture/") ? (
              <Button
                label="Open this before and after"
                onPress={() =>
                  router.push((report?.notices.find((notice) => notice.href?.startsWith("/capture/")) ?? report?.notices[0])!.href as `/capture/${string}`)
                }
              />
            ) : null}
          </View>
        ) : null}
        <View style={styles.card}>
          <Text style={styles.h2}>Photo tips</Text>
          {(report?.tips ?? ["Take a before and after, then come back for tips."]).map((tip) => (
            <Text key={tip}>{tip}</Text>
          ))}
          {report?.comparedWithSalon ? <Muted>These tips compare your shots with the stronger posts across the salon. Other stylists cannot see your client photos.</Muted> : null}
        </View>
        <View style={styles.card}>
          <Text style={styles.h2}>Weekly message</Text>
          <Muted>Choose how you want the weekly note. You can turn it off any time.</Muted>
          <Field label="Email" placeholder="Optional" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
          <Field label="Phone" placeholder="Optional" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <Button label="Email me" kind="secondary" onPress={() => void save("email")} />
          <Button label="Text me" kind="secondary" onPress={() => void save("sms")} />
          <Button label="No weekly message" kind="secondary" onPress={() => void save("none", true)} />
          {saved ? <Text style={styles.ok}>Saved.</Text> : null}
        </View>
      </ScrollView>
      <TabBar current="posts" />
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
  stat: { fontSize: 28, fontWeight: "700", color: colors.ink },
  h2: { fontSize: 22, fontWeight: "600", color: colors.ink },
  ok: { color: colors.good, fontWeight: "800" },
});
