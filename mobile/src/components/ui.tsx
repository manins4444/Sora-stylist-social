import { type ReactNode } from "react";
import {
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from "react-native";
import { colors, radius } from "@/theme";

export function Screen({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.screen, style]}>{children}</View>;
}

export function Eyebrow({ children }: { children: ReactNode }) {
  return <Text style={styles.eyebrow}>{children}</Text>;
}

export function Title({ children }: { children: ReactNode }) {
  return <Text style={styles.title}>{children}</Text>;
}

export function Muted({ children }: { children: ReactNode }) {
  return <Text style={styles.muted}>{children}</Text>;
}

export function ErrorText({ children }: { children: ReactNode }) {
  return (
    <Text style={styles.error} accessibilityRole="alert">
      {children}
    </Text>
  );
}

export function Button({
  label,
  onPress,
  disabled,
  kind = "primary",
  selected,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  kind?: "primary" | "secondary" | "danger" | "ghost";
  selected?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityState={{ selected: Boolean(selected) }}
      style={({ pressed }) => [
        styles.button,
        kind === "secondary" || kind === "ghost" ? styles.buttonSecondary : null,
        kind === "danger" ? styles.buttonDanger : null,
        kind === "ghost" ? styles.buttonGhost : null,
        selected ? styles.buttonSelected : null,
        disabled ? styles.disabled : null,
        pressed ? styles.pressed : null,
      ]}
    >
      <Text style={[styles.buttonLabel, kind !== "primary" && kind !== "danger" && !selected ? styles.buttonLabelDark : null]}>
        {selected ? `Selected · ${label}` : label}
      </Text>
    </Pressable>
  );
}

export function Field({
  label,
  ...props
}: TextInputProps & { label: string }) {
  return (
    <View style={styles.field}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        placeholderTextColor={colors.muted}
        style={styles.input}
        accessibilityLabel={props.accessibilityLabel ?? label}
        {...props}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.bg,
  },
  eyebrow: {
    textTransform: "uppercase",
    letterSpacing: 1.6,
    fontSize: 12,
    fontWeight: "800",
    color: colors.accent,
    marginBottom: 4,
  },
  title: {
    fontSize: 36,
    lineHeight: 38,
    color: colors.ink,
    fontWeight: "600",
    marginBottom: 8,
  },
  muted: {
    color: colors.muted,
    fontSize: 16,
    lineHeight: 22,
  },
  error: {
    backgroundColor: colors.dangerBg,
    color: colors.danger,
    borderRadius: 14,
    padding: 12,
    marginVertical: 10,
    overflow: "hidden",
  },
  button: {
    minHeight: 60,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 18,
  },
  buttonSecondary: {
    backgroundColor: "transparent",
    borderWidth: 1.5,
    borderColor: colors.line,
  },
  buttonSelected: {
    backgroundColor: colors.accent,
    borderColor: colors.accent,
  },
  buttonDanger: {
    backgroundColor: "#6b2a2a",
  },
  buttonGhost: {
    minHeight: 48,
    alignSelf: "flex-start",
    paddingHorizontal: 14,
  },
  buttonLabel: {
    color: colors.white,
    fontWeight: "800",
    fontSize: 16,
  },
  buttonLabelDark: {
    color: colors.ink,
  },
  disabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.85,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    fontWeight: "800",
    color: colors.ink,
  },
  input: {
    minHeight: 56,
    borderRadius: radius.input,
    borderWidth: 1.5,
    borderColor: colors.line,
    backgroundColor: colors.white,
    paddingHorizontal: 14,
    fontSize: 16,
    color: colors.ink,
  },
});
