import { View, Text, ScrollView, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";

export default function AgentOffersScreen() {
  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Ionicons name="gift-outline" size={40} color="#6F4E37" />
        <Text style={styles.title}>Oferte Dinamice</Text>
        <View style={styles.badge}><Text style={styles.badgeText}>Disponibil în curând</Text></View>
      </View>
      <Text style={styles.desc}>
        Generează oferte personalizate bazate pe profilul tău, stocul curent
        și momentul zilei.
      </Text>

      <View style={styles.offerCard}>
        <View style={styles.offerBadge}><Text style={styles.offerBadgeText}>-20%</Text></View>
        <Text style={styles.offerTitle}>Cappuccino-ul tău preferat</Text>
        <Text style={styles.offerDesc}>Bună dimineața! Cappuccino-ul tău e -20% până la 9:00.</Text>
        <Text style={styles.offerExpiry}>Expiră în 1h 23min</Text>
      </View>

      <Text style={styles.sectionTitle}>Ofertele tale</Text>
      {[
        { name: "2x Latte = 1 gratis", desc: "Promoție weekend" },
        { name: "Croissant + Cafea 15 lei", desc: "Combo dimineață" },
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

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff", padding: 24 },
  header: { alignItems: "center", marginBottom: 20, marginTop: 16 },
  title: { fontSize: 24, fontWeight: "bold", marginTop: 8 },
  badge: { backgroundColor: "#f0ad4e", borderRadius: 12, paddingHorizontal: 12, paddingVertical: 4, marginTop: 8 },
  badgeText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  desc: { fontSize: 15, color: "#666", lineHeight: 22, marginBottom: 24 },
  offerCard: { backgroundColor: "#6F4E37", borderRadius: 16, padding: 20, marginBottom: 24 },
  offerBadge: { backgroundColor: "#fff", borderRadius: 8, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start", marginBottom: 10 },
  offerBadgeText: { fontSize: 16, fontWeight: "bold", color: "#6F4E37" },
  offerTitle: { fontSize: 18, fontWeight: "bold", color: "#fff", marginBottom: 6 },
  offerDesc: { fontSize: 14, color: "#ddd", lineHeight: 20 },
  offerExpiry: { fontSize: 12, color: "#cba88a", marginTop: 10 },
  sectionTitle: { fontSize: 16, fontWeight: "600", marginBottom: 12 },
  listItem: { flexDirection: "row", alignItems: "center", marginBottom: 14 },
  listDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#6F4E37", marginRight: 12 },
  listName: { fontSize: 15, fontWeight: "600" },
  listDesc: { fontSize: 13, color: "#999" },
});
