import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { Ionicons } from "@expo/vector-icons";
import { ThemeColors, radii } from "../../lib/theme";

type Props = {
  name: string;
  price: number;
  imageUrl: string | null;
  category: string;
  onPress: () => void;
  onAdd: () => void;
  colors: ThemeColors;
};

export default function FeaturedProductCard({
  name,
  price,
  imageUrl,
  category,
  onPress,
  onAdd,
  colors,
}: Props) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.card, pressed && { transform: [{ scale: 0.985 }] }]}
      accessibilityLabel={`Deschide ${name}`}
      accessibilityRole="button"
    >
      {imageUrl ? (
        <Image source={{ uri: imageUrl }} style={styles.image} />
      ) : (
        <View style={[styles.image, { backgroundColor: colors.surfaceAlt }]} />
      )}
      <LinearGradient
        colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.25)", "rgba(26,15,10,0.85)"]}
        style={StyleSheet.absoluteFill}
        locations={[0, 0.45, 1]}
      />
      <View style={styles.topRow}>
        <View style={styles.tag}>
          <Ionicons name="flame" size={12} color="#FFFFFF" />
          <Text style={styles.tagText}>Popular acum</Text>
        </View>
      </View>
      <View style={styles.bottom}>
        <View style={{ flex: 1, marginRight: 12 }}>
          <Text style={styles.category}>{category}</Text>
          <Text numberOfLines={2} style={styles.name}>
            {name}
          </Text>
          <Text style={styles.price}>{price.toFixed(2)} lei</Text>
        </View>
        <Pressable
          onPress={onAdd}
          hitSlop={8}
          style={({ pressed }) => [
            styles.addPill,
            { backgroundColor: colors.accent },
            pressed && { transform: [{ scale: 0.96 }] },
          ]}
          accessibilityLabel={`Adauga ${name} in cos`}
          accessibilityRole="button"
        >
          <Ionicons name="add" size={18} color="#1A0F0A" />
          <Text style={styles.addText}>Adauga</Text>
        </Pressable>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    height: 180,
    borderRadius: radii.xl,
    overflow: "hidden",
    marginBottom: 16,
    backgroundColor: "#1A0F0A",
  },
  image: {
    ...StyleSheet.absoluteFillObject,
    width: "100%",
    height: "100%",
  },
  topRow: {
    position: "absolute",
    top: 14,
    left: 14,
    right: 14,
    flexDirection: "row",
    justifyContent: "flex-start",
  },
  tag: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "rgba(0,0,0,0.45)",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.pill,
  },
  tagText: {
    color: "#FFFFFF",
    fontSize: 11,
    fontWeight: "700",
    letterSpacing: 0.2,
  },
  bottom: {
    position: "absolute",
    left: 16,
    right: 16,
    bottom: 14,
    flexDirection: "row",
    alignItems: "flex-end",
  },
  category: {
    color: "rgba(255,255,255,0.75)",
    fontSize: 11,
    fontWeight: "600",
    textTransform: "uppercase",
    letterSpacing: 1,
    marginBottom: 4,
  },
  name: {
    color: "#FFFFFF",
    fontSize: 22,
    fontWeight: "800",
    lineHeight: 26,
    marginBottom: 6,
  },
  price: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "700",
  },
  addPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: radii.pill,
  },
  addText: {
    color: "#1A0F0A",
    fontSize: 14,
    fontWeight: "700",
  },
});
