import { View, Text, ScrollView, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

export default function AgentProfileScreen() {
  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Ionicons name="person-circle-outline" size={40} color="#6F4E37" />
        <Text style={styles.title}>Profil Client</Text>
        <View style={styles.badge}><Text style={styles.badgeText}>Disponibil în curând</Text></View>
      </View>
      <Text style={styles.desc}>
        Construiește un profil dinamic per client bazat pe istoricul comenzilor,
        ore preferate, frecvență și meteo.
      </Text>

      <Text style={styles.sectionTitle}>Segmentul tău</Text>
      <View style={styles.tag}><Text style={styles.tagText}>Latte devotee · Dimineți · L-J</Text></View>

      <Text style={styles.sectionTitle}>Produse preferate</Text>
      <View style={styles.mockRow}>
        <View style={styles.mockItem}><Text style={styles.mockLabel}>Caffè Latte</Text><Text style={styles.mockValue}>42%</Text></View>
        <View style={styles.mockItem}><Text style={styles.mockLabel}>Cappuccino</Text><Text style={styles.mockValue}>28%</Text></View>
        <View style={styles.mockItem}><Text style={styles.mockLabel}>Croissant</Text><Text style={styles.mockValue}>18%</Text></View>
      </View>

      <Text style={styles.sectionTitle}>Scor risc churn</Text>
      <View style={styles.riskBar}>
        <View style={[styles.riskFill, { width: "15%" }]} />
      </View>
      <Text style={styles.riskLabel}>Scăzut (15%)</Text>

      <Text style={styles.sectionTitle}>Ore preferate</Text>
      <View style={styles.mockRow}>
        <View style={styles.mockItem}><Text style={styles.mockLabel}>07:00–09:00</Text><Text style={styles.mockValue}>65%</Text></View>
        <View style={styles.mockItem}><Text style={styles.mockLabel}>12:00–13:00</Text><Text style={styles.mockValue}>25%</Text></View>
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
  sectionTitle: { fontSize: 16, fontWeight: "600", marginBottom: 10, marginTop: 16 },
  tag: { backgroundColor: "#f8f4f0", borderRadius: 20, paddingHorizontal: 16, paddingVertical: 8, alignSelf: "flex-start" },
  tagText: { fontSize: 14, fontWeight: "600", color: "#6F4E37" },
  mockRow: { flexDirection: "row", gap: 10 },
  mockItem: { flex: 1, backgroundColor: "#f8f4f0", borderRadius: 12, padding: 14, alignItems: "center" },
  mockLabel: { fontSize: 13, color: "#666", marginBottom: 4 },
  mockValue: { fontSize: 20, fontWeight: "bold", color: "#6F4E37" },
  riskBar: { height: 8, backgroundColor: "#f0f0f0", borderRadius: 4 },
  riskFill: { height: 8, backgroundColor: "#5cb85c", borderRadius: 4 },
  riskLabel: { fontSize: 13, color: "#5cb85c", marginTop: 6, fontWeight: "600" },
});
