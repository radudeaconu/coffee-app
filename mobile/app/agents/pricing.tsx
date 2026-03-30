import { View, Text, ScrollView, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

export default function AgentPricingScreen() {
  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Ionicons name="trending-up-outline" size={40} color="#6F4E37" />
        <Text style={styles.title}>Prețuri Dinamice</Text>
        <View style={styles.badge}><Text style={styles.badgeText}>Disponibil în curând</Text></View>
      </View>
      <Text style={styles.desc}>
        Ajustează prețuri și oferte în timp real pentru a maximiza vânzările.
        Evaluare la fiecare 15 minute.
      </Text>

      <View style={styles.happyCard}>
        <View style={styles.happyBadge}>
          <Ionicons name="flash" size={16} color="#fff" />
          <Text style={styles.happyBadgeText}>HAPPY HOUR ACTIV</Text>
        </View>
        <Text style={styles.happyTitle}>-15% la toate băuturile reci</Text>
        <Text style={styles.happyTime}>14:00 – 16:00</Text>
        <Text style={styles.happyResult}>Rezultat: +34% comenzi vs. intervalul normal</Text>
      </View>

      <Text style={styles.sectionTitle}>Promoții active</Text>
      {[
        { name: "Cold Brew -15%", trigger: "Volum scăzut 14-16", status: "Activ" },
        { name: "Latte + Croissant combo", trigger: "Weekend dimineață", status: "Programat" },
        { name: "Smoothie 2=1", trigger: "Temperatură >30°C", status: "Standby" },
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

      <Text style={styles.sectionTitle}>Elasticitate preț</Text>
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff", padding: 24 },
  header: { alignItems: "center", marginBottom: 20, marginTop: 16 },
  title: { fontSize: 24, fontWeight: "bold", marginTop: 8 },
  badge: { backgroundColor: "#f0ad4e", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4, marginTop: 8 },
  badgeText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  desc: { fontSize: 15, color: "#666", lineHeight: 22, marginBottom: 24 },
  happyCard: { backgroundColor: "#6F4E37", borderRadius: 16, padding: 20, marginBottom: 24 },
  happyBadge: { flexDirection: "row", alignItems: "center", gap: 6, marginBottom: 10 },
  happyBadgeText: { color: "#fff", fontSize: 13, fontWeight: "bold", letterSpacing: 1 },
  happyTitle: { fontSize: 20, fontWeight: "bold", color: "#fff", marginBottom: 4 },
  happyTime: { fontSize: 14, color: "#ddd" },
  happyResult: { fontSize: 13, color: "#cba88a", marginTop: 10 },
  sectionTitle: { fontSize: 16, fontWeight: "600", marginBottom: 12, marginTop: 8 },
  promoItem: { flexDirection: "row", justifyContent: "space-between", alignItems: "center", backgroundColor: "#f8f4f0", borderRadius: 12, padding: 14, marginBottom: 8 },
  promoName: { fontSize: 15, fontWeight: "600" },
  promoTrigger: { fontSize: 12, color: "#999", marginTop: 2 },
  promoStatus: { backgroundColor: "#f0f0f0", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4 },
  promoActive: { backgroundColor: "#d4edda" },
  promoScheduled: { backgroundColor: "#fff3cd" },
  promoStatusText: { fontSize: 12, fontWeight: "600", color: "#999" },
  promoActiveText: { color: "#28a745" },
  promoScheduledText: { color: "#856404" },
  metricsRow: { flexDirection: "row", gap: 10 },
  metric: { flex: 1, backgroundColor: "#f8f4f0", borderRadius: 14, padding: 16, alignItems: "center" },
  metricValue: { fontSize: 24, fontWeight: "bold", color: "#6F4E37" },
  metricLabel: { fontSize: 12, color: "#999", marginTop: 4 },
});
