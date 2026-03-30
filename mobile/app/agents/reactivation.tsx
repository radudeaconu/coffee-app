import { View, Text, ScrollView, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

export default function AgentReactivationScreen() {
  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Ionicons name="heart-outline" size={40} color="#6F4E37" />
        <Text style={styles.title}>Anti-Churn</Text>
        <View style={styles.badge}><Text style={styles.badgeText}>Disponibil în curând</Text></View>
      </View>
      <Text style={styles.desc}>
        Detectează clienți inactivi și trimite mesaje personalizate de reactivare
        cu oferte speciale.
      </Text>

      <View style={styles.welcomeCard}>
        <Text style={styles.welcomeTitle}>Bine ai revenit!</Text>
        <Text style={styles.welcomeDesc}>
          Ne-e dor de tine! Revino cu un Cold Brew gratuit — doar azi.
        </Text>
      </View>

      <Text style={styles.sectionTitle}>Cum funcționează</Text>
      {[
        { icon: "time-outline" as const, text: "Monitorizare: detectează >7 zile fără comandă" },
        { icon: "analytics-outline" as const, text: "Analiză: frecvența normală vs. absența curentă" },
        { icon: "chatbubble-outline" as const, text: "Acțiune: mesaj personalizat + ofertă de reactivare" },
      ].map((step, i) => (
        <View key={i} style={styles.step}>
          <View style={styles.stepIcon}>
            <Ionicons name={step.icon} size={22} color="#6F4E37" />
          </View>
          <Text style={styles.stepText}>{step.text}</Text>
        </View>
      ))}

      <Text style={styles.sectionTitle}>Metrici</Text>
      <View style={styles.metricsRow}>
        <View style={styles.metric}>
          <Text style={styles.metricValue}>78%</Text>
          <Text style={styles.metricLabel}>Rată reactivare</Text>
        </View>
        <View style={styles.metric}>
          <Text style={styles.metricValue}>3.2 zile</Text>
          <Text style={styles.metricLabel}>Timp mediu revenire</Text>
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
  welcomeCard: { backgroundColor: "#f8f4f0", borderRadius: 16, padding: 20, marginBottom: 24 },
  welcomeTitle: { fontSize: 20, fontWeight: "bold", color: "#6F4E37", marginBottom: 8 },
  welcomeDesc: { fontSize: 15, color: "#666", lineHeight: 22 },
  sectionTitle: { fontSize: 16, fontWeight: "600", marginBottom: 12, marginTop: 8 },
  step: { flexDirection: "row", alignItems: "center", marginBottom: 14 },
  stepIcon: { width: 40, height: 40, borderRadius: 10, backgroundColor: "#f8f4f0", justifyContent: "center", alignItems: "center", marginRight: 12 },
  stepText: { flex: 1, fontSize: 14, color: "#555", lineHeight: 20 },
  metricsRow: { flexDirection: "row", gap: 12 },
  metric: { flex: 1, backgroundColor: "#f8f4f0", borderRadius: 14, padding: 16, alignItems: "center" },
  metricValue: { fontSize: 24, fontWeight: "bold", color: "#6F4E37" },
  metricLabel: { fontSize: 12, color: "#999", marginTop: 4 },
});
