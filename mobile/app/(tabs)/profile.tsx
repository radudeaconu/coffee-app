import { View, Text, TouchableOpacity, StyleSheet } from "react-native";

export default function ProfileScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Profile</Text>
      <Text style={styles.email}>user@example.com</Text>
      <TouchableOpacity style={styles.logoutButton}>
        <Text style={styles.logoutText}>Log Out</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, backgroundColor: "#fff" },
  title: { fontSize: 28, fontWeight: "bold", marginBottom: 4 },
  email: { fontSize: 16, color: "#666", marginBottom: 32 },
  logoutButton: { borderWidth: 1, borderColor: "#dc3545", borderRadius: 8, padding: 14, alignItems: "center" },
  logoutText: { color: "#dc3545", fontSize: 16, fontWeight: "600" },
});
