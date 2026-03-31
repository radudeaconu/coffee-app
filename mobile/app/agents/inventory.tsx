import { useMemo } from "react";
import { View, Text, ScrollView, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme, ThemeColors, spacing, radii, cardShadow } from "../../lib/theme";

export default function AgentInventoryScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Ionicons name="cube-outline" size={40} color={colors.primary} />
        <Text style={styles.title}>Inventar Predictiv</Text>
        <View style={styles.badge}><Text style={styles.badgeText}>Disponibil in curand</Text></View>
      </View>
      <Text style={styles.desc}>
        Prezice consumul si genereaza comenzi automate de stocuri pe baza
        datelor din ultimele 30 zile, sezonalitate si prognoza meteo.
      </Text>

      <Text style={styles.sectionTitle}>Niveluri stoc</Text>
      {[
        { name: "Boabe espresso", level: 0.7, amount: "4.2 kg" },
        { name: "Lapte ovaz", level: 0.3, amount: "5 L", critical: true },
        { name: "Sirop vanilie", level: 0.85, amount: "2.1 L" },
        { name: "Croissante", level: 0.45, amount: "24 buc" },
      ].map((item, i) => (
        <View key={i} style={styles.stockItem}>
          <View style={styles.stockHeader}>
            <Text style={styles.stockName}>{item.name}</Text>
            <Text style={[styles.stockAmount, item.critical && styles.stockCritical]}>
              {item.amount}
            </Text>
          </View>
          <View style={styles.stockBar}>
            <View style={[
              styles.stockFill,
              { width: `${item.level * 100}%` },
              item.critical && styles.stockFillCritical,
            ]} />
          </View>
        </View>
      ))}

      <Text style={styles.sectionTitle}>Comenzi automate sugerate</Text>
      <View style={styles.autoOrder}>
        <Ionicons name="cart-outline" size={18} color={colors.primary} />
        <Text style={styles.autoText}>Lapte ovaz +15 kg</Text>
      </View>
      <View style={styles.autoOrder}>
        <Ionicons name="cart-outline" size={18} color={colors.primary} />
        <Text style={styles.autoText}>Boabe espresso +3 kg</Text>
      </View>

      <View style={styles.alertCard}>
        <Ionicons name="warning-outline" size={20} color={colors.error} />
        <Text style={styles.alertText}>Alerta: Lapte ovaz sub nivelul critic</Text>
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
    sectionTitle: { fontSize: 16, fontWeight: "600", color: colors.text, marginBottom: 12, marginTop: spacing.md },
    stockItem: { marginBottom: spacing.md },
    stockHeader: { flexDirection: "row", justifyContent: "space-between", marginBottom: 6 },
    stockName: { fontSize: 14, fontWeight: "500", color: colors.text },
    stockAmount: { fontSize: 14, fontWeight: "600", color: colors.primary },
    stockCritical: { color: colors.error },
    stockBar: { height: 8, backgroundColor: colors.chipBackground, borderRadius: 4 },
    stockFill: { height: 8, backgroundColor: colors.primary, borderRadius: 4 },
    stockFillCritical: { backgroundColor: colors.error },
    autoOrder: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10, backgroundColor: colors.surfaceAlt, borderRadius: radii.sm, padding: 14, ...cardShadow(isDark) },
    autoText: { fontSize: 15, fontWeight: "500", color: colors.text },
    alertCard: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.errorLight, borderRadius: radii.md, padding: 14, marginTop: spacing.md },
    alertText: { fontSize: 14, color: colors.error, fontWeight: "500" },
  });
}
