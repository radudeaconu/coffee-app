import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { ThemeColors, spacing, radii, cardShadow } from "../../lib/theme";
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
      <View style={[styles.categoryBadge, { backgroundColor: colors.chipBackground }]}>
        <Text style={[styles.categoryText, { color: colors.textMuted }]}>
          {product.category}
        </Text>
      </View>
      <Text style={[styles.name, { color: colors.text }]} numberOfLines={2}>
        {product.name}
      </Text>
      <Text style={[styles.price, { color: colors.primary }]}>
        {product.price} lei
      </Text>
      <TouchableOpacity
        style={[styles.button, { backgroundColor: colors.primary }]}
        onPress={() => onSelect(product.name)}
        activeOpacity={0.8}
      >
        <Text style={[styles.buttonText, { color: colors.buttonText }]}>Adaugă</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 140,
    borderRadius: radii.lg,
    borderWidth: 1,
    padding: spacing.sm,
    marginRight: spacing.sm,
  },
  categoryBadge: {
    alignSelf: "flex-start",
    borderRadius: radii.pill,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: spacing.xs,
  },
  categoryText: {
    fontSize: 11,
    fontWeight: "500",
  },
  name: {
    fontSize: 14,
    fontWeight: "600",
    marginBottom: spacing.xs,
    lineHeight: 18,
  },
  price: {
    fontSize: 15,
    fontWeight: "700",
    marginBottom: spacing.sm,
  },
  button: {
    borderRadius: radii.sm,
    paddingVertical: 7,
    alignItems: "center",
  },
  buttonText: {
    fontSize: 13,
    fontWeight: "600",
  },
});
