import { useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, StyleSheet, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import api from "../../lib/api";
import { useTheme, ThemeColors, spacing, radii, cardShadow } from "../../lib/theme";

type SentOffer = {
  id: string;
  offer_type: string;
  message_text: string;
  discount_percent: number | null;
  sent_at: string;
  expires_at: string | null;
};

function formatExpiry(expiresAt: string | null): string {
  if (!expiresAt) return "Fără expirare";
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return "Expirat";
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  if (hours < 24) return `Expiră în ${hours}h`;
  const days = Math.floor(hours / 24);
  return `Expiră în ${days} ${days === 1 ? "zi" : "zile"}`;
}

export default function AgentReactivationScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [offers, setOffers] = useState<SentOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get<SentOffer[]>("/users/me/offers", { params: { offer_type: "welcome_back" } })
      .then((resp) => {
        if (!cancelled) setOffers(resp.data ?? []);
      })
      .catch(() => {
        if (!cancelled) setError("Nu am putut încărca ofertele. Încearcă din nou.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <View style={[styles.container, styles.centered]}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  if (error) {
    return (
      <View style={[styles.container, styles.centered]}>
        <Text style={styles.emptyTitle}>Eroare</Text>
        <Text style={styles.emptyDesc}>{error}</Text>
      </View>
    );
  }

  const active = offers[0];

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Ionicons name="heart-outline" size={40} color={colors.primary} />
        <Text style={styles.title}>Reactivare</Text>
      </View>
      <Text style={styles.desc}>
        AI-ul detectează când nu ai mai trecut pe la noi și îți trimite oferte
        personalizate pentru a te readuce.
      </Text>

      {active ? (
        <View style={styles.welcomeCard}>
          <View style={styles.welcomeBadgeRow}>
            <View style={styles.welcomeBadge}>
              <Text style={styles.welcomeBadgeText}>Ofertă activă</Text>
            </View>
            {active.discount_percent ? (
              <View style={styles.discountBadge}>
                <Text style={styles.discountBadgeText}>-{active.discount_percent}%</Text>
              </View>
            ) : null}
          </View>
          <Text style={styles.welcomeTitle}>Bine ai revenit!</Text>
          <Text style={styles.welcomeDesc}>{active.message_text}</Text>
          <Text style={styles.welcomeExpiry}>{formatExpiry(active.expires_at)}</Text>
        </View>
      ) : (
        <View style={styles.welcomeCard}>
          <Text style={styles.welcomeTitle}>Ești pe drumul cel bun</Text>
          <Text style={styles.welcomeDesc}>
            Nu ai nevoie de o ofertă de reactivare — comenzi regulat. Continuă!
          </Text>
        </View>
      )}

      <Text style={styles.sectionTitle}>Cum funcționează</Text>
      {[
        { icon: "time-outline" as const, text: "Monitorizare: detectează când treci de frecvența ta normală" },
        { icon: "analytics-outline" as const, text: "Analiză: frecvența ta normală vs. absența curentă" },
        { icon: "chatbubble-outline" as const, text: "Acțiune: mesaj personalizat + ofertă de reactivare" },
      ].map((step, i) => (
        <View key={i} style={styles.step}>
          <View style={styles.stepIcon}>
            <Ionicons name={step.icon} size={22} color={colors.primary} />
          </View>
          <Text style={styles.stepText}>{step.text}</Text>
        </View>
      ))}
    </ScrollView>
  );
}

function createStyles(colors: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
    container: { flex: 1, backgroundColor: colors.background, padding: spacing.lg },
    centered: { justifyContent: "center", alignItems: "center" },
    header: { alignItems: "center", marginBottom: 20, marginTop: spacing.md },
    title: { fontSize: 24, fontWeight: "bold", color: colors.text, marginTop: spacing.sm },
    desc: { fontSize: 15, color: colors.textSecondary, lineHeight: 22, marginBottom: spacing.lg },
    welcomeCard: { backgroundColor: colors.surfaceAlt, borderRadius: radii.lg, padding: 20, marginBottom: spacing.lg, ...cardShadow(isDark) },
    welcomeBadgeRow: { flexDirection: "row", gap: spacing.sm, marginBottom: spacing.sm },
    welcomeBadge: { backgroundColor: colors.success, borderRadius: radii.sm, paddingHorizontal: 10, paddingVertical: 4 },
    welcomeBadgeText: { fontSize: 11, fontWeight: "600", color: "#fff" },
    discountBadge: { backgroundColor: colors.primary, borderRadius: radii.sm, paddingHorizontal: 10, paddingVertical: 4 },
    discountBadgeText: { fontSize: 11, fontWeight: "700", color: colors.buttonText },
    welcomeTitle: { fontSize: 20, fontWeight: "bold", color: colors.primary, marginBottom: spacing.sm },
    welcomeDesc: { fontSize: 15, color: colors.textSecondary, lineHeight: 22 },
    welcomeExpiry: { fontSize: 12, color: colors.textMuted, marginTop: spacing.sm },
    sectionTitle: { fontSize: 16, fontWeight: "600", color: colors.text, marginBottom: 12, marginTop: spacing.sm },
    step: { flexDirection: "row", alignItems: "center", marginBottom: 14 },
    stepIcon: { width: 40, height: 40, borderRadius: 10, backgroundColor: colors.surfaceAlt, justifyContent: "center", alignItems: "center", marginRight: 12 },
    stepText: { flex: 1, fontSize: 14, color: colors.textSecondary, lineHeight: 20 },
    emptyTitle: { fontSize: 17, fontWeight: "600", color: colors.text },
    emptyDesc: { fontSize: 14, color: colors.textSecondary, textAlign: "center", lineHeight: 20 },
  });
}
