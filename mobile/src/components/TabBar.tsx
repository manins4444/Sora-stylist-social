import { Pressable, StyleSheet, Text, View } from "react-native";
import { router } from "expo-router";
import { colors } from "@/theme";

const TABS = [
  { id: "today", label: "Today", href: "/today" },
  { id: "posts", label: "My posts", href: "/dashboard" },
  { id: "settings", label: "Settings", href: "/settings" },
] as const;

export function TabBar({ current }: { current: (typeof TABS)[number]["id"] }) {
  return (
    <View style={styles.bar}>
      {TABS.map((tab) => {
        const on = tab.id === current;
        return (
          <Pressable key={tab.id} style={styles.tab} onPress={() => router.replace(tab.href)} accessibilityRole="button" accessibilityState={{ selected: on }}>
            <Text style={[styles.label, on ? styles.labelOn : null]}>{tab.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: colors.paper,
    paddingBottom: 8,
    paddingTop: 8,
  },
  tab: { flex: 1, minHeight: 48, alignItems: "center", justifyContent: "center" },
  label: { fontWeight: "800", color: colors.muted, fontSize: 15 },
  labelOn: { color: colors.accent },
});
