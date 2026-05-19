import { useCallback, useState, useMemo } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  TouchableOpacity,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import api from "../../lib/api";
import { useAuth } from "../../lib/auth";
import { useTheme, ThemeColors, spacing, radii, cardShadow } from "../../lib/theme";

type OrderItem = {
  product_name: string | null;
  quantity: number;
  unit_price: string;
};

type Order = {
  id: string;
  status: string;
  total_amount: string;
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

export default function OrdersScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const router = useRouter();
  const { refreshUser } = useAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchOrders = useCallback(async () => {
    try {
      const { data } = await api.get("/orders/");
      setOrders(data);
      // Refresh user in parallel so loyalty points / credit balance stay in sync
      // when a barista flips an order to "completed".
      refreshUser();
    } catch {
      // silently fail
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [refreshUser]);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      fetchOrders();
    }, [fetchOrders])
  );

  function formatDate(iso: string) {
    const d = new Date(iso);
    return d.toLocaleDateString("ro-RO", {
      month: "short",
      day: "numeric",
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

  return (
    <FlatList
      data={orders}
      keyExtractor={(item) => item.id}
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.list}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            fetchOrders();
          }}
          tintColor={colors.primary}
        />
      }
      ListEmptyComponent={
        <View style={styles.center}>
          <Ionicons name="receipt-outline" size={48} color={colors.textMuted} />
          <Text style={styles.emptyText}>Nu ai comenzi inca</Text>
        </View>
      }
      renderItem={({ item }) => (
        <TouchableOpacity
          style={styles.card}
          activeOpacity={0.7}
          onPress={() => router.push(`/order/${item.id}`)}
        >
          <View style={styles.cardHeader}>
            <Text style={styles.date}>{formatDate(item.created_at)}</Text>
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: STATUS_COLORS[item.status] || colors.textMuted },
              ]}
            >
              <Text style={styles.statusText}>
                {STATUS_LABELS[item.status] || item.status}
              </Text>
            </View>
          </View>
          {item.items.map((oi, idx) => (
            <Text key={idx} style={styles.itemLine}>
              {oi.quantity}x {oi.product_name || "Produs"} —{" "}
              {(Number(oi.unit_price) * oi.quantity).toFixed(2)} lei
            </Text>
          ))}
          <Text style={styles.total}>
            Total: {Number(item.total_amount).toFixed(2)} lei
          </Text>
        </TouchableOpacity>
      )}
    />
  );
}

function createStyles(colors: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
    center: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      padding: spacing.lg,
      backgroundColor: colors.background,
      gap: spacing.md,
    },
    list: { padding: spacing.md, paddingBottom: 32 },
    emptyText: { fontSize: 16, color: colors.textMuted },
    card: {
      backgroundColor: colors.cardBackground,
      borderRadius: radii.lg,
      padding: spacing.md,
      marginBottom: 12,
      ...cardShadow(isDark),
    },
    cardHeader: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 10,
    },
    date: { fontSize: 13, color: colors.textSecondary },
    statusBadge: { borderRadius: radii.md, paddingHorizontal: 10, paddingVertical: 3 },
    statusText: { color: "#fff", fontSize: 12, fontWeight: "600" },
    itemLine: { fontSize: 14, color: colors.text, marginBottom: 2 },
    total: { fontSize: 16, fontWeight: "700", color: colors.primary, marginTop: spacing.sm },
  });
}
