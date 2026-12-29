import { useEffect } from "react";
import { Platform } from "react-native";
import { Stack, router } from "expo-router";
import { StatusBar } from "expo-status-bar";
import * as Notifications from "expo-notifications";
import { colors } from "@/theme";

function openNotice(url: unknown) {
  if (typeof url !== "string" || !url.startsWith("/")) return;
  router.push(url as "/today");
}

export default function RootLayout() {
  useEffect(() => {
    if (Platform.OS === "web") return;
    const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
      openNotice(response.notification.request.content.data?.url);
    });
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      openNotice(response?.notification.request.content.data?.url);
    });
    return () => subscription.remove();
  }, []);

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.bg },
        }}
      />
    </>
  );
}
