import { useMemo } from "react";
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useTheme, ThemeColors, spacing, radii, cardShadow } from "../../lib/theme";

type AgentCard = {
  id: string;
  route: string;
  icon: keyof typeof Ionicons.glyphMap;
  name: string;
  description: string;
  category: string;
};

const AGENTS: AgentCard[] = [
  { id: "1", route: "/agents/profile", icon: "person-circle-outline", name: "Profil Client", description: "Segment comportamental, preferinte si scor risc churn", category: "Fidelizare" },
  { id: "2", route: "/agents/offers", icon: "gift-outline", name: "Oferte Dinamice", description: "Oferte personalizate bazate pe profilul si comportamentul tau", category: "Fidelizare" },
  { id: "3", route: "/agents/reactivation", icon: "heart-outline", name: "Anti-Churn", description: "Detectare si reactivare clienti inactivi cu oferte speciale", category: "Fidelizare" },
  { id: "4", route: "/agents/inventory", icon: "cube-outline", name: "Inventar Predictiv", description: "Predictii consum si comenzi automate stocuri", category: "Operational" },
  { id: "5", route: "/agents/shifts", icon: "calendar-outline", name: "Planificare Ture", description: "Program optimizat baristi pe baza volumului previzionat", category: "Operational" },
  { id: "6", route: "/agents/pricing", icon: "trending-up-outline", name: "Preturi Dinamice", description: "Happy Hour automat si promotii contextuale in timp real", category: "Operational" },
];

export default function AIScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const fidelizare = AGENTS.filter((a) => a.category === "Fidelizare");
  const operational = AGENTS.filter((a) => a.category === "Operational");

  function renderSection(title: string, agents: AgentCard[]) {
    return (
      <>
        <Text style={styles.sectionTitle}>{title}</Text>
        {agents.map((agent) => (
          <TouchableOpacity
            key={agent.id}
            style={styles.card}
            onPress={() => router.push(agent.route as any)}
          >
            <View style={styles.cardIcon}>
              <Ionicons name={agent.icon} size={26} color={colors.primary} />
            </View>
            <View style={styles.cardBody}>
              <Text style={styles.cardName}>{agent.name}</Text>
              <Text style={styles.cardDesc}>{agent.description}</Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
          </TouchableOpacity>
        ))}
      </>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.title}>Agenti AI</Text>
      <Text style={styles.subtitle}>
        6 agenti inteligenti care optimizeaza experienta ta
      </Text>
      {renderSection("Fidelizare clienti", fidelizare)}
      {renderSection("Eficienta operationala", operational)}
    </ScrollView>
  );
}

function createStyles(colors: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background, padding: spacing.lg },
    title: { fontSize: 28, fontWeight: "bold", color: colors.text, marginTop: spacing.md },
    subtitle: { fontSize: 15, color: colors.textSecondary, marginTop: spacing.xs, marginBottom: spacing.lg },
    sectionTitle: { fontSize: 18, fontWeight: "600", color: colors.primary, marginBottom: 12, marginTop: spacing.sm },
    card: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.surfaceAlt,
      borderRadius: radii.lg,
      padding: spacing.md,
      marginBottom: 10,
      ...cardShadow(isDark),
    },
    cardIcon: {
      width: 48,
      height: 48,
      borderRadius: radii.md,
      backgroundColor: colors.surface,
      justifyContent: "center",
      alignItems: "center",
      marginRight: 14,
    },
    cardBody: { flex: 1 },
    cardName: { fontSize: 16, fontWeight: "600", color: colors.text, marginBottom: 3 },
    cardDesc: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  });
}
