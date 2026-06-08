import { useCallback, useMemo } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useRouter } from "expo-router";
import { useAuth } from "../../lib/auth";
import { lightTap } from "../../lib/haptics";
import { useTheme, ThemeColors, ThemeMode, spacing, radii, cardShadow } from "../../lib/theme";

export default function ProfileScreen() {
  const router = useRouter();
  const { user, signOut, refreshUser } = useAuth();
  const { colors, mode, isDark, setMode } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  useFocusEffect(
    useCallback(() => {
      refreshUser();
    }, [refreshUser])
  );

  const openRewards = () => {
    lightTap();
    router.push("/rewards");
  };

  const themeOptions: { label: string; value: ThemeMode; icon: string }[] = [
    { label: "Sistem", value: "system", icon: "phone-portrait-outline" },
    { label: "Luminos", value: "light", icon: "sunny-outline" },
    { label: "Intunecat", value: "dark", icon: "moon-outline" },
  ];

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <View style={styles.avatarContainer}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {user?.full_name?.charAt(0)?.toUpperCase() || "?"}
          </Text>
        </View>
        <Text style={styles.name}>{user?.full_name}</Text>
        <Text style={styles.email}>{user?.email}</Text>
        <View style={styles.roleBadge}>
          <Text style={styles.roleText}>{user?.role}</Text>
        </View>
      </View>

      <TouchableOpacity
        style={styles.loyaltyCard}
        onPress={openRewards}
        activeOpacity={0.85}
      >
        <View style={styles.loyaltyHeader}>
          <View style={styles.loyaltyIconWrap}>
            <Ionicons name="star" size={20} color={colors.accent} />
          </View>
          <Text style={styles.loyaltyTitle}>Puncte loyalty</Text>
          <View style={{ flex: 1 }} />
          <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
        </View>
        <Text style={styles.loyaltyPoints}>{user?.loyalty_points ?? 0}</Text>
        <Text style={styles.loyaltyCta}>Magazin puncte →</Text>
      </TouchableOpacity>

      {(user?.credit_balance ?? 0) > 0 && (
        <View style={styles.creditCard}>
          <View style={styles.creditHeader}>
            <View style={styles.creditIconWrap}>
              <Ionicons name="wallet" size={20} color={colors.success} />
            </View>
            <Text style={styles.creditTitle}>Credit disponibil</Text>
          </View>
          <Text style={styles.creditAmount}>{Number(user?.credit_balance ?? 0).toFixed(2)} lei</Text>
          <Text style={styles.creditHint}>Se aplica automat la urmatoarea comanda</Text>
        </View>
      )}

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Insights AI</Text>
        <View style={styles.insightsList}>
          {[
            {
              icon: "person-circle-outline" as const,
              label: "Profilul meu AI",
              desc: "Segment, produse favorite, risc inactivitate",
              route: "/agents/profile" as const,
            },
            {
              icon: "gift-outline" as const,
              label: "Ofertele mele",
              desc: "Promoții personalizate active",
              route: "/agents/offers" as const,
            },
            {
              icon: "heart-outline" as const,
              label: "Reactivare",
              desc: "Oferte de bun-venit înapoi",
              route: "/agents/reactivation" as const,
            },
          ].map((item) => (
            <TouchableOpacity
              key={item.route}
              style={styles.insightRow}
              onPress={() => {
                lightTap();
                router.push(item.route);
              }}
              activeOpacity={0.7}
            >
              <View style={styles.insightIcon}>
                <Ionicons name={item.icon} size={20} color={colors.primary} />
              </View>
              <View style={styles.insightBody}>
                <Text style={styles.insightLabel}>{item.label}</Text>
                <Text style={styles.insightDesc}>{item.desc}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Aspect</Text>
        <View style={styles.themeSelector}>
          {themeOptions.map((opt) => (
            <TouchableOpacity
              key={opt.value}
              style={[
                styles.themeOption,
                mode === opt.value && styles.themeOptionActive,
              ]}
              onPress={() => setMode(opt.value)}
            >
              <Ionicons
                name={opt.icon as any}
                size={20}
                color={mode === opt.value ? colors.chipActiveText : colors.textSecondary}
              />
              <Text
                style={[
                  styles.themeOptionText,
                  mode === opt.value && styles.themeOptionTextActive,
                ]}
              >
                {opt.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </View>

      <TouchableOpacity style={styles.logoutButton} onPress={signOut}>
        <Ionicons name="log-out-outline" size={20} color={colors.error} />
        <Text style={styles.logoutText}>Deconectare</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

function createStyles(colors: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background },
    content: { padding: spacing.lg, paddingTop: 60 },
    avatarContainer: { alignItems: "center", marginBottom: spacing.lg },
    avatar: {
      width: 80,
      height: 80,
      borderRadius: 40,
      backgroundColor: colors.primary,
      justifyContent: "center",
      alignItems: "center",
      marginBottom: spacing.md,
    },
    avatarText: { fontSize: 32, fontWeight: "bold", color: colors.buttonText },
    name: { fontSize: 24, fontWeight: "bold", color: colors.text, marginBottom: 4 },
    email: { fontSize: 15, color: colors.textSecondary, marginBottom: spacing.sm },
    roleBadge: {
      backgroundColor: colors.surfaceAlt,
      paddingHorizontal: 14,
      paddingVertical: 4,
      borderRadius: radii.pill,
    },
    roleText: {
      fontSize: 13,
      color: colors.textMuted,
      textTransform: "capitalize",
      fontWeight: "500",
    },
    loyaltyCard: {
      backgroundColor: colors.surfaceAlt,
      borderRadius: radii.lg,
      padding: spacing.lg,
      marginBottom: spacing.lg,
      ...cardShadow(isDark),
    },
    loyaltyHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      marginBottom: spacing.sm,
    },
    loyaltyIconWrap: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: isDark ? "rgba(251,191,36,0.15)" : "rgba(251,191,36,0.2)",
      justifyContent: "center",
      alignItems: "center",
    },
    loyaltyTitle: { fontSize: 16, fontWeight: "600", color: colors.text },
    loyaltyPoints: {
      fontSize: 48,
      fontWeight: "bold",
      color: colors.primary,
      marginBottom: 4,
    },
    loyaltyHint: { fontSize: 13, color: colors.textMuted },
    loyaltyCta: { fontSize: 13, color: colors.primary, fontWeight: "600" },
    creditCard: {
      backgroundColor: colors.surfaceAlt,
      borderRadius: radii.lg,
      padding: spacing.lg,
      marginBottom: spacing.lg,
      ...cardShadow(isDark),
    },
    creditHeader: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      marginBottom: spacing.sm,
    },
    creditIconWrap: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: isDark ? "rgba(34,197,94,0.15)" : "rgba(34,197,94,0.2)",
      justifyContent: "center",
      alignItems: "center",
    },
    creditTitle: { fontSize: 16, fontWeight: "600", color: colors.text },
    creditAmount: {
      fontSize: 32,
      fontWeight: "bold",
      color: colors.success,
      marginBottom: 4,
    },
    creditHint: { fontSize: 13, color: colors.textMuted },
    section: { marginBottom: spacing.lg },
    sectionTitle: {
      fontSize: 16,
      fontWeight: "600",
      color: colors.text,
      marginBottom: spacing.md,
    },
    themeSelector: {
      flexDirection: "row",
      backgroundColor: colors.surfaceAlt,
      borderRadius: radii.md,
      padding: 4,
      gap: 4,
    },
    themeOption: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 6,
      paddingVertical: 12,
      borderRadius: radii.sm,
    },
    themeOptionActive: {
      backgroundColor: colors.chipActiveBackground,
    },
    themeOptionText: {
      fontSize: 14,
      fontWeight: "500",
      color: colors.textSecondary,
    },
    themeOptionTextActive: {
      color: colors.chipActiveText,
      fontWeight: "600",
    },
    logoutButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: spacing.sm,
      borderWidth: 1,
      borderColor: colors.error,
      borderRadius: radii.sm,
      padding: 14,
      marginTop: spacing.sm,
    },
    logoutText: { color: colors.error, fontSize: 16, fontWeight: "600" },
    insightsList: {
      backgroundColor: colors.surfaceAlt,
      borderRadius: radii.md,
      overflow: "hidden",
      ...cardShadow(isDark),
    },
    insightRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: spacing.sm,
      paddingVertical: 14,
      paddingHorizontal: spacing.md,
      borderBottomWidth: 1,
      borderBottomColor: colors.border,
    },
    insightIcon: {
      width: 36,
      height: 36,
      borderRadius: 18,
      backgroundColor: colors.background,
      justifyContent: "center",
      alignItems: "center",
    },
    insightBody: { flex: 1 },
    insightLabel: { fontSize: 15, fontWeight: "600", color: colors.text },
    insightDesc: { fontSize: 12, color: colors.textMuted, marginTop: 2 },
  });
}
