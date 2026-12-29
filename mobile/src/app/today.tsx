import { useCallback, useState } from "react";
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { fetchToday, startWalkIn } from "@/api/client";
import type { TodayBook, TodayCard } from "@/api/types";
import { TabBar } from "@/components/TabBar";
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
  const [detailsOpen, setDetailsOpen] = useState(false);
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

  async function start() {
    setStarting(true);
    setError(null);
    try {
      const current = book?.currentVisit;
      const typedName = clientFirstName.trim();
      const typedService = serviceName.trim();
      if (current && (!typedName || typedName === current.clientFirstName) && (!typedService || typedService === current.serviceName)) {
        router.push(`/capture/${current.appointmentId}`);
        setStarting(false);
        return;
      }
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
        <Eyebrow>Salon Sora</Eyebrow>
        <Title>Today</Title>
        {book ? <Muted>{book.stylistName}</Muted> : null}
        {book?.currentVisit ? (
          <Muted>
            {book.currentVisit.clientFirstName} is booked for {book.currentVisit.serviceName}. Start uses that visit.
          </Muted>
        ) : null}

        {book?.shareReminder ? (
          <View style={styles.hot}>
            <Text style={styles.strong}>{book.shareReminder.title}</Text>
            <Text>{book.shareReminder.body}</Text>
            <Button label="Open this before and after" onPress={() => router.push(`/capture/${book.shareReminder!.appointmentId}`)} />
          </View>
        ) : null}
        <Button label={starting ? "Starting…" : "Start Before & After"} disabled={starting} onPress={() => void start()} />
        <Pressable onPress={() => setDetailsOpen((open) => !open)} style={styles.link}>
          <Text style={styles.linkText}>{detailsOpen ? "Hide name and service" : "Add a client name or service"}</Text>
        </Pressable>
        {detailsOpen ? (
          <View style={styles.details}>
            <Field label="Client first name" placeholder="Optional" value={clientFirstName} onChangeText={setClientFirstName} autoCapitalize="words" />
            <Field label="Service" placeholder="Optional, defaults to Walk-in" value={serviceName} onChangeText={setServiceName} />
          </View>
        ) : null}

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

        <Text style={styles.h2}>Appointments</Text>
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
      <TabBar current="today" />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingBottom: 24, gap: 8 },
  h2: { fontSize: 26, color: colors.ink, fontWeight: "600", marginTop: 12 },
  link: { minHeight: 44, justifyContent: "center" },
  linkText: { color: colors.accent, fontWeight: "800", fontSize: 16 },
  details: { gap: 10 },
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
