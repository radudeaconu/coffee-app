import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Modal,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import api from "../lib/api";
import { useAuth } from "../lib/auth";
import { useCart } from "../lib/cart";
import { useToast } from "../lib/toast";
import { lightTap, mediumTap, successTap } from "../lib/haptics";
import {
  ThemeColors,
  cardShadow,
  radii,
  spacing,
  useTheme,
} from "../lib/theme";

type RewardProduct = {
  id: string;
  name: string;
  image_url: string | null;
  category: string | null;
};

type Reward = {
  id: string;
  name: string;
  description: string | null;
  points_cost: number;
  kind: "single" | "bundle" | string;
  image_url: string | null;
  products: RewardProduct[];
  is_featured: boolean;
  featured_reason: string | null;
};

type RewardsList = {
  points_balance: number;
  singles: Reward[];
  bundles: Reward[];
};

type Featured = {
  points_balance: number;
  featured: Reward[];
};

export default function RewardsScreen() {
  const { colors, isDark } = useTheme();
  const router = useRouter();
  const { user, refreshUser } = useAuth();
  const { applyRedemption } = useCart();
  const { showToast } = useToast();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [data, setData] = useState<RewardsList | null>(null);
  const [featured, setFeatured] = useState<Reward[]>([]);
  const [pending, setPending] = useState<Reward | null>(null);
  const [redeeming, setRedeeming] = useState(false);

  const points = data?.points_balance ?? user?.loyalty_points ?? 0;

  const fetchAll = useCallback(async () => {
    try {
      const [listRes, featRes] = await Promise.all([
        api.get<RewardsList>("/rewards/"),
        api.get<Featured>("/rewards/featured"),
      ]);
      setData(listRes.data);
      setFeatured(featRes.data.featured);
    } catch {
      // ignore — empty state handles it
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      setLoading(true);
      fetchAll();
      refreshUser();
    }, [fetchAll, refreshUser])
  );

  const cheapest = useMemo(() => {
    const all = [...(data?.singles ?? []), ...(data?.bundles ?? [])];
    if (!all.length) return null;
    return all.reduce((a, b) => (a.points_cost < b.points_cost ? a : b));
  }, [data]);

  const progress = useMemo(() => {
    if (!cheapest) return 0;
    return Math.min(1, points / cheapest.points_cost);
  }, [cheapest, points]);

  const handleRedeem = async () => {
    if (!pending) return;
    setRedeeming(true);
    try {
      const res = await api.post(`/rewards/${pending.id}/redeem`);
      successTap();
      const code: string = res.data.code;
      const redemptionId: string = res.data.id;
      // Apply to the cart context directly — the cart screen no longer needs
      // to read route params to discover the redemption.
      applyRedemption({ id: redemptionId, code, rewardName: pending.name });
      setPending(null);
      await Promise.all([refreshUser(), fetchAll()]);
      router.replace("/cart");
      showToast(`Oferta ${pending.name} aplicata la cos.`);
    } catch (e: any) {
      const detail = e?.response?.data?.detail ?? "Nu am putut activa oferta.";
      showToast(detail);
    } finally {
      setRedeeming(false);
    }
  };

  const onTapReward = (reward: Reward) => {
    if (points < reward.points_cost) {
      lightTap();
      showToast(`Mai ai nevoie de ${reward.points_cost - points} puncte.`);
      return;
    }
    mediumTap();
    setPending(reward);
  };

  if (loading) {
    return (
      <View style={[styles.center, { backgroundColor: colors.background }]}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              fetchAll();
              refreshUser();
            }}
            tintColor={colors.primary}
          />
        }
      >
        <PointsHero
          points={points}
          progress={progress}
          target={cheapest}
          colors={colors}
          isDark={isDark}
        />

        {featured.length > 0 && (
          <View style={styles.section}>
            <SectionHeader title="Pentru tine" subtitle="Selectate de AI" colors={colors} />
            {featured.map((r) => (
              <FeaturedRewardCard
                key={r.id}
                reward={r}
                points={points}
                onPress={() => onTapReward(r)}
                colors={colors}
              />
            ))}
          </View>
        )}

        {data?.singles && data.singles.length > 0 && (
          <View style={styles.section}>
            <SectionHeader title="Recompense" subtitle="Single items" colors={colors} />
            <View style={styles.grid}>
              {data.singles.map((r) => (
                <SmallRewardCard
                  key={r.id}
                  reward={r}
                  points={points}
                  onPress={() => onTapReward(r)}
                  colors={colors}
                  isDark={isDark}
                />
              ))}
            </View>
          </View>
        )}

        {data?.bundles && data.bundles.length > 0 && (
          <View style={styles.section}>
            <SectionHeader title="Bundle-uri" subtitle="Mai mult, mai bun" colors={colors} />
            {data.bundles.map((r) => (
              <BundleRewardCard
                key={r.id}
                reward={r}
                points={points}
                onPress={() => onTapReward(r)}
                colors={colors}
                isDark={isDark}
              />
            ))}
          </View>
        )}

        {!loading && (!data?.singles?.length && !data?.bundles?.length) && (
          <View style={[styles.center, { paddingVertical: 60 }]}>
            <Ionicons name="gift-outline" size={48} color={colors.textMuted} />
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              Catalogul de recompense este momentan gol.
            </Text>
          </View>
        )}
        <View style={{ height: spacing.xl }} />
      </ScrollView>

      <ConfirmRedeemSheet
        reward={pending}
        points={points}
        redeeming={redeeming}
        onClose={() => setPending(null)}
        onConfirm={handleRedeem}
        colors={colors}
        isDark={isDark}
      />
    </View>
  );
}

