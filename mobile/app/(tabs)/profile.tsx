import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { useAuth } from "../../lib/auth";

export default function ProfileScreen() {
  const { user, signOut } = useAuth();

  return (
    <View style={styles.container}>
      <Text style={styles.title}>{user?.full_name}</Text>
      <Text style={styles.email}>{user?.email}</Text>
      <Text style={styles.role}>{user?.role}</Text>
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
  role: { fontSize: 14, color: "#999", marginBottom: 32, textTransform: "capitalize" },
  logoutButton: { borderWidth: 1, borderColor: "#dc3545", borderRadius: 8, padding: 14, alignItems: "center" },
  logoutText: { color: "#dc3545", fontSize: 16, fontWeight: "600" },
});
