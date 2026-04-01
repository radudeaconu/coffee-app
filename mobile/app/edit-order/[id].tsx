import { useEffect, useState, useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  TextInput,
  FlatList,
  Modal,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import api from "../../lib/api";
import { useToast } from "../../lib/toast";
import { useTheme, ThemeColors, spacing, radii, cardShadow } from "../../lib/theme";

type OrderItem = {
  product_id: string;
  product_name: string | null;
  quantity: number;
  unit_price: number;
  customizations: Record<string, unknown> | null;
};

type OrderDetail = {
  id: string;
  location_id: string;
  status: string;
  total_amount: string;
  pickup_time: string | null;
  items: {
    id: string;
    product_id: string;
    product_name: string | null;
    quantity: number;
    unit_price: string;
    customizations: Record<string, unknown> | null;
  }[];
};

type Product = {
  id: string;
  name: string;
  price: string;
  category: string;
};

function generateTimeSlots() {
  const slots: string[] = [];
  for (let h = 8; h < 18; h++) {
    for (let m = 0; m < 60; m += 15) {
      slots.push(`${h.toString().padStart(2, "0")}:${m.toString().padStart(2, "0")}`);
    }
  }
  return slots;
}

const TIME_SLOTS = generateTimeSlots();

export default function EditOrderScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { showToast } = useToast();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Editable state
  const [editItems, setEditItems] = useState<OrderItem[]>([]);
  const [dayOffset, setDayOffset] = useState(0);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [pickupChanged, setPickupChanged] = useState(false);

  // Product picker modal
  const [showProductPicker, setShowProductPicker] = useState(false);
  const [products, setProducts] = useState<Product[]>([]);
  const [productSearch, setProductSearch] = useState("");

  useEffect(() => {
    loadOrder();
  }, [id]);

  async function loadOrder() {
    try {
      const { data } = await api.get(`/orders/${id}`);
      setOrder(data);
      setEditItems(
        data.items.map((item: OrderDetail["items"][0]) => ({
          product_id: item.product_id,
          product_name: item.product_name,
          quantity: item.quantity,
          unit_price: Number(item.unit_price),
          customizations: item.customizations,
        }))
      );
      // Parse existing pickup time
      if (data.pickup_time) {
        const pt = new Date(data.pickup_time);
        const h = pt.getHours().toString().padStart(2, "0");
        const m = pt.getMinutes().toString().padStart(2, "0");
        setSelectedTime(`${h}:${m}`);

        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const pickupDay = new Date(pt);
        pickupDay.setHours(0, 0, 0, 0);
        setDayOffset(pickupDay.getTime() > today.getTime() ? 1 : 0);
      }
    } catch {
      Alert.alert("Eroare", "Nu s-a putut incarca comanda");
    } finally {
      setLoading(false);
    }
  }

  async function loadProducts() {
    try {
      const { data } = await api.get("/menu/");
      setProducts(data);
    } catch {
      // silently fail
    }
  }

  function updateItemQuantity(index: number, delta: number) {
    setEditItems((prev) => {
      const updated = [...prev];
      const newQty = updated[index].quantity + delta;
      if (newQty <= 0) {
        updated.splice(index, 1);
      } else {
        updated[index] = { ...updated[index], quantity: newQty };
      }
      return updated;
    });
  }

  function removeItem(index: number) {
    setEditItems((prev) => prev.filter((_, i) => i !== index));
  }

  function addProduct(product: Product) {
    const existing = editItems.findIndex((i) => i.product_id === product.id);
    if (existing >= 0) {
      updateItemQuantity(existing, 1);
    } else {
      setEditItems((prev) => [
        ...prev,
        {
          product_id: product.id,
          product_name: product.name,
          quantity: 1,
          unit_price: Number(product.price),
          customizations: null,
        },
      ]);
    }
    setShowProductPicker(false);
  }

  const newTotal = editItems.reduce((sum, item) => sum + item.unit_price * item.quantity, 0);
  const oldTotal = order ? Number(order.total_amount) : 0;
  const diff = newTotal - oldTotal;

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  function isSlotDisabled(slot: string) {
    if (dayOffset > 0) return false;
    const [h, m] = slot.split(":").map(Number);
    return h * 60 + m <= currentMinutes + 15;
  }

  async function saveChanges() {
    if (editItems.length === 0) {
      Alert.alert("Eroare", "Comanda trebuie sa contina cel putin un produs");
      return;
    }
    setSaving(true);
    try {
      const body: Record<string, unknown> = {};

      // Always send items
      body.items = editItems.map((item) => ({
        product_id: item.product_id,
        quantity: item.quantity,
        customizations: item.customizations,
      }));

      // Send pickup_time if changed
      if (pickupChanged && selectedTime) {
        const pickupDate = new Date();
        pickupDate.setDate(pickupDate.getDate() + dayOffset);
        const [h, m] = selectedTime.split(":").map(Number);
        pickupDate.setHours(h, m, 0, 0);
        body.pickup_time = pickupDate.toISOString();
      }

      const { data } = await api.put(`/orders/${id}`, body);

      let msg = "Comanda a fost modificata";
      if (Number(data.credit_added) > 0) {
        msg += ` (+${Number(data.credit_added).toFixed(2)} lei credit)`;
      } else if (Number(data.amount_due) > 0) {
        msg += ` (${Number(data.amount_due).toFixed(2)} lei de plata)`;
      }
      showToast(msg);
      router.back();
    } catch (e: any) {
      const msg = e?.response?.data?.detail || "Nu s-a putut modifica comanda";
      Alert.alert("Eroare", msg);
    } finally {
      setSaving(false);
    }
  }

  const filteredProducts = products.filter((p) =>
    p.name.toLowerCase().includes(productSearch.toLowerCase())
  );

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!order || order.status !== "pending") {
    return (
      <View style={styles.center}>
        <Ionicons name="lock-closed-outline" size={48} color={colors.textMuted} />
        <Text style={styles.errorText}>Comanda nu poate fi modificata</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        {/* Items Section */}
        <Text style={styles.sectionTitle}>Produse</Text>
        {editItems.map((item, index) => (
          <View key={`${item.product_id}-${index}`} style={styles.itemCard}>
            <View style={styles.itemInfo}>
              <Text style={styles.itemName}>{item.product_name || "Produs"}</Text>
              <Text style={styles.itemPrice}>{item.unit_price.toFixed(2)} lei/buc</Text>
            </View>
            <View style={styles.itemActions}>
              <TouchableOpacity
                style={styles.qtyBtn}
                onPress={() => updateItemQuantity(index, -1)}
              >
                <Ionicons name="remove" size={18} color={colors.primary} />
              </TouchableOpacity>
              <Text style={styles.qtyText}>{item.quantity}</Text>
              <TouchableOpacity
                style={styles.qtyBtn}
                onPress={() => updateItemQuantity(index, 1)}
              >
                <Ionicons name="add" size={18} color={colors.primary} />
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.removeBtn}
                onPress={() => removeItem(index)}
              >
                <Ionicons name="trash-outline" size={18} color={colors.error} />
              </TouchableOpacity>
            </View>
          </View>
        ))}

        <TouchableOpacity
          style={styles.addProductBtn}
          onPress={() => {
            loadProducts();
            setShowProductPicker(true);
          }}
        >
          <Ionicons name="add-circle-outline" size={20} color={colors.primary} />
          <Text style={styles.addProductText}>Adauga produs</Text>
        </TouchableOpacity>

        {/* Pickup Time Section */}
        <Text style={styles.sectionTitle}>Ora de ridicare</Text>
        <View style={styles.dayRow}>
          <TouchableOpacity
            style={[styles.dayBtn, dayOffset === 0 && styles.dayBtnActive]}
            onPress={() => { setDayOffset(0); setSelectedTime(null); setPickupChanged(true); }}
          >
            <Text style={[styles.dayBtnText, dayOffset === 0 && styles.dayBtnTextActive]}>Azi</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.dayBtn, dayOffset === 1 && styles.dayBtnActive]}
            onPress={() => { setDayOffset(1); setSelectedTime(null); setPickupChanged(true); }}
          >
            <Text style={[styles.dayBtnText, dayOffset === 1 && styles.dayBtnTextActive]}>Maine</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.timeGrid}>
          {TIME_SLOTS.map((slot) => {
            const disabled = isSlotDisabled(slot);
            const selected = selectedTime === slot;
            return (
              <TouchableOpacity
                key={slot}
                disabled={disabled}
                style={[
                  styles.timeSlot,
                  selected && styles.timeSlotActive,
                  disabled && styles.timeSlotDisabled,
                ]}
                onPress={() => { setSelectedTime(slot); setPickupChanged(true); }}
              >
                <Text
                  style={[
                    styles.timeSlotText,
                    selected && styles.timeSlotTextActive,
                    disabled && styles.timeSlotTextDisabled,
                  ]}
                >
                  {slot}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </ScrollView>

      {/* Footer */}
      <View style={styles.footer}>
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total nou</Text>
          <Text style={styles.totalValue}>{newTotal.toFixed(2)} lei</Text>
        </View>
        {diff !== 0 && (
          <Text style={[styles.diffText, { color: diff > 0 ? colors.error : colors.success }]}>
            {diff > 0 ? `+${diff.toFixed(2)} lei de plata` : `${diff.toFixed(2)} lei credit`}
          </Text>
        )}
        <TouchableOpacity
          style={[styles.saveBtn, (saving || editItems.length === 0) && styles.saveBtnDisabled]}
          onPress={saveChanges}
          disabled={saving || editItems.length === 0}
        >
          <Text style={styles.saveBtnText}>
            {saving ? "Se salveaza..." : "Salveaza modificarile"}
          </Text>
        </TouchableOpacity>
      </View>

      {/* Product Picker Modal */}
      <Modal visible={showProductPicker} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Adauga produs</Text>
              <TouchableOpacity onPress={() => setShowProductPicker(false)}>
                <Ionicons name="close" size={24} color={colors.text} />
              </TouchableOpacity>
            </View>
            <View style={styles.searchContainer}>
              <Ionicons name="search" size={18} color={colors.textMuted} />
              <TextInput
                style={styles.searchInput}
                placeholder="Cauta produs..."
                placeholderTextColor={colors.textMuted}
                value={productSearch}
                onChangeText={setProductSearch}
              />
            </View>
            <FlatList
              data={filteredProducts}
              keyExtractor={(item) => item.id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.productRow}
                  onPress={() => addProduct(item)}
                >
                  <View>
                    <Text style={styles.productName}>{item.name}</Text>
                    <Text style={styles.productCategory}>{item.category}</Text>
                  </View>
                  <Text style={styles.productPrice}>{Number(item.price).toFixed(2)} lei</Text>
                </TouchableOpacity>
              )}
              ListEmptyComponent={
                <Text style={styles.emptyText}>
                  {products.length === 0 ? "Se incarca..." : "Niciun produs gasit"}
                </Text>
              }
            />
          </View>
        </View>
      </Modal>
    </View>
  );
}