// ─── Components ──────────────────────────────────────────────────────────────

function PointsHero({
  points,
  progress,
  target,
  colors,
  isDark,
}: {
  points: number;
  progress: number;
  target: Reward | null;
  colors: ThemeColors;
  isDark: boolean;
}) {
  return (
    <View style={[heroStyles.card, { borderRadius: radii.xl, overflow: "hidden" }]}>
      <LinearGradient
        colors={isDark ? ["#3A302A", "#1F1814"] : ["#6F4E37", "#8B6B4F"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <View style={heroStyles.row}>
        <View style={heroStyles.iconWrap}>
          <Ionicons name="star" size={22} color="#FBBF24" />
        </View>
        <Text style={heroStyles.label}>Puncte loyalty</Text>
      </View>
      <Text style={heroStyles.points}>{points}</Text>
      {target ? (
        <>
          <View style={heroStyles.progressTrack}>
            <View
              style={[
                heroStyles.progressFill,
                { width: `${Math.max(4, progress * 100)}%`, backgroundColor: "#FBBF24" },
              ]}
            />
          </View>
          {progress >= 1 ? (
            <Text style={heroStyles.hint}>Poti revendica deja {target.name}!</Text>
          ) : (
            <Text style={heroStyles.hint}>
              {target.points_cost - points} pana la {target.name}
            </Text>
          )}
        </>
      ) : (
        <Text style={heroStyles.hint}>Castigi 1 punct pentru fiecare leu cheltuit.</Text>
      )}
    </View>
  );
}

function SectionHeader({
  title,
  subtitle,
  colors,
}: {
  title: string;
  subtitle?: string;
  colors: ThemeColors;
}) {
  return (
    <View style={{ marginBottom: spacing.md }}>
      <Text style={{ fontSize: 20, fontWeight: "700", color: colors.text }}>{title}</Text>
      {subtitle ? (
        <Text style={{ fontSize: 13, color: colors.textMuted, marginTop: 2 }}>{subtitle}</Text>
      ) : null}
    </View>
  );
}

function FeaturedRewardCard({
  reward,
  points,
  onPress,
  colors,
}: {
  reward: Reward;
  points: number;
  onPress: () => void;
  colors: ThemeColors;
}) {
  const affordable = points >= reward.points_cost;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        featuredStyles.card,
        pressed && { transform: [{ scale: 0.985 }] },
      ]}
    >
      {reward.image_url ? (
        <Image source={{ uri: reward.image_url }} style={featuredStyles.image} />
      ) : (
        <View style={[featuredStyles.image, { backgroundColor: "#3A2820" }]} />
      )}
      <LinearGradient
        colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.35)", "rgba(26,15,10,0.88)"]}
        style={StyleSheet.absoluteFill}
        locations={[0, 0.45, 1]}
      />
      <View style={featuredStyles.topRow}>
        <View style={featuredStyles.tag}>
          <Ionicons name="sparkles" size={12} color="#1A0F0A" />
          <Text style={featuredStyles.tagText}>Pentru tine</Text>
        </View>
      </View>
      <View style={featuredStyles.bottom}>
        <View style={{ flex: 1, marginRight: 12 }}>
          {reward.featured_reason ? (
            <Text style={featuredStyles.reason}>{reward.featured_reason}</Text>
          ) : null}
          <Text numberOfLines={2} style={featuredStyles.name}>
            {reward.name}
          </Text>
          {reward.description ? (
            <Text numberOfLines={2} style={featuredStyles.desc}>
              {reward.description}
            </Text>
          ) : null}
        </View>
        <View
          style={[
            featuredStyles.pricePill,
            { backgroundColor: affordable ? "#FBBF24" : "rgba(255,255,255,0.18)" },
          ]}
        >
          <Ionicons
            name="star"
            size={14}
            color={affordable ? "#1A0F0A" : "#FFFFFF"}
          />
          <Text
            style={[
              featuredStyles.priceText,
              { color: affordable ? "#1A0F0A" : "#FFFFFF" },
            ]}
          >
            {reward.points_cost}
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

