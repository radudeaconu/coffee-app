import { useMemo } from "react";
import { View, Text, ScrollView, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme, ThemeColors, spacing, radii, cardShadow } from "../../lib/theme";

export default function AgentProfileScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Ionicons name="person-circle-outline" size={40} color={colors.primary} />
        <Text style={styles.title}>Profil Client</Text>
        <View style={styles.badge}><Text style={styles.badgeText}>Disponibil in curand</Text></View>
      </View>
      <Text style={styles.desc}>
        Construieste un profil dinamic per client bazat pe istoricul comenzilor,
        ore preferate, frecventa si meteo.
      </Text>

      <Text style={styles.sectionTitle}>Segmentul tau</Text>
      <View style={styles.tag}><Text style={styles.tagText}>Latte devotee · Dimineți · L-J</Text></View>

      <Text style={styles.sectionTitle}>Produse preferate</Text>
      <View style={styles.mockRow}>
        <View style={styles.mockItem}><Text style={styles.mockLabel}>Caffe Latte</Text><Text style={styles.mockValue}>42%</Text></View>
        <View style={styles.mockItem}><Text style={styles.mockLabel}>Cappuccino</Text><Text style={styles.mockValue}>28%</Text></View>
        <View style={styles.mockItem}><Text style={styles.mockLabel}>Croissant</Text><Text style={styles.mockValue}>18%</Text></View>
      </View>

      <Text style={styles.sectionTitle}>Scor risc churn</Text>
      <View style={styles.riskBar}>
        <View style={[styles.riskFill, { width: "15%" }]} />
      </View>
      <Text style={styles.riskLabel}>Scazut (15%)</Text>

      <Text style={styles.sectionTitle}>Ore preferate</Text>
      <View style={styles.mockRow}>
        <View style={styles.mockItem}><Text style={styles.mockLabel}>07:00-09:00</Text><Text style={styles.mockValue}>65%</Text></View>
        <View style={styles.mockItem}><Text style={styles.mockLabel}>12:00-13:00</Text><Text style={styles.mockValue}>25%</Text></View>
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
    sectionTitle: { fontSize: 16, fontWeight: "600", color: colors.text, marginBottom: 10, marginTop: spacing.md },
    tag: { backgroundColor: colors.surfaceAlt, borderRadius: radii.xl, paddingHorizontal: 16, paddingVertical: 8, alignSelf: "flex-start" },
    tagText: { fontSize: 14, fontWeight: "600", color: colors.primary },
    mockRow: { flexDirection: "row", gap: 10 },
    mockItem: { flex: 1, backgroundColor: colors.surfaceAlt, borderRadius: radii.md, padding: 14, alignItems: "center", ...cardShadow(isDark) },
    mockLabel: { fontSize: 13, color: colors.textSecondary, marginBottom: 4 },
    mockValue: { fontSize: 20, fontWeight: "bold", color: colors.primary },
    riskBar: { height: 8, backgroundColor: colors.chipBackground, borderRadius: 4 },
    riskFill: { height: 8, backgroundColor: colors.success, borderRadius: 4 },
    riskLabel: { fontSize: 13, color: colors.success, marginTop: 6, fontWeight: "600" },
  });
}
