import { useEffect, useState, useCallback, useMemo } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  ScrollView,
  TextInput,
  StyleSheet,
  RefreshControl,
  Pressable,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import api from "../../lib/api";
import { useCart } from "../../lib/cart";
import { useAuth } from "../../lib/auth";
import { useToast } from "../../lib/toast";
import { useTheme, ThemeColors, spacing, radii } from "../../lib/theme";
import { lightTap, successTap } from "../../lib/haptics";
import CategoryPill from "../../components/menu/CategoryPill";
import FeaturedProductCard from "../../components/menu/FeaturedProductCard";
import BentoProductCard from "../../components/menu/BentoProductCard";
import ProductSkeleton from "../../components/menu/ProductSkeleton";

type Product = {
  id: string;
  name: string;
  description: string | null;
  price: string;
  category: string;
  image_url: string | null;
};

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

const CATEGORIES: { key: string; label: string; icon: IoniconName }[] = [
  { key: "all", label: "Toate", icon: "grid-outline" },
  { key: "coffee", label: "Cafea", icon: "cafe-outline" },
  { key: "tea", label: "Ceai", icon: "leaf-outline" },
  { key: "pastry", label: "Patiserie", icon: "cloud-outline" },
  { key: "smoothie", label: "Smoothie", icon: "ice-cream-outline" },
];

function greeting() {
  const h = new Date().getHours();
  if (h < 11) return "Buna dimineata";
  if (h < 18) return "Buna ziua";
  return "Buna seara";
}

