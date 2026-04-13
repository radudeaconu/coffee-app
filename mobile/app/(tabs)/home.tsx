import { useEffect, useState, useMemo } from "react";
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
import { useTheme, ThemeColors, spacing, radii, cardShadow } from "../../lib/theme";

type Location = {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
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
  if (h < 12) return "Buna dimineata";
  if (h < 17) return "Buna ziua";
  return "Buna seara";
}

export default function HomeScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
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
      <Text style={styles.subtitle}>Ce ai dori sa comanzi azi?</Text>

      <View style={styles.searchContainer}>
        <Ionicons name="search-outline" size={20} color={colors.textMuted} style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Cauta produse..."
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch("")}>
            <Ionicons name="close-circle" size={20} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>

      {search.trim().length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Rezultate cautare</Text>
          {searchResults.length === 0 ? (
            <Text style={styles.placeholder}>Nu s-au gasit produse</Text>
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
            <View style={styles.sectionHeader}>
              <Text style={styles.sectionTitle}>Locatii</Text>
              <TouchableOpacity onPress={() => router.push("/map")}>
                <Text style={styles.viewAll}>Vezi pe harta</Text>
              </TouchableOpacity>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {locations.map((loc) => (
                <TouchableOpacity
                  key={loc.id}
                  style={styles.locationCard}
                  onPress={() => router.push({ pathname: "/map", params: { selectedId: loc.id } })}
                >
                  <Ionicons name="location-outline" size={18} color={colors.primary} style={{ marginBottom: 6 }} />
                  <Text style={styles.locationName}>{loc.name}</Text>
                  <Text style={styles.locationAddress}>{loc.address}</Text>
                </TouchableOpacity>
              ))}
              {locations.length === 0 && (
                <Text style={styles.placeholder}>Se incarca locatiile...</Text>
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
                <Text style={styles.placeholder}>Se incarca produsele...</Text>
              }
            />
          </View>
        </>
      )}
    </ScrollView>
  );
}

function createStyles(colors: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
    container: { flex: 1, padding: spacing.lg, backgroundColor: colors.background },
    greeting: { fontSize: 28, fontWeight: "bold", color: colors.text, marginTop: spacing.md },
    subtitle: { fontSize: 16, color: colors.textSecondary, marginTop: spacing.xs, marginBottom: spacing.md },
    searchContainer: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.inputBackground,
      borderRadius: radii.md,
      paddingHorizontal: 12,
      marginBottom: spacing.lg,
    },
    searchIcon: { marginRight: spacing.sm },
    searchInput: { flex: 1, paddingVertical: 12, fontSize: 16, color: colors.text },
    section: { marginBottom: 28 },
    sectionHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 12,
    },
    sectionTitle: { fontSize: 20, fontWeight: "600", color: colors.text },
    viewAll: { color: colors.primary, fontSize: 14, fontWeight: "600" },
    placeholder: { color: colors.textMuted, fontSize: 14 },
    locationCard: {
      backgroundColor: colors.surfaceAlt,
      borderRadius: radii.lg,
      padding: spacing.md,
      marginRight: 12,
      width: 200,
      ...cardShadow(isDark),
    },
    locationName: { fontSize: 16, fontWeight: "600", color: colors.text, marginBottom: 4 },
    locationAddress: { fontSize: 13, color: colors.textSecondary },
    productCard: {
      width: 150,
      marginRight: 12,
      borderRadius: radii.lg,
      overflow: "hidden",
      backgroundColor: colors.cardBackground,
      ...cardShadow(isDark),
    },
    productImage: { width: 150, height: 110, backgroundColor: colors.surfaceAlt },
    productName: {
      fontSize: 14,
      fontWeight: "600",
      color: colors.text,
      paddingHorizontal: 10,
      paddingTop: 10,
    },
    productPrice: {
      fontSize: 15,
      fontWeight: "700",
      color: colors.primary,
      paddingHorizontal: 10,
      paddingBottom: 12,
      paddingTop: 4,
    },
    searchCard: {
      flexDirection: "row",
      backgroundColor: colors.cardBackground,
      borderRadius: radii.lg,
      marginBottom: 10,
      overflow: "hidden",
      ...cardShadow(isDark),
    },
    searchCardImage: { width: 80, height: 80, backgroundColor: colors.surfaceAlt },
    searchCardBody: { flex: 1, padding: 12, justifyContent: "center" },
    searchCardName: { fontSize: 16, fontWeight: "600", color: colors.text, marginBottom: 4 },
    searchCardPrice: { fontSize: 15, fontWeight: "700", color: colors.primary },
  });
}
