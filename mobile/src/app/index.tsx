import { useEffect } from "react";
import { ActivityIndicator, View } from "react-native";
import { router } from "expo-router";
import { fetchSession } from "@/api/client";
import { clearSession, readToken } from "@/api/session-store";
import { colors } from "@/theme";

export default function IndexScreen() {
  useEffect(() => {
    let cancelled = false;
    async function boot() {
      const token = await readToken();
      if (!token) {
        if (!cancelled) router.replace("/login");
        return;
      }
      try {
        const session = await fetchSession();
        if (!cancelled) router.replace(session.needsOnboarding ? "/onboarding" : "/today");
      } catch {
        await clearSession();
        if (!cancelled) router.replace("/login");
      }
    }
    void boot();
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <View style={{ flex: 1, alignItems: "center", justifyContent: "center", backgroundColor: colors.bg }}>
      <ActivityIndicator color={colors.accent} />
    </View>
  );
}
