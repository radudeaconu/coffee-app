import { useEffect, useState, useMemo } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Alert,
} from "react-native";
import { useRouter } from "expo-router";
import { useStripe } from "@stripe/stripe-react-native";
import { useCart } from "../lib/cart";
import { sendLocalNotification } from "../lib/notifications";
import api from "../lib/api";
import { useTheme, ThemeColors, spacing, radii } from "../lib/theme";
import { useUserLocation, findNearestLocation } from "../lib/location";

type Location = {
  id: string;
  name: string;
  address: string;
  latitude: number;
  longitude: number;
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
  const { items, clearCart, getTotal, redemption } = useCart();
  const { colors } = useTheme();
  const styles = useMemo(() => createStyles(colors), [colors]);
  const { userCoords } = useUserLocation();
  const { initPaymentSheet, presentPaymentSheet } = useStripe();
  const [locations, setLocations] = useState<Location[]>([]);
  const [selectedLocation, setSelectedLocation] = useState<string | null>(null);
  const [usedGps, setUsedGps] = useState(false);
  const [dayOffset, setDayOffset] = useState(0);
  const [selectedTime, setSelectedTime] = useState<string | null>(null);
  const [placing, setPlacing] = useState(false);

  useEffect(() => {
    api
      .get("/locations/")
      .then(({ data }) => {
        setLocations(data);
        if (data.length > 0) {
          const nearestId = findNearestLocation(userCoords, data);
          if (nearestId) {
            setSelectedLocation(nearestId);
            setUsedGps(true);
          } else {
            setSelectedLocation(data[0].id);
          }
        }
      })
      .catch(() => {});
  }, []);

  const now = new Date();
  const currentMinutes = now.getHours() * 60 + now.getMinutes();

  function isSlotDisabled(slot: string) {
    if (dayOffset > 0) return false;
    const [h, m] = slot.split(":").map(Number);
    return h * 60 + m <= currentMinutes + 15;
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
        ...(redemption ? { redemption_code: redemption.code } : {}),
      });

      if (data.payment_required) {
        const paymentOk = await runPaymentSheet(data);
        if (!paymentOk) {
          return;
        }
      }

      const loc = locations.find((l) => l.id === selectedLocation);
      const shortId = data.id.slice(-6).toUpperCase();
      sendLocalNotification(
        "Comanda plasata!",
        `Comanda #${shortId} a fost trimisa. Ridicare: ${dayOffset === 0 ? "azi" : "maine"} la ${selectedTime}.`
      ).catch(() => {});
      clearCart();
      router.replace({
        pathname: "/order-confirmation",
        params: {
          orderId: data.id,
          locationName: loc?.name || "",
          locationAddress: loc?.address || "",
          pickupTime: selectedTime,
          pickupDay: dayOffset === 0 ? "Azi" : "Maine",
          total: data.total_amount,
          paymentStatus: data.payment_status,
          creditApplied: data.credit_applied,
          rewardDiscount: data.reward_discount,
        },
      });
    } catch (e: any) {
      const msg = e?.response?.data?.detail || "Nu s-a putut plasa comanda";
      Alert.alert("Eroare", msg);
    } finally {
      setPlacing(false);
    }
  }

  async function runPaymentSheet(orderData: {
    client_secret: string;
    publishable_key?: string | null;
  }): Promise<boolean> {
    const initRes = await initPaymentSheet({
      paymentIntentClientSecret: orderData.client_secret,
      merchantDisplayName: "Coffee Chain",
      allowsDelayedPaymentMethods: false,
    });
    if (initRes.error) {
      Alert.alert("Eroare plata", initRes.error.message);
      return false;
    }
    const presentRes = await presentPaymentSheet();
    if (presentRes.error) {
      // Code "Canceled" means the user dismissed the sheet — don't treat as error.
      if (presentRes.error.code === "Canceled") {
        Alert.alert(
          "Plata anulata",
          "Comanda nu a fost confirmata. Poti relua plata sau modifica comanda."
        );
      } else {
        Alert.alert("Eroare plata", presentRes.error.message);
      }
      return false;
    }
    return true;
  }

  const selectedLocationObj = locations.find((l) => l.id === selectedLocation);

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Finalizare comanda</Text>

        <Text style={styles.sectionTitle}>Locatie de ridicare</Text>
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

        {usedGps && (
          <Text style={styles.gpsHint}>Selectata automat pe baza locatiei tale</Text>
        )}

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
              Maine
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
        {redemption && (
          <Text style={styles.redemptionLine}>
            Oferta {redemption.rewardName} aplicata · cod {redemption.code}
          </Text>
        )}
        <View style={styles.summaryRow}>
          <Text style={styles.summaryLabel}>Total</Text>
          <Text style={styles.summaryAmount}>{getTotal().toFixed(2)} lei</Text>
        </View>
        {selectedLocationObj && selectedTime && (
          <Text style={styles.summaryDetail}>
            {selectedLocationObj.name} · {dayOffset === 0 ? "Azi" : "Maine"}, {selectedTime}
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
            {placing ? "Se plaseaza..." : "Plaseaza comanda"}
          </Text>
        </TouchableOpacity>
      </View>
    </View>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg, paddingBottom: spacing.md },
    title: { fontSize: 24, fontWeight: "bold", color: colors.text, marginBottom: spacing.lg },
    sectionTitle: { fontSize: 18, fontWeight: "600", color: colors.text, marginBottom: 12, marginTop: spacing.sm },
    locationRow: { marginBottom: 6 },
    gpsHint: { fontSize: 12, color: colors.textMuted, marginBottom: spacing.md, fontStyle: "italic" },
    locationChip: {
      backgroundColor: colors.surfaceAlt,
      borderRadius: radii.md,
      padding: 12,
      marginRight: 10,
      width: 180,
      borderWidth: 2,
      borderColor: "transparent",
    },
    locationChipActive: { borderColor: colors.primary, backgroundColor: colors.primary },
    locationChipName: { fontSize: 14, fontWeight: "600", color: colors.text },
    locationChipAddr: { fontSize: 12, color: colors.textSecondary, marginTop: 2 },
    locationChipTextActive: { color: colors.buttonText },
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
    timeGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.sm,
    },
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
    footer: {
      padding: 20,
      borderTopWidth: 1,
      borderTopColor: colors.border,
      backgroundColor: colors.surface,
    },
    summaryRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      marginBottom: 4,
    },
    summaryLabel: { fontSize: 18, fontWeight: "600", color: colors.text },
    summaryAmount: { fontSize: 22, fontWeight: "700", color: colors.primary },
    summaryDetail: { fontSize: 14, color: colors.textSecondary, marginBottom: spacing.md },
    placeButton: {
      backgroundColor: colors.primary,
      borderRadius: radii.md,
      padding: 16,
      alignItems: "center",
    },
    placeButtonDisabled: { opacity: 0.5 },
    placeButtonText: { color: colors.buttonText, fontSize: 18, fontWeight: "600" },
    redemptionLine: {
      fontSize: 13,
      color: colors.success,
      fontWeight: "600",
      marginBottom: 6,
    },
  });
}
