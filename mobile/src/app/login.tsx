import { useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { SafeAreaView } from "react-native-safe-area-context";
import { login } from "@/api/client";
import { saveSession } from "@/api/session-store";
import { Button, ErrorText, Eyebrow, Field, Muted, Title } from "@/components/ui";
import { isValidPin, normalizeStaffCode } from "@/lib/flow";
import { colors, radius } from "@/theme";

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "del"];

export default function LoginScreen() {
  const [staffCode, setStaffCode] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function press(key: string) {
    if (key === "del") {
      setPin((current) => current.slice(0, -1));
      return;
    }
    setPin((current) => (current.length >= 6 ? current : current + key));
  }

  async function onSubmit() {
    const code = normalizeStaffCode(staffCode);
    if (!code || !isValidPin(pin)) {
      setError("Enter your staff code and a 4 to 6 digit PIN.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await login(code, pin);
      await saveSession(result.token, result.session);
      router.replace(result.session.needsOnboarding ? "/onboarding" : "/today");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not sign in. Try again.");
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Eyebrow>Boca Raton</Eyebrow>
        <Title>Salon Sora</Title>
        <Muted>Before and after, from your phone to Instagram and TikTok.</Muted>
        <View style={styles.card}>
          <Field
            label="Staff code"
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="username"
            value={staffCode}
            onChangeText={setStaffCode}
          />
          <Field
            label="PIN"
            value={pin}
            onChangeText={(value) => setPin(value.replace(/\D/g, "").slice(0, 6))}
            keyboardType="number-pad"
            secureTextEntry
            autoComplete="password"
          />
          <View style={styles.keypad}>
            {KEYS.map((key) =>
              key === "" ? (
                <View key="gap" />
              ) : (
                <Pressable key={key} style={styles.key} onPress={() => press(key)}>
                  <Text style={styles.keyLabel}>{key === "del" ? "Delete" : key}</Text>
                </Pressable>
              ),
            )}
          </View>
          {error ? <ErrorText>{error}</ErrorText> : null}
          <Button label={busy ? "Signing in…" : "Sign in"} disabled={busy} onPress={() => void onSubmit()} />
        </View>
        <Muted>Nothing is posted until the client signs and you tap share.</Muted>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingBottom: 48, gap: 8 },
  card: {
    backgroundColor: colors.paper,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radius.card,
    padding: 18,
    marginVertical: 14,
    gap: 10,
  },
  keypad: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  key: {
    width: "31%",
    minHeight: 60,
    borderRadius: 999,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.white,
    alignItems: "center",
    justifyContent: "center",
  },
  keyLabel: {
    fontSize: 22,
    fontWeight: "700",
    color: colors.ink,
  },
});
