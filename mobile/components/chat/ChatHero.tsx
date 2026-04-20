import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { ThemeColors, radii, cardShadow } from "../../lib/theme";
import { lightTap } from "../../lib/haptics";

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

type Suggestion = {
  label: string;
  hint: string;
  icon: IoniconName;
  query: string;
};

const SUGGESTIONS: Suggestion[] = [
  {
    label: "Recomanda-mi ceva",
    hint: "In functie de ora si vremea de azi",
    icon: "sparkles-outline",
    query: "Recomanda-mi ceva",
  },
  {
    label: "Arata-mi meniul",
    hint: "Cafea, ceai, patiserie, smoothie",
    icon: "restaurant-outline",
    query: "Arata-mi meniul",
  },
  {
    label: "Vreau sa comand",
    hint: "Comanda rapid cu cativa pasi",
    icon: "flash-outline",
    query: "Vreau sa comand",
  },
];

type Props = {
  colors: ThemeColors;
  isDark: boolean;
  onPick: (query: string) => void;
};

export default function ChatHero({ colors, isDark, onPick }: Props) {
  function handle(q: string) {
    lightTap();
    onPick(q);
  }

  return (
    <View style={styles.wrap}>
      <LinearGradient
        colors={[colors.primary, colors.primaryLight]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={styles.orb}
      >
        <Ionicons name="sparkles" size={36} color="#FFFFFF" />
      </LinearGradient>

      <Text style={[styles.title, { color: colors.text }]}>Cu ce te ajut azi?</Text>
      <Text style={[styles.subtitle, { color: colors.textMuted }]}>
        Intreaba-ma orice despre meniu sau spune-mi ce ai pofta
      </Text>

      <View style={styles.capsules}>
        {SUGGESTIONS.map((s) => (
          <Pressable
            key={s.query}
            onPress={() => handle(s.query)}
            style={({ pressed }) => [
              styles.capsule,
              { backgroundColor: colors.surface, borderColor: colors.border },
              cardShadow(isDark),
              pressed && { transform: [{ scale: 0.98 }] },
            ]}
            accessibilityRole="button"
            accessibilityLabel={s.label}
          >
            <View style={[styles.capsuleIcon, { backgroundColor: colors.surfaceAlt }]}>
              <Ionicons name={s.icon} size={18} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[styles.capsuleLabel, { color: colors.text }]}>{s.label}</Text>
              <Text style={[styles.capsuleHint, { color: colors.textMuted }]} numberOfLines={1}>
                {s.hint}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
    paddingBottom: 40,
  },
  orb: {
    width: 84,
    height: 84,
    borderRadius: 42,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 20,
    shadowColor: "#6F4E37",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 6,
  },
  title: {
    fontSize: 24,
    fontWeight: "800",
    letterSpacing: -0.5,
    marginBottom: 8,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 14,
    textAlign: "center",
    marginBottom: 28,
    lineHeight: 20,
    maxWidth: 280,
  },
  capsules: {
    width: "100%",
    gap: 10,
  },
  capsule: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radii.xl,
    borderWidth: 1,
  },
  capsuleIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center",
  },
  capsuleLabel: {
    fontSize: 15,
    fontWeight: "700",
    marginBottom: 2,
  },
  capsuleHint: {
    fontSize: 12,
    fontWeight: "500",
  },
});
