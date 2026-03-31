import { useMemo } from "react";
import { View, Text, ScrollView, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme, ThemeColors, spacing, radii, cardShadow } from "../../lib/theme";

export default function AgentReactivationScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Ionicons name="heart-outline" size={40} color={colors.primary} />
        <Text style={styles.title}>Anti-Churn</Text>
        <View style={styles.badge}><Text style={styles.badgeText}>Disponibil in curand</Text></View>
      </View>
      <Text style={styles.desc}>
        Detecteaza clienti inactivi si trimite mesaje personalizate de reactivare
        cu oferte speciale.
      </Text>

      <View style={styles.welcomeCard}>
        <Text style={styles.welcomeTitle}>Bine ai revenit!</Text>
        <Text style={styles.welcomeDesc}>
          Ne-e dor de tine! Revino cu un Cold Brew gratuit — doar azi.
        </Text>
      </View>

      <Text style={styles.sectionTitle}>Cum functioneaza</Text>
      {[
        { icon: "time-outline" as const, text: "Monitorizare: detecteaza >7 zile fara comanda" },
        { icon: "analytics-outline" as const, text: "Analiza: frecventa normala vs. absenta curenta" },
        { icon: "chatbubble-outline" as const, text: "Actiune: mesaj personalizat + oferta de reactivare" },
      ].map((step, i) => (
        <View key={i} style={styles.step}>
          <View style={styles.stepIcon}>
            <Ionicons name={step.icon} size={22} color={colors.primary} />
          </View>
          <Text style={styles.stepText}>{step.text}</Text>
        </View>
      ))}

      <Text style={styles.sectionTitle}>Metrici</Text>
      <View style={styles.metricsRow}>
        <View style={styles.metric}>
          <Text style={styles.metricValue}>78%</Text>
          <Text style={styles.metricLabel}>Rata reactivare</Text>
        </View>
        <View style={styles.metric}>
          <Text style={styles.metricValue}>3.2 zile</Text>
          <Text style={styles.metricLabel}>Timp mediu revenire</Text>
        </View>
      </View>
    </ScrollView>
  );
}

function createStyles(colors: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background, padding: spacing.lg },
    header: { alignItems: "center", marginBottom: 20, marginTop: spacing.md },
    title: { fontSize: 24, fontWeight: "bold", color: colors.text, marginTop: spacing.sm },
    badge: { backgroundColor: colors.warning, borderRadius: radii.md, paddingHorizontal: 12, paddingVertical: 4, marginTop: spacing.sm },
    badgeText: { color: "#fff", fontSize: 12, fontWeight: "600" },
    desc: { fontSize: 15, color: colors.textSecondary, lineHeight: 22, marginBottom: spacing.lg },
    welcomeCard: { backgroundColor: colors.surfaceAlt, borderRadius: radii.lg, padding: 20, marginBottom: spacing.lg, ...cardShadow(isDark) },
    welcomeTitle: { fontSize: 20, fontWeight: "bold", color: colors.primary, marginBottom: spacing.sm },
    welcomeDesc: { fontSize: 15, color: colors.textSecondary, lineHeight: 22 },
    sectionTitle: { fontSize: 16, fontWeight: "600", color: colors.text, marginBottom: 12, marginTop: spacing.sm },
    step: { flexDirection: "row", alignItems: "center", marginBottom: 14 },
    stepIcon: { width: 40, height: 40, borderRadius: 10, backgroundColor: colors.surfaceAlt, justifyContent: "center", alignItems: "center", marginRight: 12 },
    stepText: { flex: 1, fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
    metricsRow: { flexDirection: "row", gap: 12 },
    metric: { flex: 1, backgroundColor: colors.surfaceAlt, borderRadius: radii.lg, padding: spacing.md, alignItems: "center", ...cardShadow(isDark) },
    metricValue: { fontSize: 24, fontWeight: "bold", color: colors.primary },
    metricLabel: { fontSize: 12, color: colors.textMuted, marginTop: spacing.xs },
  });
}
