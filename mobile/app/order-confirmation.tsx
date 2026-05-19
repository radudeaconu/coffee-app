import { useEffect, useMemo } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuth } from "../lib/auth";
import { useTheme, ThemeColors, spacing, radii, cardShadow } from "../lib/theme";

export default function OrderConfirmationScreen() {
  const router = useRouter();
  const { colors, isDark } = useTheme();
  const { refreshUser } = useAuth();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);
  const params = useLocalSearchParams<{
    orderId: string;
    locationName: string;
    locationAddress: string;
    pickupTime: string;
    pickupDay: string;
    total: string;
    paymentStatus?: string;
    creditApplied?: string;
    rewardDiscount?: string;
  }>();

  const shortId = params.orderId?.slice(-6).toUpperCase() || "------";
  const creditApplied = Number(params.creditApplied ?? 0);
  const rewardDiscount = Number(params.rewardDiscount ?? 0);
  const paymentStatus = params.paymentStatus ?? "pending";
  const paymentLabel =
    paymentStatus === "paid"
      ? "Platit"
      : paymentStatus === "refunded"
      ? "Rambursat"
      : paymentStatus === "failed"
      ? "Plata esuata"
      : "In procesare";

  return (
    <View style={styles.container}>
      <View style={styles.iconContainer}>
        <View style={styles.iconCircle}>
          <Ionicons name="checkmark" size={40} color="#fff" />
        </View>
      </View>

      <Text style={styles.title}>Comanda a fost plasata!</Text>
      <Text style={styles.subtitle}>Comanda ta este in curs de procesare</Text>

      <View style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.label}>Numar comanda</Text>
          <Text style={styles.value}>#{shortId}</Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.label}>Locatie</Text>
          <View style={styles.rightCol}>
            <Text style={styles.value}>{params.locationName}</Text>
            <Text style={styles.detail}>{params.locationAddress}</Text>
          </View>
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.label}>Ora ridicare</Text>
          <Text style={styles.value}>
            {params.pickupDay}, {params.pickupTime}
          </Text>
        </View>
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.label}>Total</Text>
          <Text style={styles.totalValue}>
            {Number(params.total || 0).toFixed(2)} lei
          </Text>
        </View>
        {rewardDiscount > 0 && (
          <>
            <View style={styles.divider} />
            <View style={styles.row}>
              <Text style={styles.label}>Oferta loyalty</Text>
              <Text style={styles.value}>-{rewardDiscount.toFixed(2)} lei</Text>
            </View>
          </>
        )}
        {creditApplied > 0 && (
          <>
            <View style={styles.divider} />
            <View style={styles.row}>
              <Text style={styles.label}>Credit aplicat</Text>
              <Text style={styles.value}>-{creditApplied.toFixed(2)} lei</Text>
            </View>
          </>
        )}
        <View style={styles.divider} />
        <View style={styles.row}>
          <Text style={styles.label}>Plata</Text>
          <Text style={styles.value}>{paymentLabel}</Text>
        </View>
      </View>

      <Text style={styles.notifHint}>
        Vei primi o notificare cand comanda e gata de ridicare.
      </Text>

      <TouchableOpacity
        style={styles.button}
        onPress={() => router.replace("/(tabs)/home")}
      >
        <Text style={styles.buttonText}>Inapoi la meniu</Text>
      </TouchableOpacity>
    </View>
  );
}

function createStyles(colors: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: colors.background,
      padding: spacing.lg,
      justifyContent: "center",
    },
    iconContainer: { alignItems: "center", marginBottom: spacing.md },
    iconCircle: {
      width: 72,
      height: 72,
      borderRadius: 36,
      backgroundColor: colors.success,
      justifyContent: "center",
      alignItems: "center",
    },
    title: {
      fontSize: 24,
      fontWeight: "bold",
      color: colors.text,
      textAlign: "center",
      marginBottom: spacing.sm,
    },
    subtitle: {
      fontSize: 16,
      color: colors.textSecondary,
      textAlign: "center",
      marginBottom: spacing.xl,
    },
    card: {
      backgroundColor: colors.surfaceAlt,
      borderRadius: radii.lg,
      padding: 20,
      marginBottom: spacing.xl,
      ...cardShadow(isDark),
    },
    row: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "flex-start",
      paddingVertical: 10,
    },
    rightCol: { alignItems: "flex-end" },
    label: { fontSize: 15, color: colors.textSecondary },
    value: { fontSize: 15, fontWeight: "600", color: colors.text },
    detail: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
    totalValue: { fontSize: 18, fontWeight: "700", color: colors.primary },
    divider: { height: 1, backgroundColor: colors.border },
    notifHint: {
      fontSize: 14,
      color: colors.textMuted,
      textAlign: "center",
      marginBottom: spacing.lg,
    },
    button: {
      backgroundColor: colors.primary,
      borderRadius: radii.md,
      padding: 16,
      alignItems: "center",
    },
    buttonText: { color: colors.buttonText, fontSize: 18, fontWeight: "600" },
  });
}