function SmallRewardCard({
  reward,
  points,
  onPress,
  colors,
  isDark,
}: {
  reward: Reward;
  points: number;
  onPress: () => void;
  colors: ThemeColors;
  isDark: boolean;
}) {
  const affordable = points >= reward.points_cost;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        smallStyles.card,
        {
          backgroundColor: colors.cardBackground,
          opacity: affordable ? 1 : 0.6,
        },
        cardShadow(isDark),
        pressed && { transform: [{ scale: 0.98 }] },
      ]}
    >
      {reward.image_url ? (
        <Image source={{ uri: reward.image_url }} style={smallStyles.image} />
      ) : (
        <View style={[smallStyles.image, { backgroundColor: colors.surfaceAlt }]}>
          <Ionicons name="cafe-outline" size={28} color={colors.textMuted} />
        </View>
      )}
      <View style={{ padding: spacing.md, flex: 1, justifyContent: "space-between" }}>
        <Text numberOfLines={2} style={[smallStyles.name, { color: colors.text }]}>
          {reward.name}
        </Text>
        <View style={smallStyles.pricePill}>
          <Ionicons name="star" size={12} color="#FBBF24" />
          <Text style={[smallStyles.priceText, { color: colors.text }]}>
            {reward.points_cost} pts
          </Text>
        </View>
      </View>
    </Pressable>
  );
}

function BundleRewardCard({
  reward,
  points,
  onPress,
  colors,
  isDark,
}: {
  reward: Reward;
  points: number;
  onPress: () => void;
  colors: ThemeColors;
  isDark: boolean;
}) {
  const affordable = points >= reward.points_cost;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        bundleStyles.card,
        {
          backgroundColor: colors.cardBackground,
          opacity: affordable ? 1 : 0.7,
        },
        cardShadow(isDark),
        pressed && { transform: [{ scale: 0.99 }] },
      ]}
    >
      {reward.image_url ? (
        <Image source={{ uri: reward.image_url }} style={bundleStyles.image} />
      ) : (
        <View style={[bundleStyles.image, { backgroundColor: colors.surfaceAlt }]}>
          <Ionicons name="gift-outline" size={32} color={colors.textMuted} />
        </View>
      )}
      <View style={bundleStyles.body}>
        <View style={[bundleStyles.tag, { backgroundColor: colors.surfaceAlt }]}>
          <Text style={[bundleStyles.tagText, { color: colors.textSecondary }]}>BUNDLE</Text>
        </View>
        <Text numberOfLines={2} style={[bundleStyles.name, { color: colors.text }]}>
          {reward.name}
        </Text>
        {reward.description ? (
          <Text numberOfLines={2} style={[bundleStyles.desc, { color: colors.textMuted }]}>
            {reward.description}
          </Text>
        ) : null}
        <View style={bundleStyles.bottomRow}>
          {reward.products.length > 0 ? (
            <Text style={[bundleStyles.contents, { color: colors.textSecondary }]} numberOfLines={1}>
              {reward.products.map((p) => p.name).join(" + ")}
            </Text>
          ) : (
            <View />
          )}
          <View
            style={[
              bundleStyles.pricePill,
              { backgroundColor: affordable ? colors.primary : colors.surfaceAlt },
            ]}
          >
            <Ionicons
              name="star"
              size={13}
              color={affordable ? colors.buttonText : colors.textMuted}
            />
            <Text
              style={[
                bundleStyles.priceText,
                { color: affordable ? colors.buttonText : colors.textMuted },
              ]}
            >
              {reward.points_cost}
            </Text>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

