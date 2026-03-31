import { useEffect, useState, useMemo } from "react";
import {
  View,
  Text,
  Image,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  ScrollView,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import api from "../../lib/api";
import { useCart } from "../../lib/cart";
import { useToast } from "../../lib/toast";
import { useTheme, ThemeColors, spacing, radii, cardShadow } from "../../lib/theme";

type Product = {
  id: string;
  name: string;
  description: string | null;
  price: string;
  category: string;
  image_url: string | null;
};

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { addItem } = useCart();
  const { showToast } = useToast();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [quantity, setQuantity] = useState(1);

  useEffect(() => {
    async function load() {
      try {
        const { data } = await api.get(`/menu/${id}`);
        setProduct(data);
      } catch {
        // product not found
      } finally {
        setLoading(false);
      }
    }
    load();
  }, [id]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!product) {
    return (
      <View style={styles.center}>
        <Ionicons name="cafe-outline" size={48} color={colors.textMuted} />
        <Text style={styles.errorText}>Produsul nu a fost gasit</Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backLink}>Inapoi</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      {product.image_url && (
        <Image source={{ uri: product.image_url }} style={styles.image} />
      )}
      <View style={styles.body}>
        <Text style={styles.category}>
          {product.category.charAt(0).toUpperCase() + product.category.slice(1)}
        </Text>
        <Text style={styles.name}>{product.name}</Text>
        {product.description && (
          <Text style={styles.description}>{product.description}</Text>
        )}
        <Text style={styles.price}>{Number(product.price).toFixed(2)} lei</Text>
        <View style={styles.quantityRow}>
          <TouchableOpacity
            style={styles.qtyBtn}
            onPress={() => setQuantity((q) => Math.max(1, q - 1))}
          >
            <Ionicons name="remove" size={20} color={colors.text} />
          </TouchableOpacity>
          <Text style={styles.qtyText}>{quantity}</Text>
          <TouchableOpacity
            style={styles.qtyBtn}
            onPress={() => setQuantity((q) => q + 1)}
          >
            <Ionicons name="add" size={20} color={colors.text} />
          </TouchableOpacity>
        </View>
        <TouchableOpacity
          style={styles.addButton}
          onPress={() => {
            addItem(
              {
                id: product.id,
                name: product.name,
                price: Number(product.price),
                image_url: product.image_url,
              },
              quantity
            );
            showToast(`${product.name} adaugat in cos`);
            router.back();
          }}
        >
          <Ionicons name="cart-outline" size={20} color={colors.buttonText} style={{ marginRight: 8 }} />
          <Text style={styles.addButtonText}>
            Adauga in cos — {(Number(product.price) * quantity).toFixed(2)} lei
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

function createStyles(colors: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    center: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colors.background,
      gap: spacing.md,
    },
    image: { width: "100%", height: 300, backgroundColor: colors.surfaceAlt },
    body: { padding: spacing.lg },
    category: {
      fontSize: 13,
      color: colors.primary,
      fontWeight: "600",
      textTransform: "uppercase",
      letterSpacing: 1,
      marginBottom: spacing.xs,
    },
    name: { fontSize: 28, fontWeight: "bold", color: colors.text, marginBottom: 12 },
    description: { fontSize: 16, color: colors.textSecondary, lineHeight: 24, marginBottom: spacing.md },
    price: { fontSize: 24, fontWeight: "700", color: colors.primary, marginBottom: spacing.md },
    quantityRow: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 20,
      marginBottom: spacing.lg,
    },
    qtyBtn: {
      width: 44,
      height: 44,
      borderRadius: 22,
      backgroundColor: colors.chipBackground,
      justifyContent: "center",
      alignItems: "center",
    },
    qtyText: { fontSize: 20, fontWeight: "600", color: colors.text, minWidth: 30, textAlign: "center" },
    addButton: {
      backgroundColor: colors.primary,
      borderRadius: radii.md,
      padding: 16,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
    },
    addButtonText: { color: colors.buttonText, fontSize: 17, fontWeight: "600" },
    errorText: { fontSize: 16, color: colors.textMuted },
    backLink: { fontSize: 16, color: colors.primary, fontWeight: "600" },
  });
}
