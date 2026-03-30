import { useEffect, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Image,
  ScrollView,
} from "react-native";
import { useRouter } from "expo-router";
import { useCart } from "../lib/cart";
import api from "../lib/api";

type Location = {
  id: string;
  name: string;
  address: string;
};

export default function CartScreen() {
  const router = useRouter();
  const { items, updateQuantity, removeItem, clearCart, getTotal } = useCart();
  const [placing, setPlacing] = useState(false);
  const [locations, setLocations] = useState<Location[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<string | null>(null);

  useEffect(() => {
    api
      .get("/locations/")
      .then(({ data }) => {
        setLocations(data);
        if (data.length > 0) setSelectedLocation(data[0].id);
      })
      .catch(() => {});
  }, []);

  async function placeOrder() {
    if (items.length === 0) return;
    if (!selectedLocation) {
      Alert.alert("Eroare", "Selectează o locație de ridicare");
      return;
    }

    setPlacing(true);
    try {
      await api.post("/orders/", {
        location_id: selectedLocation,
        items: items.map((i) => ({
          product_id: i.id,
          quantity: i.quantity,
        })),
      });

      clearCart();
      Alert.alert("Comandă plasată!", "Comanda ta a fost trimisă.", [
        { text: "OK", onPress: () => router.back() },
      ]);
    } catch (e: any) {
      const msg = e?.response?.data?.detail || "Nu s-a putut plasa comanda";
      Alert.alert("Eroare", msg);
    } finally {
      setPlacing(false);
    }
  }

  if (items.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Text style={styles.emptyText}>Coșul tău e gol</Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.browseLink}>Vezi meniul</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <FlatList
        data={items}
        keyExtractor={(item) => item.id}
        renderItem={({ item }) => (
          <View style={styles.card}>
            {item.image_url && (
              <Image source={{ uri: item.image_url }} style={styles.cardImage} />
            )}
            <View style={styles.cardBody}>
              <Text style={styles.cardName}>{item.name}</Text>
              <Text style={styles.cardPrice}>
                {(item.price * item.quantity).toFixed(2)} lei
              </Text>
              <View style={styles.quantityRow}>
                <TouchableOpacity
                  style={styles.qtyBtn}
                  onPress={() => updateQuantity(item.id, item.quantity - 1)}
                >
                  <Text style={styles.qtyBtnText}>-</Text>
                </TouchableOpacity>
                <Text style={styles.qtyText}>{item.quantity}</Text>
                <TouchableOpacity
                  style={styles.qtyBtn}
                  onPress={() => updateQuantity(item.id, item.quantity + 1)}
                >
                  <Text style={styles.qtyBtnText}>+</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => removeItem(item.id)}>
                  <Text style={styles.removeText}>Șterge</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
        contentContainerStyle={styles.list}
        ListFooterComponent={
          <View style={styles.locationSection}>
            <Text style={styles.locationTitle}>Locație de ridicare</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}>
              {locations.map((loc) => (
                <TouchableOpacity
                  key={loc.id}
                  style={[
                    styles.locationChip,
                    selectedLocation === loc.id && styles.locationChipActive,
                  ]}
                  onPress={() => setSelectedLocation(loc.id)}
                >
                  <Text
                    style={[
                      styles.locationChipName,
                      selectedLocation === loc.id && styles.locationChipTextActive,
                    ]}
                  >
                    {loc.name}
                  </Text>
                  <Text
                    style={[
                      styles.locationChipAddr,
                      selectedLocation === loc.id && styles.locationChipTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {loc.address}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        }
      />
      <View style={styles.footer}>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.totalAmount}>{getTotal().toFixed(2)} lei</Text>
        </View>
        <TouchableOpacity
          style={[styles.orderButton, !selectedLocation && styles.orderButtonDisabled]}
          onPress={placeOrder}
          disabled={placing || !selectedLocation}
        >
          <Text style={styles.orderButtonText}>
            {placing ? "Se plasează..." : "Plasează comanda"}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff" },
  emptyContainer: { flex: 1, justifyContent: "center", alignItems: "center" },
  emptyText: { fontSize: 18, color: "#999", marginBottom: 12 },
  browseLink: { fontSize: 16, color: "#6F4E37", fontWeight: "600" },
  list: { padding: 16 },
  card: {
    flexDirection: "row",
    backgroundColor: "#fff",
    borderRadius: 12,
    marginBottom: 12,
    overflow: "hidden",
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  cardImage: { width: 80, height: 80 },
  cardBody: { flex: 1, padding: 12 },
  cardName: { fontSize: 16, fontWeight: "600", marginBottom: 2 },
  cardPrice: { fontSize: 15, fontWeight: "700", color: "#6F4E37", marginBottom: 8 },
  quantityRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  qtyBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#f0f0f0",
    justifyContent: "center",
    alignItems: "center",
  },
  qtyBtnText: { fontSize: 18, fontWeight: "600", color: "#333" },
  qtyText: { fontSize: 16, fontWeight: "600", minWidth: 20, textAlign: "center" },
  removeText: { color: "#dc3545", fontSize: 13, marginLeft: 8 },
  locationSection: { marginTop: 8, marginBottom: 16 },
  locationTitle: { fontSize: 18, fontWeight: "600", marginBottom: 12 },
  locationChip: {
    backgroundColor: "#f8f4f0",
    borderRadius: 12,
    padding: 12,
    marginRight: 10,
    width: 180,
    borderWidth: 2,
    borderColor: "transparent",
  },
  locationChipActive: { borderColor: "#6F4E37", backgroundColor: "#6F4E37" },
  locationChipName: { fontSize: 14, fontWeight: "600", color: "#333" },
  locationChipAddr: { fontSize: 12, color: "#666", marginTop: 2 },
  locationChipTextActive: { color: "#fff" },
  footer: {
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: "#eee",
  },
  totalRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  totalLabel: { fontSize: 18, fontWeight: "600" },
  totalAmount: { fontSize: 22, fontWeight: "700", color: "#6F4E37" },
  orderButton: {
    backgroundColor: "#6F4E37",
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
  },
  orderButtonDisabled: { opacity: 0.5 },
  orderButtonText: { color: "#fff", fontSize: 18, fontWeight: "600" },
});
