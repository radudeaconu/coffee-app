import { useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, StyleSheet, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import api from "../../lib/api";
import { useTheme, ThemeColors, spacing, radii, cardShadow } from "../../lib/theme";

type OfferProduct = {
  id: string;
  name: string;
  image_url: string | null;
  category: string | null;
};

type SentOffer = {
  id: string;
  offer_type: "welcome_back" | "loyalty_reward" | "happy_hour" | "upsell";
  message_text: string;
  discount_percent: number | null;
  product: OfferProduct | null;
  sent_at: string;
  expires_at: string | null;
};

const TYPE_LABELS: Record<SentOffer["offer_type"], string> = {
  welcome_back: "Reactivare",
  loyalty_reward: "Loialitate",
  happy_hour: "Happy Hour",
  upsell: "Sugestie",
};

function formatExpiry(expiresAt: string | null): string {
  if (!expiresAt) return "Fără expirare";
  const diffMs = new Date(expiresAt).getTime() - Date.now();
  if (diffMs <= 0) return "Expirat";
  const hours = Math.floor(diffMs / (1000 * 60 * 60));
  if (hours < 1) {
    const mins = Math.max(1, Math.floor(diffMs / (1000 * 60)));
    return `Expiră în ${mins} min`;
  }
  if (hours < 24) return `Expiră în ${hours}h`;
  const days = Math.floor(hours / 24);
  return `Expiră în ${days} ${days === 1 ? "zi" : "zile"}`;
}

export default function AgentOffersScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [offers, setOffers] = useState<SentOffer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .get<SentOffer[]>("/users/me/offers")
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

  const [featured, ...rest] = offers;

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Ionicons name="gift-outline" size={40} color={colors.primary} />
        <Text style={styles.title}>Ofertele mele</Text>
      </View>
      <Text style={styles.desc}>
        Oferte personalizate generate de AI pe baza profilului tău, a stocului
        curent și a momentului zilei.
      </Text>

      {!featured ? (
        <View style={styles.emptyCard}>
          <Ionicons name="sparkles-outline" size={32} color={colors.textMuted} />
          <Text style={styles.emptyTitle}>Încă nicio ofertă activă</Text>
          <Text style={styles.emptyDesc}>
            Continuă să comanzi și AI-ul îți va trimite oferte personalizate
            când are cea mai mare valoare pentru tine.
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.offerCard}>
            {featured.discount_percent ? (
              <View style={styles.offerBadge}>
                <Text style={styles.offerBadgeText}>-{featured.discount_percent}%</Text>
              </View>
            ) : null}
            <Text style={styles.offerTitle}>
              {featured.product?.name ?? TYPE_LABELS[featured.offer_type]}
            </Text>
            <Text style={styles.offerDesc}>{featured.message_text}</Text>
            <Text style={styles.offerExpiry}>{formatExpiry(featured.expires_at)}</Text>
          </View>

          {rest.length > 0 ? (
            <>
              <Text style={styles.sectionTitle}>Alte oferte active</Text>
              {rest.map((offer) => (
                <View key={offer.id} style={styles.listItem}>
                  <View style={styles.listDot} />
                  <View style={styles.listBody}>
                    <Text style={styles.listName}>
                      {offer.product?.name ?? TYPE_LABELS[offer.offer_type]}
                      {offer.discount_percent ? ` · -${offer.discount_percent}%` : ""}
                    </Text>
                    <Text style={styles.listDesc} numberOfLines={2}>
                      {offer.message_text}
                    </Text>
                    <Text style={styles.listExpiry}>{formatExpiry(offer.expires_at)}</Text>
                  </View>
                </View>
              ))}
            </>
          ) : null}
        </>
      )}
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
    offerCard: { backgroundColor: colors.primary, borderRadius: radii.lg, padding: 20, marginBottom: spacing.lg },
    offerBadge: { backgroundColor: colors.surface, borderRadius: radii.sm, paddingHorizontal: 10, paddingVertical: 4, alignSelf: "flex-start", marginBottom: 10 },
    offerBadgeText: { fontSize: 16, fontWeight: "bold", color: colors.primary },
    offerTitle: { fontSize: 18, fontWeight: "bold", color: colors.buttonText, marginBottom: 6 },
    offerDesc: { fontSize: 14, color: isDark ? colors.textMuted : "#ddd", lineHeight: 20 },
    offerExpiry: { fontSize: 12, color: isDark ? colors.textMuted : "#cba88a", marginTop: 10 },
    sectionTitle: { fontSize: 16, fontWeight: "600", color: colors.text, marginBottom: 12 },
    listItem: { flexDirection: "row", alignItems: "flex-start", marginBottom: 14 },
    listDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.primary, marginRight: 12, marginTop: 6 },
    listBody: { flex: 1 },
    listName: { fontSize: 15, fontWeight: "600", color: colors.text, marginBottom: 2 },
    listDesc: { fontSize: 13, color: colors.textMuted, lineHeight: 18 },
    listExpiry: { fontSize: 11, color: colors.textMuted, marginTop: 4 },
    emptyCard: { backgroundColor: colors.surfaceAlt, borderRadius: radii.lg, padding: spacing.lg, alignItems: "center", gap: spacing.sm, ...cardShadow(isDark) },
    emptyTitle: { fontSize: 17, fontWeight: "600", color: colors.text, marginTop: spacing.sm },
    emptyDesc: { fontSize: 14, color: colors.textSecondary, textAlign: "center", lineHeight: 20 },
  });
}
