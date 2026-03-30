import { useEffect, useState } from "react";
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
import api from "../../lib/api";
import { useCart } from "../../lib/cart";
import { useToast } from "../../lib/toast";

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
        <ActivityIndicator size="large" color="#6F4E37" />
      </View>
    );
  }

  if (!product) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>Produsul nu a fost găsit</Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.backLink}>Înapoi</Text>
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
            <Text style={styles.qtyBtnText}>−</Text>
          </TouchableOpacity>
          <Text style={styles.qtyText}>{quantity}</Text>
          <TouchableOpacity
            style={styles.qtyBtn}
            onPress={() => setQuantity((q) => q + 1)}
          >
            <Text style={styles.qtyBtnText}>+</Text>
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
            showToast(`${product.name} adăugat în coș`);
            router.back();
          }}
        >
          <Text style={styles.addButtonText}>
            Adaugă în coș — {(Number(product.price) * quantity).toFixed(2)} lei
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff" },
  center: { flex: 1, justifyContent: "center", alignItems: "center" },
  image: { width: "100%", height: 300 },
  body: { padding: 24 },
  category: {
    fontSize: 13,
    color: "#6F4E37",
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 4,
  },
  name: { fontSize: 28, fontWeight: "bold", marginBottom: 12 },
  description: { fontSize: 16, color: "#555", lineHeight: 24, marginBottom: 16 },
  price: { fontSize: 24, fontWeight: "700", color: "#6F4E37", marginBottom: 16 },
  quantityRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 20,
    marginBottom: 24,
  },
  qtyBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#f0f0f0",
    justifyContent: "center",
    alignItems: "center",
  },
  qtyBtnText: { fontSize: 22, fontWeight: "600", color: "#333" },
  qtyText: { fontSize: 20, fontWeight: "600", minWidth: 30, textAlign: "center" },
  addButton: {
    backgroundColor: "#6F4E37",
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
  },
  addButtonText: { color: "#fff", fontSize: 18, fontWeight: "600" },
  errorText: { fontSize: 16, color: "#999", marginBottom: 12 },
  backLink: { fontSize: 16, color: "#6F4E37" },
});
