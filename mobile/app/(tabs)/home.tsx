import { useEffect, useState } from "react";
import {
  View,
  Text,
  ScrollView,
  FlatList,
  Image,
  TouchableOpacity,
  TextInput,
  StyleSheet,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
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
  category: string;
  image_url: string | null;
};

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Bună dimineața";
  if (h < 17) return "Bună ziua";
  return "Bună seara";
}

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const [locations, setLocations] = useState<Location[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    api.get("/locations/").then(({ data }) => setLocations(data)).catch(() => {});
    api.get("/menu/").then(({ data }) => setProducts(data)).catch(() => {});
  }, []);

  const firstName = user?.full_name?.split(" ")[0] || "";
  const featured = products.slice(0, 6);
  const searchResults = search.trim()
    ? products.filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))
    : [];

  return (
    <ScrollView style={styles.container} keyboardShouldPersistTaps="handled">
      <Text style={styles.greeting}>
        {getGreeting()}, {firstName}!
      </Text>
      <Text style={styles.subtitle}>Ce ai dori să comanzi azi?</Text>

      <View style={styles.searchContainer}>
        <Ionicons name="search-outline" size={20} color="#999" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Caută produse..."
          placeholderTextColor="#999"
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch("")}>
            <Ionicons name="close-circle" size={20} color="#999" />
          </TouchableOpacity>
        )}
      </View>

      {search.trim().length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Rezultate căutare</Text>
          {searchResults.length === 0 ? (
            <Text style={styles.placeholder}>Nu s-au găsit produse</Text>
          ) : (
            searchResults.map((item) => (
              <TouchableOpacity
                key={item.id}
                style={styles.searchCard}
                onPress={() => router.push(`/product/${item.id}`)}
              >
                {item.image_url && (
                  <Image source={{ uri: item.image_url }} style={styles.searchCardImage} />
                )}
                <View style={styles.searchCardBody}>
                  <Text style={styles.searchCardName}>{item.name}</Text>
                  <Text style={styles.searchCardPrice}>
                    {Number(item.price).toFixed(2)} lei
                  </Text>
                </View>
              </TouchableOpacity>
            ))
          )}
        </View>
      ) : (
        <>
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Locații</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {locations.map((loc) => (
                <View key={loc.id} style={styles.locationCard}>
                  <Text style={styles.locationName}>{loc.name}</Text>
                  <Text style={styles.locationAddress}>{loc.address}</Text>
                </View>
              ))}
              {locations.length === 0 && (
                <Text style={styles.placeholder}>Se încarcă locațiile...</Text>
              )}
            </ScrollView>
          </View>

          <View style={styles.section}>
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Populare azi</Text>
              <TouchableOpacity onPress={() => router.push("/(tabs)/menu")}>
                <Text style={styles.viewAll}>Vezi tot meniul</Text>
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
                    {Number(item.price).toFixed(2)} lei
                  </Text>
                </TouchableOpacity>
              )}
              ListEmptyComponent={
                <Text style={styles.placeholder}>Se încarcă produsele...</Text>
              }
            />
          </View>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, padding: 24, backgroundColor: "#fff" },
  greeting: { fontSize: 28, fontWeight: "bold", marginTop: 16 },
  subtitle: { fontSize: 16, color: "#666", marginTop: 4, marginBottom: 16 },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#f5f5f5",
    borderRadius: 12,
    paddingHorizontal: 12,
    marginBottom: 24,
  },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, paddingVertical: 12, fontSize: 16, color: "#333" },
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
  searchCard: {
    flexDirection: "row",
    backgroundColor: "#fff",
    borderRadius: 12,
    marginBottom: 10,
    overflow: "hidden",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  searchCardImage: { width: 80, height: 80 },
  searchCardBody: { flex: 1, padding: 12, justifyContent: "center" },
  searchCardName: { fontSize: 16, fontWeight: "600", marginBottom: 4 },
  searchCardPrice: { fontSize: 15, fontWeight: "700", color: "#6F4E37" },
});
