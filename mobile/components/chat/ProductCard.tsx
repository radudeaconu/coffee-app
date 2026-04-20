import React from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ThemeColors, radii, cardShadow } from "../../lib/theme";
import { ProductInfo } from "../../lib/chat-types";

type Props = {
  product: ProductInfo;
  colors: ThemeColors;
  isDark: boolean;
  onSelect: (productName: string) => void;
};

export default function ProductCard({ product, colors, isDark, onSelect }: Props) {
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: colors.surface, borderColor: colors.border },
        cardShadow(isDark),
      ]}
    >
      <View style={styles.imageWrap}>
        {product.image_url ? (
          <Image source={{ uri: product.image_url }} style={styles.image} resizeMode="cover" />
        ) : (
          <View style={[styles.image, { backgroundColor: colors.surfaceAlt, alignItems: "center", justifyContent: "center" }]}>
            <Ionicons name="cafe-outline" size={32} color={colors.primary} />
          </View>
        )}
        <View style={[styles.categoryBadge, { backgroundColor: "rgba(26,15,10,0.55)" }]}>
          <Text style={styles.categoryText}>{product.category}</Text>
        </View>
      </View>

      <View style={styles.body}>
        <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
          {product.name}
        </Text>
        <Text style={[styles.price, { color: colors.primary }]}>
          {product.price} lei
        </Text>
      </View>

      <Pressable
        onPress={() => onSelect(product.name)}
        style={({ pressed }) => [
          styles.button,
          { backgroundColor: colors.primary },
          pressed && { transform: [{ scale: 0.96 }] },
        ]}
        accessibilityLabel={`Adauga ${product.name} in cos`}
        accessibilityRole="button"
      >
        <Ionicons name="add" size={16} color="#FFFFFF" />
        <Text style={styles.buttonText}>Adauga</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 180,
    borderRadius: radii.lg,
    borderWidth: 1,
    overflow: "hidden",
  },
  imageWrap: {
    width: "100%",
    height: 110,
    position: "relative",
  },
  image: {
    width: "100%",
    height: "100%",
  },
  categoryBadge: {
    position: "absolute",
    top: 8,
    left: 8,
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
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 6,
    minHeight: 62,
  },
  name: {
    fontSize: 13,
    fontWeight: "700",
    lineHeight: 17,
    marginBottom: 4,
  },
  price: {
    fontSize: 14,
    fontWeight: "800",
  },
  button: {
    margin: 8,
    marginTop: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    borderRadius: radii.md,
    paddingVertical: 8,
  },
  buttonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "700",
  },
});
