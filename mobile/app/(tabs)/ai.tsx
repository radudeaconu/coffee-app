import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

type AgentCard = {
  id: string;
  route: string;
  icon: keyof typeof Ionicons.glyphMap;
  name: string;
  description: string;
  category: string;
};

const AGENTS: AgentCard[] = [
  {
    id: "1",
    route: "/agents/profile",
    icon: "person-circle-outline",
    name: "Profil Client",
    description: "Segment comportamental, preferințe și scor risc churn",
    category: "Fidelizare",
  },
  {
    id: "2",
    route: "/agents/offers",
    icon: "gift-outline",
    name: "Oferte Dinamice",
    description: "Oferte personalizate bazate pe profilul și comportamentul tău",
    category: "Fidelizare",
  },
  {
    id: "3",
    route: "/agents/reactivation",
    icon: "heart-outline",
    name: "Anti-Churn",
    description: "Detectare și reactivare clienți inactivi cu oferte speciale",
    category: "Fidelizare",
  },
  {
    id: "4",
    route: "/agents/inventory",
    icon: "cube-outline",
    name: "Inventar Predictiv",
    description: "Predicții consum și comenzi automate stocuri",
    category: "Operațional",
  },
  {
    id: "5",
    route: "/agents/shifts",
    icon: "calendar-outline",
    name: "Planificare Ture",
    description: "Program optimizat bariști pe baza volumului previzionat",
    category: "Operațional",
  },
  {
    id: "6",
    route: "/agents/pricing",
    icon: "trending-up-outline",
    name: "Prețuri Dinamice",
    description: "Happy Hour automat și promoții contextuale în timp real",
    category: "Operațional",
  },
];

export default function AIScreen() {
  const router = useRouter();

  const fidelizare = AGENTS.filter((a) => a.category === "Fidelizare");
  const operational = AGENTS.filter((a) => a.category === "Operațional");

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>Agenți AI</Text>
      <Text style={styles.subtitle}>
        6 agenți inteligenți care optimizează experiența ta
      </Text>

      <Text style={styles.sectionTitle}>Fidelizare clienți</Text>
      {fidelizare.map((agent) => (
        <TouchableOpacity
          key={agent.id}
          style={styles.card}
          onPress={() => router.push(agent.route as any)}
        >
          <View style={styles.cardIcon}>
            <Ionicons name={agent.icon} size={28} color="#6F4E37" />
          </View>
          <View style={styles.cardBody}>
            <Text style={styles.cardName}>{agent.name}</Text>
            <Text style={styles.cardDesc}>{agent.description}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#ccc" />
        </TouchableOpacity>
      ))}

      <Text style={styles.sectionTitle}>Eficiență operațională</Text>
      {operational.map((agent) => (
        <TouchableOpacity
          key={agent.id}
          style={styles.card}
          onPress={() => router.push(agent.route as any)}
        >
          <View style={styles.cardIcon}>
            <Ionicons name={agent.icon} size={28} color="#6F4E37" />
          </View>
          <View style={styles.cardBody}>
            <Text style={styles.cardName}>{agent.name}</Text>
            <Text style={styles.cardDesc}>{agent.description}</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#ccc" />
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff", padding: 24 },
  title: { fontSize: 28, fontWeight: "bold", marginTop: 16 },
  subtitle: { fontSize: 15, color: "#666", marginTop: 4, marginBottom: 24 },
  sectionTitle: { fontSize: 18, fontWeight: "600", color: "#6F4E37", marginBottom: 12, marginTop: 8 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f8f4f0",
    borderRadius: 14,
    padding: 16,
    marginBottom: 10,
  },
  cardIcon: {
    width: 48,
    height: 48,
    borderRadius: 12,
    backgroundColor: "#fff",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },
  cardBody: { flex: 1 },
  cardName: { fontSize: 16, fontWeight: "600", marginBottom: 3 },
  cardDesc: { fontSize: 13, color: "#666", lineHeight: 18 },
});
