import { useEffect, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { useCart } from "../lib/cart";
import { sendLocalNotification } from "../lib/notifications";
import api from "../lib/api";

type Location = {
  id: string;
  name: string;
  address: string;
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

export default function CheckoutScreen() {
  const router = useRouter();
  const { items, clearCart, getTotal } = useCart();
  const [locations, setLocations] = useState<Location[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<string | null>(null);
  const [dayOffset, setDayOffset] = useState(0); // 0 = azi, 1 = mâine
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);

  useEffect(() => {
    api
      .get("/locations/")
      .then(({ data }) => {
        setLocations(data);
        if (data.length > 0) setSelectedLocation(data[0].id);
      })
      .catch(() => {});
  }, []);

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  function isSlotDisabled(slot: string) {
    if (dayOffset > 0) return false;
    const [h, m] = slot.split(":").map(Number);
    return h * 60 + m <= currentMinutes + 15; // at least 15 min from now
  }

  function getPickupDate() {
    const d = new Date();
    d.setDate(d.getDate() + dayOffset);
    return d;
  }

  async function placeOrder() {
    if (!selectedLocation || !selectedTime) return;

    setPlacing(true);
    try {
      const pickupDate = getPickupDate();
      const [h, m] = selectedTime.split(":").map(Number);
      pickupDate.setHours(h, m, 0, 0);

      const { data } = await api.post("/orders/", {
        location_id: selectedLocation,
        pickup_time: pickupDate.toISOString(),
        items: items.map((i) => ({
          product_id: i.id,
          quantity: i.quantity,
        })),
      });

      const loc = locations.find((l) => l.id === selectedLocation);
      const shortId = data.id.slice(-6).toUpperCase();
      sendLocalNotification(
        "Comandă plasată!",
        `Comanda #${shortId} a fost trimisă. Ridicare: ${dayOffset === 0 ? "azi" : "mâine"} la ${selectedTime}.`
      ).catch(() => {});
      clearCart();
      router.replace({
        pathname: "/order-confirmation",
        params: {
          orderId: data.id,
          locationName: loc?.name || "",
          locationAddress: loc?.address || "",
          pickupTime: selectedTime,
          pickupDay: dayOffset === 0 ? "Azi" : "Mâine",
          total: data.total_amount,
        },
      });
    } catch (e: any) {
      const msg = e?.response?.data?.detail || "Nu s-a putut plasa comanda";
      Alert.alert("Eroare", msg);
    } finally {
      setPlacing(false);
    }
  }

  const selectedLocationObj = locations.find((l) => l.id === selectedLocation);

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Finalizare comandă</Text>

        <Text style={styles.sectionTitle}>Locație de ridicare</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.locationRow}>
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

        <Text style={styles.sectionTitle}>Alege ziua</Text>
        <View style={styles.dayRow}>
          <TouchableOpacity
            style={[styles.dayBtn, dayOffset === 0 && styles.dayBtnActive]}
            onPress={() => { setDayOffset(0); setSelectedTime(null); }}
          >
            <Text style={[styles.dayBtnText, dayOffset === 0 && styles.dayBtnTextActive]}>
              Azi
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.dayBtn, dayOffset === 1 && styles.dayBtnActive]}
            onPress={() => { setDayOffset(1); setSelectedTime(null); }}
          >
            <Text style={[styles.dayBtnText, dayOffset === 1 && styles.dayBtnTextActive]}>
              Mâine
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionTitle}>Alege ora de ridicare</Text>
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
                onPress={() => setSelectedTime(slot)}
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

      <View style={styles.footer}>
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Total</Text>
          <Text style={styles.summaryAmount}>{getTotal().toFixed(2)} lei</Text>
        </View>
        {selectedLocationObj && selectedTime && (
          <Text style={styles.summaryDetail}>
            {selectedLocationObj.name} · {dayOffset === 0 ? "Azi" : "Mâine"}, {selectedTime}
          </Text>
        )}
        <TouchableOpacity
          style={[
            styles.placeButton,
            (!selectedLocation || !selectedTime) && styles.placeButtonDisabled,
          ]}
          onPress={placeOrder}
          disabled={placing || !selectedLocation || !selectedTime}
        >
          <Text style={styles.placeButtonText}>
            {placing ? "Se plasează..." : "Plasează comanda"}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#fff" },
  content: { padding: 24, paddingBottom: 16 },
  title: { fontSize: 24, fontWeight: "bold", marginBottom: 24 },
  sectionTitle: { fontSize: 18, fontWeight: "600", marginBottom: 12, marginTop: 8 },
  locationRow: { marginBottom: 16 },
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
  dayRow: { flexDirection: "row", gap: 12, marginBottom: 16 },
  dayBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 10,
    backgroundColor: "#f0f0f0",
    alignItems: "center",
  },
  dayBtnActive: { backgroundColor: "#6F4E37" },
  dayBtnText: { fontSize: 16, fontWeight: "600", color: "#333" },
  dayBtnTextActive: { color: "#fff" },
  timeGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  timeSlot: {
    width: "22%",
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: "#f8f4f0",
    alignItems: "center",
  },
  timeSlotActive: { backgroundColor: "#6F4E37" },
  timeSlotDisabled: { backgroundColor: "#f0f0f0", opacity: 0.4 },
  timeSlotText: { fontSize: 14, fontWeight: "500", color: "#333" },
  timeSlotTextActive: { color: "#fff" },
  timeSlotTextDisabled: { color: "#999" },
  footer: {
    padding: 20,
    borderTopWidth: 1,
    borderTopColor: "#eee",
  },
  summaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  summaryLabel: { fontSize: 18, fontWeight: "600" },
  summaryAmount: { fontSize: 22, fontWeight: "700", color: "#6F4E37" },
  summaryDetail: { fontSize: 14, color: "#666", marginBottom: 16 },
  placeButton: {
    backgroundColor: "#6F4E37",
    borderRadius: 12,
    padding: 16,
    alignItems: "center",
  },
  placeButtonDisabled: { opacity: 0.5 },
  placeButtonText: { color: "#fff", fontSize: 18, fontWeight: "600" },
});
