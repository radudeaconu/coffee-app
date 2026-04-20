import { useEffect, useState, useCallback, useMemo } from "react";
import {
  View,
  Text,
  FlatList,
  Image,
  TouchableOpacity,
  ScrollView,
  TextInput,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import api from "../../lib/api";
import { useCart } from "../../lib/cart";
import { useTheme, ThemeColors, spacing, radii, cardShadow } from "../../lib/theme";

type Product = {
  id: string;
  name: string;
  description: string | null;
  price: string;
  category: string;
  image_url: string | null;
};

const CATEGORIES: { key: string; label: string }[] = [
  { key: "all", label: "Toate" },
  { key: "coffee", label: "Cafea" },
  { key: "tea", label: "Ceai" },
  { key: "pastry", label: "Patiserie" },
  { key: "smoothie", label: "Smoothie" },
];

export default function MenuScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const { getItemCount } = useCart();
  const cartCount = getItemCount();
  const [products, setProducts] = useState<Product[]>([]);
  const [category, setCategory] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchProducts = useCallback(async () => {
    try {
      const params = category !== "all" ? { category } : {};
      const { data } = await api.get("/menu/", { params });
      setProducts(data);
    } catch {
      // silently fail
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [category]);

  useEffect(() => {
    setLoading(true);
    fetchProducts();
  }, [fetchProducts]);

  function onRefresh() {
    setRefreshing(true);
    fetchProducts();
  }

  function renderProduct({ item }: { item: Product }) {
    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => router.push(`/product/${item.id}`)}
      >
        {item.image_url && (
          <Image source={{ uri: item.image_url }} style={styles.cardImage} />
        )}
        <View style={styles.cardBody}>
          <Text style={styles.cardName}>{item.name}</Text>
          {item.description && (
            <Text style={styles.cardDesc} numberOfLines={2}>
              {item.description}
            </Text>
          )}
          <Text style={styles.cardPrice}>{Number(item.price).toFixed(2)} lei</Text>
        </View>
      </TouchableOpacity>
    );
  }

  const filtered = search.trim()
    ? products.filter((p) => p.name.toLowerCase().includes(search.toLowerCase()))
    : products;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Meniu</Text>
        <TouchableOpacity onPress={() => router.push("/cart")} style={styles.cartButton}>
          <Ionicons name="cart-outline" size={26} color={colors.primary} />
          {cartCount > 0 && (
            <View style={styles.cartBadge}>
              <Text style={styles.cartBadgeText}>{cartCount}</Text>
            </View>
          )}
        </TouchableOpacity>
      </View>
      <View style={styles.searchContainer}>
        <Ionicons name="search-outline" size={20} color={colors.textMuted} style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Cauta..."
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch("")}>
            <Ionicons name="close-circle" size={20} color={colors.textMuted} />
          </TouchableOpacity>
        )}
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipRow}
        contentContainerStyle={styles.chipRowContent}
      >
        {CATEGORIES.map((cat) => (
          <TouchableOpacity
            key={cat.key}
            style={[styles.chip, category === cat.key && styles.chipActive]}
            onPress={() => setCategory(cat.key)}
          >
            <Text
              style={[
                styles.chipText,
                category === cat.key && styles.chipTextActive,
              ]}
            >
              {cat.label}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {loading ? (
        <ActivityIndicator
          size="large"
          color={colors.primary}
          style={{ marginTop: 40 }}
        />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => item.id}
          renderItem={renderProduct}
          contentContainerStyle={styles.list}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor={colors.primary}
            />
          }
          ListEmptyComponent={
            <Text style={styles.empty}>Nu s-au gasit produse.</Text>
          }
        />
      )}
    </View>
  );
}

function createStyles(colors: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background, paddingTop: 60 },
    header: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "space-between",
      paddingHorizontal: spacing.lg,
      marginBottom: 12,
    },
    title: {
      fontSize: 28,
      fontWeight: "bold",
      color: colors.text,
    },
    cartButton: {
      padding: 4,
    },
    cartBadge: {
      position: "absolute",
      right: -2,
      top: -2,
      backgroundColor: colors.error,
      borderRadius: 9,
      minWidth: 18,
      height: 18,
      paddingHorizontal: 4,
      justifyContent: "center",
      alignItems: "center",
    },
    cartBadgeText: { color: "#fff", fontSize: 11, fontWeight: "700" },
    searchContainer: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.inputBackground,
      borderRadius: radii.md,
      paddingHorizontal: 12,
      marginHorizontal: spacing.lg,
      marginBottom: 12,
    },
    searchIcon: { marginRight: spacing.sm },
    searchInput: { flex: 1, paddingVertical: 10, fontSize: 15, color: colors.text },
    chipRow: { maxHeight: 52, marginBottom: spacing.sm },
    chipRowContent: { paddingHorizontal: 20, gap: spacing.sm, alignItems: "center" },
    chip: {
      height: 36,
      paddingHorizontal: 16,
      borderRadius: radii.xl,
      backgroundColor: colors.chipBackground,
      justifyContent: "center",
      alignItems: "center",
    },
    chipActive: { backgroundColor: colors.chipActiveBackground },
    chipText: { fontSize: 14, fontWeight: "600", color: colors.text, lineHeight: 18 },
    chipTextActive: { color: colors.chipActiveText },
    list: { padding: spacing.md },
    card: {
      flexDirection: "row",
      backgroundColor: colors.cardBackground,
      borderRadius: radii.lg,
      marginBottom: 12,
      overflow: "hidden",
      ...cardShadow(isDark),
    },
    cardImage: { width: 100, height: 100, backgroundColor: colors.surfaceAlt },
    cardBody: { flex: 1, padding: 12, justifyContent: "center" },
    cardName: { fontSize: 16, fontWeight: "600", color: colors.text, marginBottom: 4 },
    cardDesc: { fontSize: 13, color: colors.textSecondary, marginBottom: 6 },
    cardPrice: { fontSize: 16, fontWeight: "700", color: colors.primary },
    empty: { textAlign: "center", color: colors.textMuted, marginTop: 40, fontSize: 14 },
  });
}
