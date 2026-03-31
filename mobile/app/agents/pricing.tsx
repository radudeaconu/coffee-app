import { useMemo } from "react";
import { View, Text, ScrollView, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme, ThemeColors, spacing, radii, cardShadow } from "../../lib/theme";

export default function AgentPricingScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Ionicons name="trending-up-outline" size={40} color={colors.primary} />
        <Text style={styles.title}>Preturi Dinamice</Text>
        <View style={styles.badge}><Text style={styles.badgeText}>Disponibil in curand</Text></View>
      </View>
      <Text style={styles.desc}>
        Ajusteaza preturi si oferte in timp real pentru a maximiza vanzarile.
        Evaluare la fiecare 15 minute.
      </Text>

      <View style={styles.happyCard}>
        <View style={styles.happyBadge}>
          <Ionicons name="flash" size={16} color={colors.buttonText} />
          <Text style={styles.happyBadgeText}>HAPPY HOUR ACTIV</Text>
        </View>
        <Text style={styles.happyTitle}>-15% la toate bauturile reci</Text>
        <Text style={styles.happyTime}>14:00 - 16:00</Text>
        <Text style={styles.happyResult}>Rezultat: +34% comenzi vs. intervalul normal</Text>
      </View>

      <Text style={styles.sectionTitle}>Promotii active</Text>
      {[
        { name: "Cold Brew -15%", trigger: "Volum scazut 14-16", status: "Activ" },
        { name: "Latte + Croissant combo", trigger: "Weekend dimineata", status: "Programat" },
        { name: "Smoothie 2=1", trigger: "Temperatura >30C", status: "Standby" },
      ].map((promo, i) => (
        <View key={i} style={styles.promoItem}>
          <View>
            <Text style={styles.promoName}>{promo.name}</Text>
            <Text style={styles.promoTrigger}>{promo.trigger}</Text>
          </View>
          <View style={[
            styles.promoStatus,
            promo.status === "Activ" && styles.promoActive,
            promo.status === "Programat" && styles.promoScheduled,
          ]}>
            <Text style={[
              styles.promoStatusText,
              promo.status === "Activ" && styles.promoActiveText,
              promo.status === "Programat" && styles.promoScheduledText,
            ]}>
              {promo.status}
            </Text>
          </View>
        </View>
      ))}

      <Text style={styles.sectionTitle}>Elasticitate pret</Text>
      <View style={styles.metricsRow}>
        <View style={styles.metric}>
          <Text style={styles.metricValue}>0.8</Text>
          <Text style={styles.metricLabel}>Cafea</Text>
        </View>
        <View style={styles.metric}>
          <Text style={styles.metricValue}>1.2</Text>
          <Text style={styles.metricLabel}>Patiserie</Text>
        </View>
        <View style={styles.metric}>
          <Text style={styles.metricValue}>0.6</Text>
          <Text style={styles.metricLabel}>Smoothie</Text>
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
    happyCard: { backgroundColor: colors.primary, borderRadius: radii.lg, padding: 20, marginBottom: spacing.lg },
    happyBadge: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 10 },
    happyBadgeText: { color: colors.buttonText, fontSize: 13, fontWeight: "bold", letterSpacing: 1 },
    happyTitle: { fontSize: 20, fontWeight: "bold", color: colors.buttonText, marginBottom: 4 },
    happyTime: { fontSize: 14, color: isDark ? colors.textMuted : "#ddd" },
    happyResult: { fontSize: 13, color: isDark ? colors.textMuted : "#cba88a", marginTop: 10 },
    sectionTitle: { fontSize: 16, fontWeight: "600", color: colors.text, marginBottom: 12, marginTop: spacing.sm },
    promoItem: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: colors.surfaceAlt, borderRadius: radii.md, padding: 14, marginBottom: spacing.sm, ...cardShadow(isDark) },
    promoName: { fontSize: 15, fontWeight: "600", color: colors.text },
    promoTrigger: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
    promoStatus: { backgroundColor: colors.chipBackground, borderRadius: radii.sm, paddingHorizontal: 10, paddingVertical: 4 },
    promoActive: { backgroundColor: colors.successLight },
    promoScheduled: { backgroundColor: colors.warningLight },
    promoStatusText: { fontSize: 12, fontWeight: "600", color: colors.textMuted },
    promoActiveText: { color: colors.success },
    promoScheduledText: { color: colors.warning },
    metricsRow: { flexDirection: "row", gap: 10 },
    metric: { flex: 1, backgroundColor: colors.surfaceAlt, borderRadius: radii.lg, padding: spacing.md, alignItems: "center", ...cardShadow(isDark) },
    metricValue: { fontSize: 24, fontWeight: "bold", color: colors.primary },
    metricLabel: { fontSize: 12, color: colors.textMuted, marginTop: spacing.xs },
  });
}
