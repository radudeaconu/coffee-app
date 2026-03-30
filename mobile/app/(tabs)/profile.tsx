import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../../lib/auth";

export default function ProfileScreen() {
  const { user, signOut } = useAuth();

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{user?.full_name}</Text>
      <Text style={styles.email}>{user?.email}</Text>
      <Text style={styles.role}>{user?.role}</Text>

      <View style={styles.loyaltyCard}>
        <View style={styles.loyaltyHeader}>
          <Ionicons name="star" size={24} color="#6F4E37" />
          <Text style={styles.loyaltyTitle}>Puncte loyalty</Text>
        </View>
        <Text style={styles.loyaltyPoints}>{user?.loyalty_points ?? 0}</Text>
        <Text style={styles.loyaltyHint}>
          Câștigi 1 punct pentru fiecare leu cheltuit
        </Text>
      </View>

      <TouchableOpacity style={styles.logoutButton} onPress={signOut}>
        <Text style={styles.logoutText}>Deconectare</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, backgroundColor: "#fff" },
  title: { fontSize: 28, fontWeight: "bold", marginBottom: 4, marginTop: 60 },
  email: { fontSize: 16, color: "#666", marginBottom: 4 },
  role: { fontSize: 14, color: "#999", marginBottom: 24, textTransform: "capitalize" },
  loyaltyCard: {
    backgroundColor: "#f8f4f0",
    borderRadius: 16,
    padding: 20,
    marginBottom: 32,
  },
  loyaltyHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 8,
  },
  loyaltyTitle: { fontSize: 16, fontWeight: "600", color: "#6F4E37" },
  loyaltyPoints: { fontSize: 48, fontWeight: "bold", color: "#6F4E37", marginBottom: 4 },
  loyaltyHint: { fontSize: 13, color: "#999" },
  logoutButton: { borderWidth: 1, borderColor: "#dc3545", borderRadius: 8, padding: 14, alignItems: "center" },
  logoutText: { color: "#dc3545", fontSize: 16, fontWeight: "600" },
});
