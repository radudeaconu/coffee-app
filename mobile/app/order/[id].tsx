import { useEffect, useState, useMemo, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  RefreshControl,
} from "react-native";
import { useLocalSearchParams, useRouter, useFocusEffect } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import api from "../../lib/api";
import { useTheme, ThemeColors, spacing, radii, cardShadow } from "../../lib/theme";

type OrderItem = {
  id: string;
  product_id: string;
  product_name: string | null;
  quantity: number;
  unit_price: string;
  customizations: Record<string, unknown> | null;
};

type OrderDetail = {
  id: string;
  user_id: string;
  location_id: string;
  location_name: string | null;
  status: string;
  total_amount: string;
  pickup_time: string | null;
  items: OrderItem[];
  created_at: string;
};

const STATUS_LABELS: Record<string, string> = {
  pending: "Noua",
  preparing: "In preparare",
  ready: "Gata de ridicare",
  completed: "Ridicata",
  cancelled: "Anulata",
};

const STATUS_COLORS: Record<string, string> = {
  pending: "#f0ad4e",
  preparing: "#0275d8",
  ready: "#5cb85c",
  completed: "#6c757d",
  cancelled: "#d9534f",
};

const STATUS_ICONS: Record<string, keyof typeof Ionicons.glyphMap> = {
  pending: "time-outline",
  preparing: "cafe-outline",
  ready: "checkmark-circle-outline",
  completed: "bag-check-outline",
  cancelled: "close-circle-outline",
};

const TIMELINE_STEPS = ["pending", "preparing", "ready", "completed"];

