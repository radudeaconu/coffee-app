import { View, Text, ScrollView, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

const SCHEDULE = [
  { day: "Luni", slots: ["8–10: 2 bariști", "10–14: 1 barista", "14–18: 2 bariști"] },
  { day: "Marți", slots: ["8–10: 2 bariști", "10–14: 1 barista", "14–18: 1 barista"] },
  { day: "Miercuri", slots: ["8–10: 2 bariști", "10–14: 1 barista", "14–18: 2 bariști"] },
  { day: "Joi", slots: ["8–10: 2 bariști", "10–14: 2 bariști", "14–18: 1 barista"] },
  { day: "Vineri", slots: ["8–10: 2 bariști", "10–17: 2 bariști", "17–19: 3 bariști"] },
];

export default function AgentShiftsScreen() {
  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Ionicons name="calendar-outline" size={40} color="#6F4E37" />
        <Text style={styles.title}>Planificare Ture</Text>
        <View style={styles.badge}><Text style={styles.badgeText}>Disponibil în curând</Text></View>
      </View>
      <Text style={styles.desc}>
        Optimizează programul bariștilor pe baza volumului previzionat de comenzi,
        disponibilității angajaților și datelor din inventar.
      </Text>

      <Text style={styles.sectionTitle}>Program săptămânal — Downtown Roastery</Text>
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff", padding: 24 },
  header: { alignItems: "center", marginBottom: 20, marginTop: 16 },
  title: { fontSize: 24, fontWeight: "bold", marginTop: 8 },
  badge: { backgroundColor: "#f0ad4e", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4, marginTop: 8 },
  badgeText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  desc: { fontSize: 15, color: "#666", lineHeight: 22, marginBottom: 24 },
  sectionTitle: { fontSize: 16, fontWeight: "600", marginBottom: 12, marginTop: 16 },
  dayCard: { backgroundColor: "#f8f4f0", borderRadius: 12, padding: 14, marginBottom: 8 },
  dayName: { fontSize: 15, fontWeight: "bold", color: "#6F4E37", marginBottom: 6 },
  slotText: { fontSize: 13, color: "#555", marginBottom: 2 },
  heatmap: { flexDirection: "row", justifyContent: "space-between", marginTop: 8 },
  heatCol: { alignItems: "center" },
  heatCell: { width: 36, height: 36, borderRadius: 8, backgroundColor: "#6F4E37" },
  heatLabel: { fontSize: 12, color: "#999", marginTop: 4 },
  heatHint: { fontSize: 12, color: "#bbb", textAlign: "center", marginTop: 8 },
});