function ConfirmRedeemSheet({
  reward,
  points,
  redeeming,
  onClose,
  onConfirm,
  colors,
  isDark,
}: {
  reward: Reward | null;
  points: number;
  redeeming: boolean;
  onClose: () => void;
  onConfirm: () => void;
  colors: ThemeColors;
  isDark: boolean;
}) {
  return (
    <Modal
      visible={reward !== null}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <Pressable style={sheetStyles.backdrop} onPress={onClose}>
        <Pressable
          style={[sheetStyles.sheet, { backgroundColor: colors.surface }]}
          onPress={(e) => e.stopPropagation()}
        >
          {reward && (
            <>
              <View style={sheetStyles.handle} />
              <Text style={[sheetStyles.title, { color: colors.text }]}>
                Confirma schimbul
              </Text>
              <Text style={[sheetStyles.body, { color: colors.textSecondary }]}>
                Schimbi {reward.points_cost} puncte pentru {reward.name}?
              </Text>
              <View style={[sheetStyles.summary, { backgroundColor: colors.surfaceAlt }]}>
                <View style={sheetStyles.row}>
                  <Text style={[sheetStyles.label, { color: colors.textMuted }]}>
                    Puncte acum
                  </Text>
                  <Text style={[sheetStyles.value, { color: colors.text }]}>{points}</Text>
                </View>
                <View style={sheetStyles.row}>
                  <Text style={[sheetStyles.label, { color: colors.textMuted }]}>Cost</Text>
                  <Text style={[sheetStyles.value, { color: colors.text }]}>
                    -{reward.points_cost}
                  </Text>
                </View>
                <View
                  style={[
                    sheetStyles.divider,
                    { backgroundColor: colors.border },
                  ]}
                />
                <View style={sheetStyles.row}>
                  <Text style={[sheetStyles.label, { color: colors.text, fontWeight: "600" }]}>
                    Dupa schimb
                  </Text>
                  <Text style={[sheetStyles.value, { color: colors.primary, fontWeight: "700" }]}>
                    {points - reward.points_cost}
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={onConfirm}
                disabled={redeeming}
                style={({ pressed }) => [
                  sheetStyles.cta,
                  { backgroundColor: colors.primary },
                  (pressed || redeeming) && { opacity: 0.85 },
                ]}
              >
                {redeeming ? (
                  <ActivityIndicator color={colors.buttonText} />
                ) : (
                  <Text style={[sheetStyles.ctaText, { color: colors.buttonText }]}>
                    Confirma si aplica
                  </Text>
                )}
              </Pressable>
              <Pressable onPress={onClose} disabled={redeeming} style={sheetStyles.cancel}>
                <Text style={[sheetStyles.cancelText, { color: colors.textMuted }]}>
                  Anuleaza
                </Text>
              </Pressable>
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

function createStyles(colors: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
    scroll: { padding: spacing.lg, paddingTop: spacing.lg },
    section: { marginBottom: spacing.xl },
    grid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: spacing.md,
    },
    center: {
      flex: 1,
      justifyContent: "center",
      alignItems: "center",
      gap: spacing.md,
    },
    emptyText: { fontSize: 15, textAlign: "center", paddingHorizontal: spacing.lg },
  });
}

const heroStyles = StyleSheet.create({
  card: {
    padding: spacing.lg,
    marginBottom: spacing.xl,
    minHeight: 160,
  },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.sm, marginBottom: spacing.sm },
  iconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "rgba(255,255,255,0.15)",
    justifyContent: "center",
    alignItems: "center",
  },
  label: { color: "rgba(255,255,255,0.85)", fontSize: 14, fontWeight: "600", letterSpacing: 0.3 },
  points: { color: "#FFFFFF", fontSize: 56, fontWeight: "800", marginBottom: spacing.md },
  progressTrack: {
    height: 6,
    width: "100%",
    backgroundColor: "rgba(255,255,255,0.2)",
    borderRadius: 3,
    overflow: "hidden",
    marginBottom: spacing.sm,
  },
  progressFill: { height: "100%", borderRadius: 3 },
  hint: { color: "rgba(255,255,255,0.85)", fontSize: 13 },
});