function createStyles(colors: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
    center: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colors.background,
      gap: spacing.sm,
    },
    errorText: { fontSize: 16, color: colors.textMuted },
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg, paddingBottom: spacing.md },
    sectionTitle: {
      fontSize: 18,
      fontWeight: "600",
      color: colors.text,
      marginBottom: 12,
      marginTop: spacing.md,
    },

    // Item cards
    itemCard: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      backgroundColor: colors.cardBackground,
      borderRadius: radii.md,
      padding: 14,
      marginBottom: spacing.sm,
      ...cardShadow(isDark),
    },
    itemInfo: { flex: 1 },
    itemName: { fontSize: 15, fontWeight: "600", color: colors.text },
    itemPrice: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
    itemActions: { flexDirection: "row", alignItems: "center", gap: 6 },
    qtyBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.chipBackground,
      justifyContent: "center",
      alignItems: "center",
    },
    qtyText: { fontSize: 16, fontWeight: "600", color: colors.text, minWidth: 24, textAlign: "center" },
    removeBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.errorLight,
      justifyContent: "center",
      alignItems: "center",
      marginLeft: 4,
    },

    // Add product button
    addProductBtn: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      paddingVertical: 14,
      borderRadius: radii.md,
      borderWidth: 1.5,
      borderColor: colors.primary,
      borderStyle: "dashed",
      marginBottom: spacing.sm,
    },
    addProductText: { fontSize: 15, fontWeight: "600", color: colors.primary },

    // Day picker
    dayRow: { flexDirection: "row", gap: 12, marginBottom: spacing.md },
    dayBtn: {
      flex: 1,
      paddingVertical: 12,
      borderRadius: radii.sm,
      backgroundColor: colors.chipBackground,
      alignItems: "center",
    },
    dayBtnActive: { backgroundColor: colors.primary },
    dayBtnText: { fontSize: 16, fontWeight: "600", color: colors.text },
    dayBtnTextActive: { color: colors.buttonText },

    // Time grid
    timeGrid: { flexDirection: "row", flexWrap: "wrap", gap: spacing.sm },
    timeSlot: {
      width: "22%",
      paddingVertical: 10,
      borderRadius: radii.sm,
      backgroundColor: colors.surfaceAlt,
      alignItems: "center",
    },
    timeSlotActive: { backgroundColor: colors.primary },
    timeSlotDisabled: { backgroundColor: colors.chipBackground, opacity: 0.4 },
    timeSlotText: { fontSize: 14, fontWeight: "500", color: colors.text },
    timeSlotTextActive: { color: colors.buttonText },
    timeSlotTextDisabled: { color: colors.textMuted },

    // Footer
    footer: {
      padding: 20,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.surface,
    },
    totalRow: { flexDirection: "row", justifyContent: "space-between", marginBottom: 4 },
    totalLabel: { fontSize: 18, fontWeight: "600", color: colors.text },
    totalValue: { fontSize: 22, fontWeight: "700", color: colors.primary },
    diffText: { fontSize: 14, fontWeight: "600", marginBottom: spacing.sm },
    saveBtn: {
      backgroundColor: colors.primary,
      borderRadius: radii.md,
      padding: 16,
      alignItems: "center",
    },
    saveBtnDisabled: { opacity: 0.5 },
    saveBtnText: { color: colors.buttonText, fontSize: 18, fontWeight: "600" },

    // Modal
    modalOverlay: {
      flex: 1,
      backgroundColor: colors.overlay,
      justifyContent: "flex-end",
    },
    modalContent: {
      backgroundColor: colors.surface,
      borderTopLeftRadius: radii.xl,
      borderTopRightRadius: radii.xl,
      maxHeight: "70%",
      paddingBottom: 40,
    },
    modalHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      padding: spacing.lg,
      paddingBottom: spacing.sm,
    },
    modalTitle: { fontSize: 20, fontWeight: "700", color: colors.text },
    searchContainer: {
      flexDirection: "row",
      alignItems: "center",
      backgroundColor: colors.inputBackground,
      borderRadius: radii.md,
      marginHorizontal: spacing.lg,
      marginBottom: spacing.md,
      paddingHorizontal: 12,
      gap: 8,
    },
    searchInput: { flex: 1, paddingVertical: 10, fontSize: 15, color: colors.text },
    productRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingVertical: 14,
      paddingHorizontal: spacing.lg,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    productName: { fontSize: 15, fontWeight: "500", color: colors.text },
    productCategory: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
    productPrice: { fontSize: 15, fontWeight: "600", color: colors.primary },
    emptyText: { fontSize: 15, color: colors.textMuted, textAlign: "center", padding: spacing.lg },
  });
}
