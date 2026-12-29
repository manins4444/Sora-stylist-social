import { useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import * as Linking from "expo-linking";
import { SafeAreaView } from "react-native-safe-area-context";
import { saveOnboarding, startSocialConnect } from "@/api/client";
import { Button, ErrorText, Eyebrow, Field, Muted, Title } from "@/components/ui";
import { colors } from "@/theme";

const STEPS = ["profile", "instagram", "facebook", "tiktok", "meevo", "captures", "posts"] as const;
type Step = (typeof STEPS)[number];

export default function OnboardingScreen() {
  const [step, setStep] = useState<Step>("profile");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [captures, setCaptures] = useState(2);
  const [posts, setPosts] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function next() {
    const following = STEPS[STEPS.indexOf(step) + 1];
    if (following) setStep(following);
  }

  async function save(body: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      await saveOnboarding(body);
      return true;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save that.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function connect(platform: "instagram" | "facebook" | "tiktok") {
    setError(null);
    try {
      await Linking.openURL(await startSocialConnect(platform));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Connect is not ready yet. You can skip for now.");
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.content}>
        <Eyebrow>First sign-in</Eyebrow>
        <Title>Set up your chair</Title>
        {error ? <ErrorText>{error}</ErrorText> : null}
        {step === "profile" ? (
          <View style={styles.stack}>
            <Text style={styles.h2}>Your name, phone, and email</Text>
            <Muted>Phone and email are stored encrypted and reused for the weekly report.</Muted>
            <Field label="Name" value={name} onChangeText={setName} />
            <Field label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
            <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
            <Button
              label="Continue"
              disabled={busy}
              onPress={() => {
                void save({ name, phone, email }).then((ok) => {
                  if (ok) next();
                });
              }}
            />
          </View>
        ) : null}
        {step === "instagram" || step === "facebook" || step === "tiktok" ? (
          <View style={styles.stack}>
            <Text style={styles.h2}>Connect {step === "instagram" ? "Instagram" : step === "facebook" ? "Facebook" : "TikTok"}</Text>
            <Muted>This opens the official sign-in. The app never asks for that password.</Muted>
            <Button label={`Connect ${step === "instagram" ? "Instagram" : step === "facebook" ? "Facebook" : "TikTok"}`} onPress={() => void connect(step)} />
            <Button label="Skip for now" kind="secondary" onPress={next} />
          </View>
        ) : null}
        {step === "meevo" ? (
          <View style={styles.stack}>
            <Text style={styles.h2}>Meevo appointments</Text>
            <Muted>
              Meevo does not offer a stylist sign-in. The salon can use the official read-only API after Millennium Systems issues credentials. Until then, the imported appointment report stays in place. No Meevo password is stored.
            </Muted>
            <Button label="Skip for now" kind="secondary" onPress={next} />
          </View>
        ) : null}
        {step === "captures" ? (
          <View style={styles.stack}>
            <Text style={styles.h2}>How many before-and-afters each day?</Text>
            {[1, 2, 3, 4, 5].map((value) => (
              <Button key={value} label={String(value)} kind="secondary" selected={captures === value} onPress={() => setCaptures(value)} />
            ))}
            <Button
              label="Continue"
              disabled={busy}
              onPress={() => {
                void save({ dailyCaptureGoal: captures }).then((ok) => {
                  if (ok) next();
                });
              }}
            />
          </View>
        ) : null}
        {step === "posts" ? (
          <View style={styles.stack}>
            <Text style={styles.h2}>How many posts each day?</Text>
            {[1, 2, 3, 4, 5].map((value) => (
              <Button key={value} label={String(value)} kind="secondary" selected={posts === value} onPress={() => setPosts(value)} />
            ))}
            <Button
              label="Finish"
              disabled={busy}
              onPress={() => {
                void save({ dailyPostGoal: posts, finish: true }).then((ok) => {
                  if (ok) router.replace("/today");
                });
              }}
            />
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 20, paddingBottom: 48, gap: 10 },
  stack: { gap: 10 },
  h2: { fontSize: 24, fontWeight: "600", color: colors.ink },
});