const featuredStyles = StyleSheet.create({
  card: {
    height: 200,
    borderRadius: radii.xl,
    overflow: "hidden",
    marginBottom: spacing.md,
    backgroundColor: "#1A0F0A",
  },
  image: { ...StyleSheet.absoluteFillObject, width: "100%", height: "100%" },
  topRow: { position: "absolute", top: 14, left: 14, right: 14, flexDirection: "row" },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#FBBF24",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  tagText: { color: "#1A0F0A", fontSize: 11, fontWeight: "700", letterSpacing: 0.2 },
  bottom: { position: "absolute", left: 16, right: 16, bottom: 14, flexDirection: "row", alignItems: "flex-end" },
  reason: {
    color: "rgba(255,255,255,0.78)",
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 4,
  },
  name: { color: "#FFFFFF", fontSize: 22, fontWeight: "800", lineHeight: 26, marginBottom: 4 },
  desc: { color: "rgba(255,255,255,0.85)", fontSize: 13, lineHeight: 17 },
  pricePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radii.pill,
  },
  priceText: { fontSize: 14, fontWeight: "800" },
});

const smallStyles = StyleSheet.create({
  card: {
    width: "47%",
    borderRadius: radii.lg,
    overflow: "hidden",
    minHeight: 200,
  },
  image: {
    width: "100%",
    height: 110,
    justifyContent: "center",
    alignItems: "center",
  },
  name: { fontSize: 15, fontWeight: "700", lineHeight: 19 },
  pricePill: { flexDirection: "row", alignItems: "center", gap: 4, marginTop: spacing.sm },
  priceText: { fontSize: 13, fontWeight: "700" },
});

const bundleStyles = StyleSheet.create({
  card: {
    flexDirection: "row",
    borderRadius: radii.lg,
    overflow: "hidden",
    marginBottom: spacing.md,
    minHeight: 130,
  },
  image: { width: 120, height: "100%", justifyContent: "center", alignItems: "center" },
  body: { flex: 1, padding: spacing.md, justifyContent: "space-between" },
  tag: {
    alignSelf: "flex-start",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.sm,
    marginBottom: 6,
  },
  tagText: { fontSize: 10, fontWeight: "800", letterSpacing: 1.1 },
  name: { fontSize: 16, fontWeight: "700", lineHeight: 20 },
  desc: { fontSize: 12, lineHeight: 16, marginTop: 2 },
  bottomRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
  contents: { fontSize: 11, flex: 1 },
  pricePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radii.pill,
  },
  priceText: { fontSize: 13, fontWeight: "800" },
});

const sheetStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.5)",
    justifyContent: "flex-end",
  },
  sheet: {
    padding: spacing.lg,
    paddingBottom: spacing.xl + 8,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    backgroundColor: "rgba(0,0,0,0.18)",
    borderRadius: 2,
    marginBottom: spacing.md,
  },
  title: { fontSize: 22, fontWeight: "700", marginBottom: spacing.xs },
  body: { fontSize: 15, marginBottom: spacing.md },
  summary: {
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.lg,
    gap: 8,
  },
  row: { flexDirection: "row", justifyContent: "space-between" },
  label: { fontSize: 14 },
  value: { fontSize: 15 },
  divider: { height: 1, marginVertical: 4 },
  cta: {
    height: 52,
    borderRadius: radii.md,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaText: { fontSize: 16, fontWeight: "700" },
  cancel: { paddingVertical: spacing.md, alignItems: "center" },
  cancelText: { fontSize: 14, fontWeight: "500" },
});
