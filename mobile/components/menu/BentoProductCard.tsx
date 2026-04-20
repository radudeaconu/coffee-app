import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ThemeColors, radii, cardShadow } from "../../lib/theme";

type Props = {
  name: string;
  price: number;
  category: string;
  imageUrl: string | null;
  wide: boolean;
  onPress: () => void;
  onAdd: () => void;
  colors: ThemeColors;
  isDark: boolean;
};

export default function BentoProductCard({
  name,
  price,
  category,
  imageUrl,
  wide,
  onPress,
  onAdd,
  colors,
  isDark,
}: Props) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.card,
        wide ? styles.wide : styles.standard,
        { backgroundColor: colors.cardBackground },
        cardShadow(isDark),
        pressed && { transform: [{ scale: 0.97 }] },
      ]}
      accessibilityLabel={`Deschide ${name}`}
      accessibilityRole="button"
    >
      <View style={[styles.imageWrap, wide && styles.imageWrapWide]}>
        {imageUrl ? (
          <Image source={{ uri: imageUrl }} style={styles.image} resizeMode="cover" />
        ) : (
          <View style={[styles.image, { backgroundColor: colors.surfaceAlt }]} />
        )}
        <View style={[styles.categoryPill, { backgroundColor: "rgba(26,15,10,0.55)" }]}>
          <Text style={styles.categoryText}>{category}</Text>
        </View>
      </View>

      <View style={[styles.body, wide && styles.bodyWide]}>
        <View style={{ flex: 1 }}>
          <Text numberOfLines={wide ? 1 : 2} style={[styles.name, { color: colors.text }]}>
            {name}
          </Text>
          <Text style={[styles.price, { color: colors.primary }]}>
            {price.toFixed(2)} lei
          </Text>
        </View>
        <Pressable
          onPress={onAdd}
          hitSlop={10}
          style={({ pressed }) => [
            styles.addBtn,
            { backgroundColor: colors.primary },
            pressed && { transform: [{ scale: 0.92 }] },
          ]}
          accessibilityLabel={`Adauga ${name} in cos`}
          accessibilityRole="button"
        >
          <Ionicons name="add" size={20} color="#FFFFFF" />
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: radii.xl,
    overflow: "hidden",
    marginBottom: 12,
  },
  standard: {
    width: "48.5%",
  },
  wide: {
    width: "100%",
    height: 130,
    flexDirection: "row",
  },
  imageWrap: {
    width: "100%",
    height: 130,
    backgroundColor: "#EEE",
    position: "relative",
  },
  imageWrapWide: {
    width: 130,
    height: 130,
  },
  image: {
    width: "100%",
    height: "100%",
  },
  categoryPill: {
    position: "absolute",
    top: 10,
    left: 10,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
  },
  categoryText: {
    color: "#FFFFFF",
    fontSize: 10,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  body: {
    padding: 12,
    gap: 8,
  },
  bodyWide: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
  },
  name: {
    fontSize: 14,
    fontWeight: "700",
    lineHeight: 18,
    marginBottom: 4,
  },
  price: {
    fontSize: 15,
    fontWeight: "800",
  },
  addBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    alignSelf: "flex-end",
  },
});