export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchOrder = useCallback(async () => {
    try {
      const { data } = await api.get(`/orders/${id}`);
      setOrder(data);
    } catch {
      // silently fail
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      fetchOrder();
    }, [fetchOrder])
  );

  function formatDate(iso: string) {
    const d = new Date(iso);
    return d.toLocaleDateString("ro-RO", {
      weekday: "long",
      day: "numeric",
      month: "long",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  function formatPickupTime(iso: string) {
    const d = new Date(iso);
    return d.toLocaleDateString("ro-RO", {
      weekday: "short",
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  if (!order) {
    return (
      <View style={styles.center}>
        <Ionicons name="alert-circle-outline" size={48} color={colors.textMuted} />
        <Text style={styles.errorText}>Comanda nu a fost gasita</Text>
      </View>
    );
  }

  const shortId = order.id.slice(0, 8).toUpperCase();
  const isCancelled = order.status === "cancelled";
  const currentStepIndex = TIMELINE_STEPS.indexOf(order.status);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => { setRefreshing(true); fetchOrder(); }}
          tintColor={colors.primary}
        />
      }
    >
      {/* Status Header */}
      <View style={styles.statusHeader}>
        <View style={[styles.statusIcon, { backgroundColor: STATUS_COLORS[order.status] || colors.textMuted }]}>
          <Ionicons
            name={STATUS_ICONS[order.status] || "help-outline"}
            size={32}
            color="#fff"
          />
        </View>
        <Text style={styles.statusLabel}>
          {STATUS_LABELS[order.status] || order.status}
        </Text>
        <Text style={styles.orderId}>Comanda #{shortId}</Text>
      </View>

      {/* Timeline */}
      {!isCancelled && (
        <View style={styles.timeline}>
          {TIMELINE_STEPS.map((step, i) => {
            const isActive = i <= currentStepIndex;
            const isLast = i === TIMELINE_STEPS.length - 1;
            return (
              <View key={step} style={styles.timelineStep}>
                <View style={styles.timelineDotRow}>
                  <View
                    style={[
                      styles.timelineDot,
                      isActive && { backgroundColor: STATUS_COLORS[step] },
                    ]}
                  />
                  {!isLast && (
                    <View
                      style={[
                        styles.timelineLine,
                        isActive && i < currentStepIndex && { backgroundColor: STATUS_COLORS[step] },
                      ]}
                    />
                  )}
                </View>
                <Text style={[styles.timelineLabel, isActive && styles.timelineLabelActive]}>
                  {STATUS_LABELS[step]}
                </Text>
              </View>
            );
          })}
        </View>
      )}

      {isCancelled && (
        <View style={styles.cancelledBanner}>
          <Ionicons name="close-circle" size={18} color={colors.error} />
          <Text style={styles.cancelledText}>Aceasta comanda a fost anulata</Text>
        </View>
      )}

      {/* Info Section */}
      <View style={styles.infoCard}>
        {order.location_name && (
          <View style={styles.infoRow}>
            <Ionicons name="location-outline" size={18} color={colors.primary} />
            <Text style={styles.infoLabel}>Locatie</Text>
            <Text style={styles.infoValue}>{order.location_name}</Text>
          </View>
        )}
        {order.pickup_time && (
          <View style={styles.infoRow}>
            <Ionicons name="time-outline" size={18} color={colors.primary} />
            <Text style={styles.infoLabel}>Ora ridicare</Text>
            <Text style={styles.infoValue}>{formatPickupTime(order.pickup_time)}</Text>
          </View>
        )}
        <View style={styles.infoRow}>
          <Ionicons name="calendar-outline" size={18} color={colors.primary} />
          <Text style={styles.infoLabel}>Plasata</Text>
          <Text style={styles.infoValue}>{formatDate(order.created_at)}</Text>
        </View>
      </View>

      {/* Products */}
      <Text style={styles.sectionTitle}>Produse</Text>
      <View style={styles.productsCard}>
        {order.items.map((item, i) => (
          <View
            key={item.id}
            style={[styles.productRow, i < order.items.length - 1 && styles.productRowBorder]}
          >
            <View style={styles.productInfo}>
              <Text style={styles.productName}>{item.product_name || "Produs"}</Text>
              <Text style={styles.productQty}>{item.quantity}x {Number(item.unit_price).toFixed(2)} lei</Text>
            </View>
            <Text style={styles.productTotal}>
              {(item.quantity * Number(item.unit_price)).toFixed(2)} lei
            </Text>
          </View>
        ))}
        <View style={styles.totalRow}>
          <Text style={styles.totalLabel}>Total</Text>
          <Text style={styles.totalValue}>{Number(order.total_amount).toFixed(2)} lei</Text>
        </View>
      </View>

      {/* Edit Button */}
      {order.status === "pending" && (
        <TouchableOpacity
          style={styles.editButton}
          onPress={() => router.push(`/edit-order/${order.id}`)}
          activeOpacity={0.8}
        >
          <Ionicons name="create-outline" size={20} color={colors.buttonText} />
          <Text style={styles.editButtonText}>Modifica comanda</Text>
        </TouchableOpacity>
      )}
    </ScrollView>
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
    content: { padding: spacing.lg, paddingBottom: 40 },

    // Status Header
    statusHeader: { alignItems: "center", marginBottom: spacing.lg },
    statusIcon: {
      width: 64,
      height: 64,
      borderRadius: 32,
      justifyContent: "center",
      alignItems: "center",
      marginBottom: spacing.sm,
    },
    statusLabel: { fontSize: 20, fontWeight: "700", color: colors.text },
    orderId: { fontSize: 14, color: colors.textSecondary, marginTop: 4 },

    // Timeline
    timeline: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: spacing.lg,
      paddingHorizontal: spacing.sm,
    },
    timelineStep: { alignItems: "center", flex: 1 },
    timelineDotRow: { flexDirection: "row", alignItems: "center", width: "100%" },
    timelineDot: {
      width: 14,
      height: 14,
      borderRadius: 7,
      backgroundColor: colors.chipBackground,
      zIndex: 1,
    },
    timelineLine: {
      flex: 1,
      height: 3,
      backgroundColor: colors.chipBackground,
      marginLeft: -1,
    },
    timelineLabel: { fontSize: 10, color: colors.textMuted, marginTop: 6, textAlign: "center" },
    timelineLabelActive: { color: colors.text, fontWeight: "600" },

    // Cancelled
    cancelledBanner: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      backgroundColor: colors.errorLight,
      borderRadius: radii.md,
      padding: 12,
      marginBottom: spacing.lg,
    },
    cancelledText: { fontSize: 14, color: colors.error, fontWeight: "500" },

    // Info Card
    infoCard: {
      backgroundColor: colors.cardBackground,
      borderRadius: radii.lg,
      padding: spacing.md,
      marginBottom: spacing.lg,
      ...cardShadow(isDark),
    },
    infoRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 10,
      paddingVertical: 8,
    },
    infoLabel: { fontSize: 13, color: colors.textSecondary, width: 90 },
    infoValue: { fontSize: 14, color: colors.text, fontWeight: "500", flex: 1 },

    // Products
    sectionTitle: { fontSize: 16, fontWeight: "600", color: colors.text, marginBottom: spacing.sm },
    productsCard: {
      backgroundColor: colors.cardBackground,
      borderRadius: radii.lg,
      padding: spacing.md,
      marginBottom: spacing.lg,
      ...cardShadow(isDark),
    },
    productRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingVertical: 10,
    },
    productRowBorder: { borderBottomWidth: 1, borderBottomColor: colors.border },
    productInfo: { flex: 1 },
    productName: { fontSize: 15, fontWeight: "500", color: colors.text },
    productQty: { fontSize: 13, color: colors.textSecondary, marginTop: 2 },
    productTotal: { fontSize: 15, fontWeight: "600", color: colors.text },
    totalRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      paddingTop: 12,
      marginTop: 4,
      borderTopWidth: 1,
      borderTopColor: colors.border,
    },
    totalLabel: { fontSize: 16, fontWeight: "700", color: colors.text },
    totalValue: { fontSize: 18, fontWeight: "700", color: colors.primary },

    // Edit Button
    editButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      backgroundColor: colors.primary,
      borderRadius: radii.lg,
      paddingVertical: 16,
    },
    editButtonText: { fontSize: 16, fontWeight: "600", color: colors.buttonText },
  });
}
