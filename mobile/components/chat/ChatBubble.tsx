import React from "react";
import { View, Text, ScrollView, StyleSheet } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { ThemeColors, spacing, radii } from "../../lib/theme";
import { ChatMessage } from "../../lib/chat-types";
import ProductCard from "./ProductCard";

type Props = {
  message: ChatMessage;
  colors: ThemeColors;
  isDark: boolean;
  onProductSelect: (name: string) => void;
};

export default function ChatBubble({ message, colors, isDark, onProductSelect }: Props) {
  const isUser = message.role === "user";

  return (
    <View style={[styles.row, isUser ? styles.rowRight : styles.rowLeft]}>
      <View style={styles.bubbleWrapper}>
        {isUser ? (
          <LinearGradient
            colors={[colors.primary, colors.primaryLight]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            style={[styles.bubble, styles.userBubble]}
          >
            <Text style={[styles.text, styles.userText]}>{message.content}</Text>
          </LinearGradient>
        ) : (
          <View
            style={[
              styles.bubble,
              styles.assistantBubble,
              { backgroundColor: colors.surfaceAlt },
            ]}
          >
            <Text style={[styles.text, { color: colors.text }]}>{message.content}</Text>
          </View>
        )}

        {!isUser && message.products && message.products.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.productsContainer}
            keyboardShouldPersistTaps="handled"
            decelerationRate="fast"
            snapToInterval={196}
            snapToAlignment="start"
          >
            {message.products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                colors={colors}
                isDark={isDark}
                onSelect={onProductSelect}
              />
            ))}
          </ScrollView>
        )}

        {!isUser && message.orderCreated && !message.paymentStatus && (
          <View
            style={[
              styles.orderCreatedCard,
              { backgroundColor: colors.successLight, borderColor: colors.success },
            ]}
          >
            <Text style={[styles.orderCreatedText, { color: colors.success }]}>
              Comanda plasata cu succes
            </Text>
          </View>
        )}

        {!isUser && message.paymentStatus && (
          <View
            style={[
              styles.orderCreatedCard,
              paymentStatusStyle(message.paymentStatus, colors),
            ]}
          >
            <Text
              style={[
                styles.orderCreatedText,
                { color: paymentStatusTextColor(message.paymentStatus, colors) },
              ]}
            >
              {paymentStatusLabel(message.paymentStatus)}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

function paymentStatusLabel(status: NonNullable<ChatMessage["paymentStatus"]>): string {
  switch (status) {
    case "pending":
      return "Astept confirmarea platii…";
    case "success":
      return "Plata confirmata — comanda e in pregatire";
    case "cancelled":
      return "Plata anulata — comanda nu a fost confirmata";
    case "failed":
      return "Plata esuata — reincearca din tab-ul Comenzi";
  }
}

function paymentStatusStyle(
  status: NonNullable<ChatMessage["paymentStatus"]>,
  colors: ThemeColors
) {
  switch (status) {
    case "success":
      return { backgroundColor: colors.successLight, borderColor: colors.success };
    case "pending":
      return { backgroundColor: colors.surface, borderColor: colors.border };
    case "cancelled":
    case "failed":
      return { backgroundColor: colors.surface, borderColor: colors.error };
  }
}

function paymentStatusTextColor(
  status: NonNullable<ChatMessage["paymentStatus"]>,
  colors: ThemeColors
): string {
  switch (status) {
    case "success":
      return colors.success;
    case "pending":
      return colors.textSecondary;
    case "cancelled":
    case "failed":
      return colors.error;
  }
}

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: spacing.md,
    paddingVertical: 3,
  },
  rowLeft: { alignItems: "flex-start" },
  rowRight: { alignItems: "flex-end" },
  bubbleWrapper: { maxWidth: "82%" },
  bubble: {
    borderRadius: radii.xl,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  userBubble: {
    borderBottomRightRadius: 6,
  },
  assistantBubble: {
    borderBottomLeftRadius: 6,
  },
  text: {
    fontSize: 15,
    lineHeight: 21,
  },
  userText: {
    color: "#FFFFFF",
    fontWeight: "500",
  },
  productsContainer: {
    paddingTop: 10,
    paddingRight: 8,
    gap: 10,
  },
  orderCreatedCard: {
    marginTop: spacing.sm,
    borderWidth: 1,
    borderRadius: radii.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  orderCreatedText: {
    fontSize: 14,
    fontWeight: "600",
  },
});
