import { View, Text, StyleSheet } from "react-native";

export default function HomeScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.greeting}>Good morning!</Text>
      <Text style={styles.subtitle}>What would you like to order today?</Text>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Nearby Locations</Text>
        <Text style={styles.placeholder}>No locations loaded yet.</Text>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Featured Items</Text>
        <Text style={styles.placeholder}>No featured items yet.</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, backgroundColor: "#fff" },
  greeting: { fontSize: 28, fontWeight: "bold", marginTop: 16 },
  subtitle: { fontSize: 16, color: "#666", marginTop: 4, marginBottom: 24 },
  section: { marginBottom: 24 },
  sectionTitle: { fontSize: 20, fontWeight: "600", marginBottom: 8 },
  placeholder: { color: "#999", fontSize: 14 },
});
