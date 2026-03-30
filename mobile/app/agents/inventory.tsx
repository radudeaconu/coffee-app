import { View, Text, ScrollView, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

export default function AgentInventoryScreen() {
  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Ionicons name="cube-outline" size={40} color="#6F4E37" />
        <Text style={styles.title}>Inventar Predictiv</Text>
        <View style={styles.badge}><Text style={styles.badgeText}>Disponibil în curând</Text></View>
      </View>
      <Text style={styles.desc}>
        Prezice consumul și generează comenzi automate de stocuri pe baza
        datelor din ultimele 30 zile, sezonalitate și prognoză meteo.
      </Text>

      <Text style={styles.sectionTitle}>Niveluri stoc</Text>
      {[
        { name: "Boabe espresso", level: 0.7, amount: "4.2 kg" },
        { name: "Lapte ovăz", level: 0.3, amount: "5 L", critical: true },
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
        <Ionicons name="cart-outline" size={18} color="#6F4E37" />
        <Text style={styles.autoText}>Lapte ovăz +15 kg</Text>
      </View>
      <View style={styles.autoOrder}>
        <Ionicons name="cart-outline" size={18} color="#6F4E37" />
        <Text style={styles.autoText}>Boabe espresso +3 kg</Text>
      </View>

      <View style={styles.alertCard}>
        <Ionicons name="warning-outline" size={20} color="#d9534f" />
        <Text style={styles.alertText}>Alertă: Lapte ovăz sub nivelul critic</Text>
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
  sectionTitle: { fontSize: 16, fontWeight: "600", marginBottom: 12, marginTop: 16 },
  stockItem: { marginBottom: 16 },
  stockHeader: { flexDirection: "row", justifyContent: "space-between", marginBottom: 6 },
  stockName: { fontSize: 14, fontWeight: "500" },
  stockAmount: { fontSize: 14, fontWeight: "600", color: "#6F4E37" },
  stockCritical: { color: "#d9534f" },
  stockBar: { height: 8, backgroundColor: "#f0f0f0", borderRadius: 4 },
  stockFill: { height: 8, backgroundColor: "#6F4E37", borderRadius: 4 },
  stockFillCritical: { backgroundColor: "#d9534f" },
  autoOrder: { flexDirection: "row", alignItems: "center", gap: 10, marginBottom: 10, backgroundColor: "#f8f4f0", borderRadius: 10, padding: 14 },
  autoText: { fontSize: 15, fontWeight: "500" },
  alertCard: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: "#fff3f3", borderRadius: 12, padding: 14, marginTop: 16 },
  alertText: { fontSize: 14, color: "#d9534f", fontWeight: "500" },
});
