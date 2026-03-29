import { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  FlatList,
  Image,
  TouchableOpacity,
  StyleSheet,
} from "react-native";
import { useRouter } from "expo-router";
import { useAuth } from "../../lib/auth";
import api from "../../lib/api";

type Location = {
  id: string;
  name: string;
  address: string;
};

type Product = {
  id: string;
  name: string;
  price: string;
  image_url: string | null;
};

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [locations, setLocations] = useState<Location[]>([]);
  const [featured, setFeatured] = useState<Product[]>([]);

  useEffect(() => {
    api.get("/locations/").then(({ data }) => setLocations(data)).catch(() => {});
    api.get("/menu/").then(({ data }) => setFeatured(data.slice(0, 6))).catch(() => {});
  }, []);

  const firstName = user?.full_name?.split(" ")[0] || "";

  return (
    <ScrollView style={styles.container}>
      <Text style={styles.greeting}>
        {getGreeting()}, {firstName}!
      </Text>
      <Text style={styles.subtitle}>What would you like to order today?</Text>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Nearby Locations</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {locations.map((loc) => (
            <View key={loc.id} style={styles.locationCard}>
              <Text style={styles.locationName}>{loc.name}</Text>
              <Text style={styles.locationAddress}>{loc.address}</Text>
            </View>
          ))}
          {locations.length === 0 && (
            <Text style={styles.placeholder}>Loading locations...</Text>
          )}
        </ScrollView>
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Featured Items</Text>
          <TouchableOpacity onPress={() => router.push("/(tabs)/menu")}>
            <Text style={styles.viewAll}>View Full Menu</Text>
          </TouchableOpacity>
        </View>
        <FlatList
          data={featured}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => (
            <TouchableOpacity
              style={styles.productCard}
              onPress={() => router.push(`/product/${item.id}`)}
            >
              {item.image_url && (
                <Image source={{ uri: item.image_url }} style={styles.productImage} />
              )}
              <Text style={styles.productName} numberOfLines={1}>
                {item.name}
              </Text>
              <Text style={styles.productPrice}>
                ${Number(item.price).toFixed(2)}
              </Text>
            </TouchableOpacity>
          )}
          ListEmptyComponent={
            <Text style={styles.placeholder}>Loading featured items...</Text>
          }
        />
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, backgroundColor: "#fff" },
  greeting: { fontSize: 28, fontWeight: "bold", marginTop: 16 },
  subtitle: { fontSize: 16, color: "#666", marginTop: 4, marginBottom: 24 },
  section: { marginBottom: 28 },
  sectionHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 20, fontWeight: "600", marginBottom: 12 },
  viewAll: { color: "#6F4E37", fontSize: 14, fontWeight: "600" },
  placeholder: { color: "#999", fontSize: 14 },
  locationCard: {
    backgroundColor: "#f8f4f0",
    borderRadius: 12,
    padding: 16,
    marginRight: 12,
    width: 200,
  },
  locationName: { fontSize: 16, fontWeight: "600", marginBottom: 4 },
  locationAddress: { fontSize: 13, color: "#666" },
  productCard: {
    width: 140,
    marginRight: 12,
    borderRadius: 12,
    overflow: "hidden",
    backgroundColor: "#fff",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  productImage: { width: 140, height: 100 },
  productName: { fontSize: 14, fontWeight: "600", paddingHorizontal: 8, paddingTop: 8 },
  productPrice: {
    fontSize: 14,
    fontWeight: "700",
    color: "#6F4E37",
    paddingHorizontal: 8,
    paddingBottom: 10,
  },
});
