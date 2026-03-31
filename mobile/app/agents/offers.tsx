import { useMemo } from "react";
import { View, Text, ScrollView, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useTheme, ThemeColors, spacing, radii, cardShadow } from "../../lib/theme";

export default function AgentOffersScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Ionicons name="gift-outline" size={40} color={colors.primary} />
        <Text style={styles.title}>Oferte Dinamice</Text>
        <View style={styles.badge}><Text style={styles.badgeText}>Disponibil in curand</Text></View>
      </View>
      <Text style={styles.desc}>
        Genereaza oferte personalizate bazate pe profilul tau, stocul curent
        si momentul zilei.
      </Text>

      <View style={styles.offerCard}>
        <View style={styles.offerBadge}><Text style={styles.offerBadgeText}>-20%</Text></View>
        <Text style={styles.offerTitle}>Cappuccino-ul tau preferat</Text>
        <Text style={styles.offerDesc}>Buna dimineata! Cappuccino-ul tau e -20% pana la 9:00.</Text>
        <Text style={styles.offerExpiry}>Expira in 1h 23min</Text>
      </View>

      <Text style={styles.sectionTitle}>Ofertele tale</Text>
      {[
        { name: "2x Latte = 1 gratis", desc: "Promotie weekend" },
        { name: "Croissant + Cafea 15 lei", desc: "Combo dimineata" },
        { name: "Cold Brew -30%", desc: "Happy Hour 14:00-16:00" },
      ].map((offer, i) => (
        <View key={i} style={styles.listItem}>
          <View style={styles.listDot} />
          <View>
            <Text style={styles.listName}>{offer.name}</Text>
            <Text style={styles.listDesc}>{offer.desc}</Text>
          </View>
        </View>
      ))}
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
    offerCard: { backgroundColor: colors.primary, borderRadius: radii.lg, padding: 20, marginBottom: spacing.lg },
    offerBadge: { backgroundColor: colors.surface, borderRadius: radii.sm, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start", marginBottom: 10 },
    offerBadgeText: { fontSize: 16, fontWeight: "bold", color: colors.primary },
    offerTitle: { fontSize: 18, fontWeight: "bold", color: colors.buttonText, marginBottom: 6 },
    offerDesc: { fontSize: 14, color: isDark ? colors.textMuted : "#ddd", lineHeight: 20 },
    offerExpiry: { fontSize: 12, color: isDark ? colors.textMuted : "#cba88a", marginTop: 10 },
    sectionTitle: { fontSize: 16, fontWeight: "600", color: colors.text, marginBottom: 12 },
    listItem: { flexDirection: "row", alignItems: "center", marginBottom: 14 },
    listDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginRight: 12 },
    listName: { fontSize: 15, fontWeight: "600", color: colors.text },
    listDesc: { fontSize: 13, color: colors.textMuted },
  });
}
