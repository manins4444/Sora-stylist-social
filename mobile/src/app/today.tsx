import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { fetchToday, startWalkIn } from "@/api/client";
import { clearSession } from "@/api/session-store";
import type { TodayBook, TodayCard } from "@/api/types";
import { Button, ErrorText, Eyebrow, Field, Muted, Title } from "@/components/ui";
import { appointmentActionLabel } from "@/lib/flow";
import { registerPhonePush } from "@/lib/push";
import { colors, radius } from "@/theme";

export default function TodayScreen() {
  const [book, setBook] = useState<TodayBook | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [clientFirstName, setClientFirstName] = useState("");
  const [serviceName, setServiceName] = useState("");
  const [starting, setStarting] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setBook(await fetchToday());
      void registerPhonePush(false).catch(() => undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load today's book.");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function refresh() {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }

  async function signOut() {
    await clearSession();
    router.replace("/login");
  }

  async function start() {
    setStarting(true);
    setError(null);
    try {
      const view = await startWalkIn({ clientFirstName, serviceName });
      router.push(`/capture/${view.appointmentId}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not start the capture.");
    } finally {
      setStarting(false);
    }
  }

  function openCard(card: TodayCard) {
    if (card.status === "cancelled") return;
    router.push(`/capture/${card.id}`);
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.content}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void refresh()} />}
      >
        <View style={styles.topbar}>
          <View>
            <Eyebrow>Salon Sora</Eyebrow>
            <Title>Today</Title>
          </View>
          <Button label="Sign out" kind="ghost" onPress={() => void signOut()} />
        </View>
        {book ? <Muted>{book.label}</Muted> : null}
        {book ? <Text style={styles.name}>{book.stylistName}</Text> : null}
        {book?.role === "manager" ? (
          <Muted>Manager desk stays on the web app. You can still start a Before & After from this phone.</Muted>
        ) : null}
        <Button label="Your posts" kind="secondary" onPress={() => router.push("/dashboard")} />
        <Button label="Instagram and TikTok" kind="secondary" onPress={() => router.push("/accounts")} />
        <Button label="Save recent pictures" kind="secondary" onPress={() => router.push("/recent")} />
        <Button label="Turn on phone notices" kind="secondary" onPress={() => void registerPhonePush(true).catch(() => undefined)} />

        <View style={styles.hot}>
          <Eyebrow>No appointment needed</Eyebrow>
          <Text style={styles.h2}>Start Before & After</Text>
          <Muted>Walk-in, unbooked visit, or a quick test. Leave the fields blank to start right away.</Muted>
          <Field label="Client first name" placeholder="Optional" value={clientFirstName} onChangeText={setClientFirstName} autoCapitalize="words" />
          <Field
            label="Service"
            placeholder="Optional, defaults to Walk-in"
            value={serviceName}
            onChangeText={setServiceName}
          />
          {book?.services.length ? <Muted>Salon services: {book.services.join(", ")}</Muted> : null}
          <Button label={starting ? "Starting…" : "Start Before & After"} disabled={starting} onPress={() => void start()} />
        </View>

        {error ? <ErrorText>{error}</ErrorText> : null}

        <Text style={styles.h2}>Up next</Text>
        {!book || book.upcoming.length === 0 ? <Muted>No photo reminder due right now.</Muted> : null}
        {book?.upcoming.map((card) => (
          <Pressable key={card.id} style={styles.hot} onPress={() => openCard(card)}>
            <Text style={styles.time}>{card.time}</Text>
            <Text style={styles.strong}>{card.due ? `Take a before photo of ${card.name}` : `${card.name} is coming up`}</Text>
            <Text>{card.service}</Text>
          </Pressable>
        ))}

        <Text style={styles.h2}>Today</Text>
        {book && book.appointments.length === 0 ? <Muted>No appointments on your book today.</Muted> : null}
        {book?.appointments.map((card) => (
          <Pressable key={card.id} style={styles.appt} onPress={() => openCard(card)}>
            <Text style={styles.time}>{card.time}</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.strong}>{card.name}</Text>
              <Text>{card.service}</Text>
            </View>
            <Text style={[styles.chip, card.upNext ? styles.chipNow : null]}>{appointmentActionLabel(card)}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingBottom: 48, gap: 8 },
  topbar: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-start" },
  name: { fontSize: 16, color: colors.ink, marginBottom: 8 },
  h2: { fontSize: 26, color: colors.ink, fontWeight: "600", marginTop: 12 },
  hot: {
    backgroundColor: colors.hot,
    borderColor: colors.hotLine,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 18,
    gap: 10,
    marginTop: 8,
  },
  appt: {
    backgroundColor: colors.paper,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 16,
    marginTop: 8,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    minHeight: 84,
  },
  time: { fontSize: 20, color: colors.ink, fontWeight: "600", width: 92 },
  strong: { fontSize: 18, fontWeight: "700", color: colors.ink },
  chip: {
    backgroundColor: "#f6efe8",
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 8,
    overflow: "hidden",
    fontWeight: "800",
    color: colors.muted,
    fontSize: 12,
  },
  chipNow: {
    backgroundColor: "#f3d7cc",
    color: colors.accentDark,
  },
});
