import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";

export default function OrderConfirmationScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    orderId: string;
    locationName: string;
    locationAddress: string;
    pickupTime: string;
    pickupDay: string;
    total: string;
  }>();

  const shortId = params.orderId?.slice(-6).toUpperCase() || "------";

  return (
    <View style={styles.container}>
      <View style={styles.iconContainer}>
        <Ionicons name="checkmark-circle" size={80} color="#5cb85c" />
      </View>

      <Text style={styles.title}>Comanda a fost plasată!</Text>
      <Text style={styles.subtitle}>Comanda ta este în curs de procesare</Text>

      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.label}>Număr comandă</Text>
          <Text style={styles.value}>#{shortId}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.label}>Locație</Text>
          <View style={styles.rightCol}>
            <Text style={styles.value}>{params.locationName}</Text>
            <Text style={styles.detail}>{params.locationAddress}</Text>
          </View>
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.label}>Ora ridicare</Text>
          <Text style={styles.value}>
            {params.pickupDay}, {params.pickupTime}
          </Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.label}>Total</Text>
          <Text style={styles.totalValue}>
            {Number(params.total || 0).toFixed(2)} lei
          </Text>
        </View>
      </View>

      <Text style={styles.notifHint}>
        Vei primi o notificare când comanda e gata de ridicare.
      </Text>

      <TouchableOpacity
        style={styles.button}
        onPress={() => router.replace("/(tabs)/home")}
      >
        <Text style={styles.buttonText}>Înapoi la meniu</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#fff",
    padding: 24,
    justifyContent: "center",
  },
  iconContainer: { alignItems: "center", marginBottom: 16 },
  title: {
    fontSize: 24,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 16,
    color: "#666",
    textAlign: "center",
    marginBottom: 32,
  },
  card: {
    backgroundColor: "#f8f4f0",
    borderRadius: 16,
    padding: 20,
    marginBottom: 32,
  },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-start",
    paddingVertical: 10,
  },
  rightCol: { alignItems: "flex-end" },
  label: { fontSize: 15, color: "#666" },
  value: { fontSize: 15, fontWeight: "600", color: "#333" },
  detail: { fontSize: 13, color: "#999", marginTop: 2 },
  totalValue: { fontSize: 18, fontWeight: "700", color: "#6F4E37" },
  divider: { height: 1, backgroundColor: "#e8e0d8" },
  notifHint: {
    fontSize: 14,
    color: "#999",
    textAlign: "center",
    marginBottom: 24,
  },
  button: {
    backgroundColor: "#6F4E37",
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
  },
  buttonText: { color: "#fff", fontSize: 18, fontWeight: "600" },
});
