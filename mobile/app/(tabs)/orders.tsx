import { useCallback, useState } from "react";
import {
  View,
  Text,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
} from "react-native";
import { useFocusEffect } from "expo-router";
import api from "../../lib/api";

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
  pending: "Nouă",
  preparing: "În preparare",
  ready: "Gata de ridicare",
  completed: "Ridicată",
  cancelled: "Anulată",
};

const STATUS_COLORS: Record<string, string> = {
  pending: "#f0ad4e",
  preparing: "#0275d8",
  ready: "#5cb85c",
  completed: "#6c757d",
  cancelled: "#d9534f",
};

export default function OrdersScreen() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const fetchOrders = useCallback(async () => {
    try {
      const { data } = await api.get("/orders/");
      setOrders(data);
    } catch {
      // silently fail
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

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
        <ActivityIndicator size="large" color="#6F4E37" />
      </View>
    );
  }

  return (
    <FlatList
      data={orders}
      keyExtractor={(item) => item.id}
      contentContainerStyle={styles.list}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            fetchOrders();
          }}
        />
      }
      ListEmptyComponent={
        <View style={styles.center}>
          <Text style={styles.emptyText}>Nu ai comenzi încă</Text>
        </View>
      }
      renderItem={({ item }) => (
        <View style={styles.card}>
          <View style={styles.cardHeader}>
            <Text style={styles.date}>{formatDate(item.created_at)}</Text>
            <View
              style={[
                styles.statusBadge,
                { backgroundColor: STATUS_COLORS[item.status] || "#999" },
              ]}
            >
              <Text style={styles.statusText}>
                {STATUS_LABELS[item.status] || item.status}
              </Text>
            </View>
          </View>
          {item.items.map((oi, idx) => (
            <Text key={idx} style={styles.itemLine}>
              {oi.quantity}× {oi.product_name || "Produs"} —{" "}
              {(Number(oi.unit_price) * oi.quantity).toFixed(2)} lei
            </Text>
          ))}
          <Text style={styles.total}>
            Total: {Number(item.total_amount).toFixed(2)} lei
          </Text>
        </View>
      )}
    />
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: "center", alignItems: "center", padding: 24 },
  list: { padding: 16, paddingBottom: 32 },
  emptyText: { fontSize: 16, color: "#999" },
  card: {
    backgroundColor: "#fff",
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
  },
  cardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  date: { fontSize: 13, color: "#666" },
  statusBadge: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 },
  statusText: { color: "#fff", fontSize: 12, fontWeight: "600" },
  itemLine: { fontSize: 14, color: "#333", marginBottom: 2 },
  total: { fontSize: 16, fontWeight: "700", color: "#6F4E37", marginTop: 8 },
});
