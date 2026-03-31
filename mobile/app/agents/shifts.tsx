import { useMemo } from "react";
import { View, Text, ScrollView, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme, ThemeColors, spacing, radii, cardShadow } from "../../lib/theme";

const SCHEDULE = [
  { day: "Luni", slots: ["8-10: 2 baristi", "10-14: 1 barista", "14-18: 2 baristi"] },
  { day: "Marti", slots: ["8-10: 2 baristi", "10-14: 1 barista", "14-18: 1 barista"] },
  { day: "Miercuri", slots: ["8-10: 2 baristi", "10-14: 1 barista", "14-18: 2 baristi"] },
  { day: "Joi", slots: ["8-10: 2 baristi", "10-14: 2 baristi", "14-18: 1 barista"] },
  { day: "Vineri", slots: ["8-10: 2 baristi", "10-17: 2 baristi", "17-19: 3 baristi"] },
];

export default function AgentShiftsScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Ionicons name="calendar-outline" size={40} color={colors.primary} />
        <Text style={styles.title}>Planificare Ture</Text>
        <View style={styles.badge}><Text style={styles.badgeText}>Disponibil in curand</Text></View>
      </View>
      <Text style={styles.desc}>
        Optimizeaza programul baristilor pe baza volumului previzionat de comenzi,
        disponibilitatii angajatilor si datelor din inventar.
      </Text>

      <Text style={styles.sectionTitle}>Program saptamanal — Downtown Roastery</Text>
      {SCHEDULE.map((day, i) => (
        <View key={i} style={styles.dayCard}>
          <Text style={styles.dayName}>{day.day}</Text>
          {day.slots.map((slot, j) => (
            <Text key={j} style={styles.slotText}>{slot}</Text>
          ))}
        </View>
      ))}

      <Text style={styles.sectionTitle}>Heatmap volum comenzi</Text>
      <View style={styles.heatmap}>
        {["L", "Ma", "Mi", "J", "V", "S", "D"].map((d, i) => (
          <View key={i} style={styles.heatCol}>
            <View style={[styles.heatCell, { opacity: [0.8, 0.6, 0.7, 0.9, 1.0, 0.5, 0.3][i] }]} />
            <Text style={styles.heatLabel}>{d}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.heatHint}>Intensitate = volum previzionat comenzi</Text>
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
    sectionTitle: { fontSize: 16, fontWeight: "600", color: colors.text, marginBottom: 12, marginTop: spacing.md },
    dayCard: { backgroundColor: colors.surfaceAlt, borderRadius: radii.md, padding: 14, marginBottom: spacing.sm, ...cardShadow(isDark) },
    dayName: { fontSize: 15, fontWeight: "bold", color: colors.primary, marginBottom: 6 },
    slotText: { fontSize: 13, color: colors.textSecondary, marginBottom: 2 },
    heatmap: { flexDirection: "row", justifyContent: "space-between", marginTop: spacing.sm },
    heatCol: { alignItems: "center" },
    heatCell: { width: 36, height: 36, borderRadius: radii.sm, backgroundColor: colors.primary },
    heatLabel: { fontSize: 12, color: colors.textMuted, marginTop: spacing.xs },
    heatHint: { fontSize: 12, color: colors.textMuted, textAlign: "center", marginTop: spacing.sm },
  });
}
