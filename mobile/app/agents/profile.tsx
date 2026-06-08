import { useEffect, useMemo, useState } from "react";
import { View, Text, ScrollView, StyleSheet, ActivityIndicator } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import api from "../../lib/api";
import { useTheme, ThemeColors, spacing, radii, cardShadow } from "../../lib/theme";

type FavoriteProduct = {
  id: string;
  name: string;
  image_url: string | null;
  category: string | null;
};

type CustomerProfile = {
  favorite_category: string | null;
  preferred_hour_start: number | null;
  preferred_hour_end: number | null;
  preferred_days: number[] | null;
  avg_order_value: number | null;
  total_orders: number;
  total_spent: number;
  visit_frequency_days: number | null;
  last_order_date: string | null;
  churn_risk_score: number;
  segment_label: string | null;
  favorite_products: FavoriteProduct[];
};

function formatHourRange(start: number | null, end: number | null): string | null {
  if (start === null && end === null) return null;
  const s = start ?? end ?? 0;
  const e = end ?? start ?? 0;
  if (s === e) return `${pad(s)}:00`;
  return `${pad(s)}:00 - ${pad(e + 1)}:00`;
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

const DAY_NAMES = ["Luni", "Marți", "Miercuri", "Joi", "Vineri", "Sâmbătă", "Duminică"];

function formatDays(days: number[] | null): string | null {
  if (!days || days.length === 0) return null;
  const sorted = [...days].sort((a, b) => a - b);
  return sorted.map((d) => DAY_NAMES[d] ?? "?").join(", ");
}

function churnTone(score: number, colors: ThemeColors): { color: string; label: string } {
  if (score < 0.3) return { color: colors.success, label: "Scăzut" };
  if (score < 0.7) return { color: colors.warning, label: "Moderat" };
  return { color: colors.error, label: "Ridicat" };
}

export default function AgentProfileScreen() {
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [profile, setProfile] = useState<CustomerProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [hasProfile, setHasProfile] = useState(true);

  useEffect(() => {
    let cancelled = false;
    api
      .get<CustomerProfile>("/users/me/profile", { validateStatus: (s) => s === 200 || s === 204 })
      .then((resp) => {
        if (cancelled) return;
        if (resp.status === 204 || !resp.data) {
          setHasProfile(false);
        } else {
          setProfile(resp.data);
        }
      })
      .catch(() => {
        if (!cancelled) setError("Nu am putut încărca profilul. Încearcă din nou.");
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

  if (!hasProfile || !profile) {
    return (
      <ScrollView style={styles.container}>
        <View style={styles.header}>
          <Ionicons name="person-circle-outline" size={40} color={colors.primary} />
          <Text style={styles.title}>Profilul meu AI</Text>
        </View>
        <View style={styles.emptyCard}>
          <Ionicons name="cafe-outline" size={32} color={colors.textMuted} />
          <Text style={styles.emptyTitle}>Profilul tău se construiește</Text>
          <Text style={styles.emptyDesc}>
            Plasează prima comandă și AI-ul va începe să-ți învețe preferințele:
            produse favorite, ore preferate și recomandări personalizate.
          </Text>
        </View>
      </ScrollView>
    );
  }

  const churn = churnTone(profile.churn_risk_score, colors);
  const churnPercent = Math.max(5, Math.round(profile.churn_risk_score * 100));
  const hourRange = formatHourRange(profile.preferred_hour_start, profile.preferred_hour_end);
  const daysLabel = formatDays(profile.preferred_days);

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <Ionicons name="person-circle-outline" size={40} color={colors.primary} />
        <Text style={styles.title}>Profilul meu AI</Text>
      </View>
      <Text style={styles.desc}>
        Profil construit dinamic din istoricul comenzilor tale: produse favorite,
        ore preferate, frecvență, risc de inactivitate.
      </Text>

      {profile.segment_label ? (
        <>
          <Text style={styles.sectionTitle}>Segmentul tău</Text>
          <View style={styles.tag}>
            <Text style={styles.tagText}>{profile.segment_label}</Text>
          </View>
        </>
      ) : null}

      <View style={styles.statsRow}>
        <View style={styles.statBox}>
          <Text style={styles.statValue}>{profile.total_orders}</Text>
          <Text style={styles.statLabel}>Comenzi</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statValue}>
            {profile.avg_order_value ? `${profile.avg_order_value.toFixed(1)} lei` : "—"}
          </Text>
          <Text style={styles.statLabel}>Comandă medie</Text>
        </View>
        <View style={styles.statBox}>
          <Text style={styles.statValue}>
            {profile.visit_frequency_days ? `${profile.visit_frequency_days.toFixed(1)} z` : "—"}
          </Text>
          <Text style={styles.statLabel}>Frecvență</Text>
        </View>
      </View>

      {profile.favorite_products.length > 0 ? (
        <>
          <Text style={styles.sectionTitle}>Produse preferate</Text>
          <View style={styles.mockRow}>
            {profile.favorite_products.slice(0, 3).map((p) => (
              <View key={p.id} style={styles.mockItem}>
                <Text style={styles.mockLabel} numberOfLines={2}>
                  {p.name}
                </Text>
                {p.category ? <Text style={styles.mockSubLabel}>{p.category}</Text> : null}
              </View>
            ))}
          </View>
        </>
      ) : null}

      <Text style={styles.sectionTitle}>Risc de inactivitate</Text>
      <View style={styles.riskBar}>
        <View
          style={[styles.riskFill, { width: `${churnPercent}%`, backgroundColor: churn.color }]}
        />
      </View>
      <Text style={[styles.riskLabel, { color: churn.color }]}>
        {churn.label} ({churnPercent}%)
      </Text>

      {hourRange ? (
        <>
          <Text style={styles.sectionTitle}>Oră preferată</Text>
          <View style={styles.tag}>
            <Text style={styles.tagText}>{hourRange}</Text>
          </View>
        </>
      ) : null}

      {daysLabel ? (
        <>
          <Text style={styles.sectionTitle}>Zile preferate</Text>
          <View style={styles.tag}>
            <Text style={styles.tagText}>{daysLabel}</Text>
          </View>
        </>
      ) : null}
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
    sectionTitle: { fontSize: 16, fontWeight: "600", color: colors.text, marginBottom: 10, marginTop: spacing.md },
    tag: { backgroundColor: colors.surfaceAlt, borderRadius: radii.xl, paddingHorizontal: 16, paddingVertical: 8, alignSelf: "flex-start" },
    tagText: { fontSize: 14, fontWeight: "600", color: colors.primary },
    statsRow: { flexDirection: "row", gap: 10, marginTop: spacing.md },
    statBox: { flex: 1, backgroundColor: colors.surfaceAlt, borderRadius: radii.md, padding: 14, alignItems: "center", ...cardShadow(isDark) },
    statValue: { fontSize: 20, fontWeight: "bold", color: colors.primary, marginBottom: 4 },
    statLabel: { fontSize: 12, color: colors.textSecondary },
    mockRow: { flexDirection: "row", gap: 10 },
    mockItem: { flex: 1, backgroundColor: colors.surfaceAlt, borderRadius: radii.md, padding: 14, alignItems: "center", ...cardShadow(isDark) },
    mockLabel: { fontSize: 13, color: colors.text, marginBottom: 4, textAlign: "center", fontWeight: "600" },
    mockSubLabel: { fontSize: 11, color: colors.textMuted, textTransform: "capitalize" },
    riskBar: { height: 8, backgroundColor: colors.chipBackground, borderRadius: 4 },
    riskFill: { height: 8, borderRadius: 4 },
    riskLabel: { fontSize: 13, marginTop: 6, fontWeight: "600" },
    emptyCard: { backgroundColor: colors.surfaceAlt, borderRadius: radii.lg, padding: spacing.lg, alignItems: "center", gap: spacing.sm, ...cardShadow(isDark) },
    emptyTitle: { fontSize: 17, fontWeight: "600", color: colors.text, marginTop: spacing.sm },
    emptyDesc: { fontSize: 14, color: colors.textSecondary, textAlign: "center", lineHeight: 20 },
  });
}
