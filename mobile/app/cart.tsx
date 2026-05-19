import { useMemo, useState } from "react";
import {
  View,
  Text,
  FlatList,
  TouchableOpacity,
  StyleSheet,
  Image,
} from "react-native";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import api from "../lib/api";
import { useAuth } from "../lib/auth";
import { useCart } from "../lib/cart";
import { useToast } from "../lib/toast";
import { useTheme, ThemeColors, spacing, radii, cardShadow } from "../lib/theme";

export default function CartScreen() {
  const router = useRouter();
  const {
    items,
    updateQuantity,
    removeItem,
    getTotal,
    redemption,
    clearRedemption,
  } = useCart();
  const { refreshUser } = useAuth();
  const { showToast } = useToast();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [removingRedemption, setRemovingRedemption] = useState(false);

  const handleRemoveRedemption = async () => {
    if (!redemption || removingRedemption) return;
    setRemovingRedemption(true);
    // Best-effort cancel — refunds points server-side. We always clear local
    // state at the end so the user is unblocked even if the request fails
    // (the redemption will auto-expire after its 7-day TTL anyway).
    try {
      await api.post(`/rewards/redemptions/${redemption.id}/cancel`);
      await refreshUser();
      showToast("Puncte returnate in cont.");
    } catch {
      showToast("Nu am putut anula oferta. Incearca din nou mai tarziu.");
    } finally {
      clearRedemption();
      setRemovingRedemption(false);
    }
  };

  if (items.length === 0) {
    return (
      <View style={styles.emptyContainer}>
        <Ionicons name="cart-outline" size={56} color={colors.textMuted} />
        <Text style={styles.emptyText}>Cosul tau e gol</Text>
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
                  <Ionicons name="remove" size={16} color={colors.text} />
                </TouchableOpacity>
                <Text style={styles.qtyText}>{item.quantity}</Text>
                <TouchableOpacity
                  style={styles.qtyBtn}
                  onPress={() => updateQuantity(item.id, item.quantity + 1)}
                >
                  <Ionicons name="add" size={16} color={colors.text} />
                </TouchableOpacity>
                <TouchableOpacity onPress={() => removeItem(item.id)}>
                  <Text style={styles.removeText}>Sterge</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        )}
        contentContainerStyle={styles.list}
      />
      <View style={styles.footer}>
        {redemption && (
          <View style={styles.redemptionBanner}>
            <View style={styles.redemptionIconWrap}>
              <Ionicons name="gift" size={18} color={colors.accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.redemptionTitle}>Oferta aplicata</Text>
              <Text style={styles.redemptionDetail} numberOfLines={1}>
                {redemption.rewardName} · cod {redemption.code}
              </Text>
            </View>
            <TouchableOpacity
              onPress={handleRemoveRedemption}
              disabled={removingRedemption}
              hitSlop={8}
            >
              <Ionicons name="close-circle" size={22} color={colors.textMuted} />
            </TouchableOpacity>
          </View>
        )}
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.totalAmount}>{getTotal().toFixed(2)} lei</Text>
        </View>
        {redemption && (
          <Text style={styles.redemptionFootnote}>
            Reducerea se aplica automat la plata.
          </Text>
        )}
        <TouchableOpacity
          style={styles.orderButton}
          onPress={() => router.push("/checkout")}
        >
          <Text style={styles.orderButtonText}>Alege ora de ridicare</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function createStyles(colors: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    emptyContainer: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      backgroundColor: colors.background,
      gap: spacing.md,
    },
    emptyText: { fontSize: 18, color: colors.textMuted },
    browseLink: { fontSize: 16, color: colors.primary, fontWeight: "600" },
    list: { padding: spacing.md },
    card: {
      flexDirection: "row",
      backgroundColor: colors.cardBackground,
      borderRadius: radii.lg,
      marginBottom: 12,
      overflow: "hidden",
      ...cardShadow(isDark),
    },
    cardImage: { width: 80, height: 80, backgroundColor: colors.surfaceAlt },
    cardBody: { flex: 1, padding: 12 },
    cardName: { fontSize: 16, fontWeight: "600", color: colors.text, marginBottom: 2 },
    cardPrice: { fontSize: 15, fontWeight: "700", color: colors.primary, marginBottom: spacing.sm },
    quantityRow: { flexDirection: "row", alignItems: "center", gap: 12 },
    qtyBtn: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: colors.chipBackground,
      justifyContent: "center",
      alignItems: "center",
    },
    qtyText: { fontSize: 16, fontWeight: "600", color: colors.text, minWidth: 20, textAlign: "center" },
    removeText: { color: colors.error, fontSize: 13, marginLeft: spacing.sm, fontWeight: "500" },
    footer: {
      padding: 20,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.surface,
    },
    totalRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: spacing.md,
    },
    totalLabel: { fontSize: 18, fontWeight: "600", color: colors.text },
    totalAmount: { fontSize: 22, fontWeight: "700", color: colors.primary },
    orderButton: {
      backgroundColor: colors.primary,
      borderRadius: radii.md,
      padding: 16,
      alignItems: "center",
    },
    orderButtonText: { color: colors.buttonText, fontSize: 18, fontWeight: "600" },
    redemptionBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      backgroundColor: colors.surfaceAlt,
      borderRadius: radii.md,
      padding: spacing.sm + 2,
      marginBottom: spacing.md,
    },
    redemptionIconWrap: {
      width: 32,
      height: 32,
      borderRadius: 16,
      backgroundColor: isDark ? "rgba(251,191,36,0.15)" : "rgba(251,191,36,0.2)",
      justifyContent: "center",
      alignItems: "center",
    },
    redemptionTitle: { fontSize: 13, fontWeight: "700", color: colors.text },
    redemptionDetail: { fontSize: 12, color: colors.textMuted, marginTop: 1 },
    redemptionFootnote: { fontSize: 12, color: colors.textMuted, marginBottom: spacing.sm, marginTop: -spacing.sm },
  });
}