export default function MenuScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { getItemCount, addItem } = useCart();
  const { user } = useAuth();
  const { showToast } = useToast();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const cartCount = getItemCount();
  const firstName = (user?.full_name ?? "").split(" ")[0] || "";
  const greet = greeting();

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

  function handleAdd(p: Product) {
    addItem({
      id: p.id,
      name: p.name,
      price: Number(p.price),
      image_url: p.image_url,
    });
    successTap();
    showToast(`${p.name} adaugat in cos`);
  }

  function handleCategory(key: string) {
    if (key === category) return;
    lightTap();
    setCategory(key);
  }

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? products.filter((p) => p.name.toLowerCase().includes(q)) : products;
  }, [products, search]);

  const featured = filtered[0];
  const rest = filtered.slice(1);

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={[colors.background, colors.surface, colors.background]}
        locations={[0, 0.3, 1]}
        style={StyleSheet.absoluteFill}
      />

      <View style={styles.topSection}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>
              {greet}{firstName ? `, ${firstName}` : ""}
            </Text>
            <Text style={styles.title}>Ce bei azi?</Text>
          </View>
          <TouchableOpacity
            onPress={() => router.push("/cart")}
            style={[styles.cartButton, { backgroundColor: colors.surface }]}
            accessibilityLabel="Deschide cosul"
            accessibilityRole="button"
          >
            <Ionicons name="bag-handle-outline" size={22} color={colors.primary} />
            {cartCount > 0 && (
              <View style={[styles.cartBadge, { backgroundColor: colors.accent }]}>
                <Text style={styles.cartBadgeText}>{cartCount}</Text>
              </View>
            )}
          </TouchableOpacity>
        </View>

        <View style={styles.searchRow}>
          <View style={[styles.searchCard, { backgroundColor: colors.surface }]}>
            <Ionicons name="search-outline" size={20} color={colors.textMuted} />
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              placeholder="Cauta cafea, ceai..."
              placeholderTextColor={colors.textMuted}
              value={search}
              onChangeText={setSearch}
              returnKeyType="search"
            />
            {search.length > 0 && (
              <Pressable
                onPress={() => setSearch("")}
                hitSlop={10}
                accessibilityLabel="Sterge cautarea"
                accessibilityRole="button"
              >
                <Ionicons name="close-circle" size={20} color={colors.textMuted} />
              </Pressable>
            )}
          </View>
        </View>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.categoryRow}
          style={styles.categoryScroll}
        >
          {CATEGORIES.map((cat) => (
            <CategoryPill
              key={cat.key}
              icon={cat.icon}
              label={cat.label}
              active={cat.key === category}
              onPress={() => handleCategory(cat.key)}
              colors={colors}
            />
          ))}
        </ScrollView>

        <View style={[styles.topDivider, { backgroundColor: colors.border }]} />
      </View>

      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.primary} />
        }
      >
        {loading ? (
          <View style={styles.listWrap}>
            <ProductSkeleton colors={colors} isDark={isDark} />
          </View>
        ) : filtered.length === 0 ? (
          <View style={styles.empty}>
            <View style={[styles.emptyIcon, { backgroundColor: colors.surfaceAlt }]}>
              <Ionicons name="cafe-outline" size={40} color={colors.primary} />
            </View>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              Nimic pe filtrul asta
            </Text>
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              Incearca alta categorie sau reseteaza cautarea
            </Text>
            <Pressable
              onPress={() => {
                setSearch("");
                setCategory("all");
              }}
              style={[styles.emptyBtn, { backgroundColor: colors.primary }]}
              accessibilityRole="button"
            >
              <Text style={styles.emptyBtnText}>Reseteaza</Text>
            </Pressable>
          </View>
        ) : (
          <View style={styles.listWrap}>
            {featured && (
              <FeaturedProductCard
                name={featured.name}
                price={Number(featured.price)}
                imageUrl={featured.image_url}
                category={featured.category}
                onPress={() => router.push(`/product/${featured.id}`)}
                onAdd={() => handleAdd(featured)}
                colors={colors}
              />
            )}

            <View style={styles.grid}>
              {rest.map((p, idx) => {
                const wide = (idx + 1) % 5 === 0;
                return (
                  <BentoProductCard
                    key={p.id}
                    name={p.name}
                    price={Number(p.price)}
                    category={p.category}
                    imageUrl={p.image_url}
                    wide={wide}
                    onPress={() => router.push(`/product/${p.id}`)}
                    onAdd={() => handleAdd(p)}
                    colors={colors}
                    isDark={isDark}
                  />
                );
              })}
            </View>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function createStyles(colors: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
    root: { flex: 1, backgroundColor: colors.background },
    topSection: {
      paddingTop: 56,
    },
    scrollContent: { paddingTop: spacing.md, paddingBottom: 80 },
    header: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: spacing.lg,
      marginBottom: spacing.sm,
    },
    greeting: {
      fontSize: 13,
      color: colors.textMuted,
      fontWeight: "600",
      marginBottom: 4,
      letterSpacing: 0.2,
    },
    title: {
      fontSize: 30,
      fontWeight: "800",
      color: colors.text,
      letterSpacing: -0.5,
    },
    cartButton: {
      width: 44,
      height: 44,
      borderRadius: 22,
      justifyContent: "center",
      alignItems: "center",
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: isDark ? 0 : 0.1,
      shadowRadius: 6,
      elevation: 3,
      borderWidth: isDark ? 1 : 0,
      borderColor: colors.border,
    },
    cartBadge: {
      position: "absolute",
      top: -2,
      right: -2,
      minWidth: 18,
      height: 18,
      paddingHorizontal: 4,
      borderRadius: 9,
      alignItems: "center",
      justifyContent: "center",
    },
    cartBadgeText: {
      color: "#1A0F0A",
      fontSize: 11,
      fontWeight: "800",
    },
    searchRow: {
      paddingHorizontal: spacing.lg,
      marginBottom: spacing.sm,
    },
    searchCard: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      paddingHorizontal: 14,
      height: 46,
      borderRadius: radii.xl,
      shadowColor: "#000",
      shadowOffset: { width: 0, height: 3 },
      shadowOpacity: isDark ? 0 : 0.08,
      shadowRadius: 8,
      elevation: 2,
      borderWidth: isDark ? 1 : 0,
      borderColor: colors.border,
    },
    searchInput: {
      flex: 1,
      fontSize: 15,
      paddingVertical: 0,
    },
    categoryScroll: {
      flexGrow: 0,
    },
    categoryRow: {
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
      gap: 14,
      alignItems: "flex-start",
    },
    topDivider: {
      height: 1,
      opacity: 0.4,
      marginTop: 4,
    },
    listWrap: {
      paddingHorizontal: spacing.md,
      marginTop: 4,
    },
    grid: {
      flexDirection: "row",
      flexWrap: "wrap",
      justifyContent: "space-between",
    },
    empty: {
      marginTop: 48,
      alignItems: "center",
      paddingHorizontal: spacing.lg,
    },
    emptyIcon: {
      width: 80,
      height: 80,
      borderRadius: 40,
      justifyContent: "center",
      alignItems: "center",
      marginBottom: 16,
    },
    emptyTitle: {
      fontSize: 18,
      fontWeight: "700",
      marginBottom: 6,
    },
    emptyText: {
      fontSize: 14,
      textAlign: "center",
      marginBottom: 20,
    },
    emptyBtn: {
      paddingHorizontal: 22,
      paddingVertical: 12,
      borderRadius: radii.pill,
    },
    emptyBtnText: {
      color: "#FFFFFF",
      fontSize: 14,
      fontWeight: "700",
    },
  });
}
