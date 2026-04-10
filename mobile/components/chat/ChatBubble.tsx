import React from "react";
import { View, Text, ScrollView, StyleSheet } from "react-native";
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
    <View
      style={[
        styles.row,
        isUser ? styles.rowRight : styles.rowLeft,
      ]}
    >
      <View style={styles.bubbleWrapper}>
        <View
          style={[
            styles.bubble,
            isUser
              ? [styles.userBubble, { backgroundColor: colors.primary }]
              : [styles.assistantBubble, { backgroundColor: colors.surfaceAlt }],
          ]}
        >
          <Text
            style={[
              styles.text,
              isUser
                ? styles.userText
                : [styles.assistantText, { color: colors.text }],
            ]}
          >
            {message.content}
          </Text>
        </View>

        {!isUser && message.products && message.products.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.productsContainer}
            keyboardShouldPersistTaps="handled"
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

        {!isUser && message.orderCreated && (
          <View
            style={[
              styles.orderCreatedCard,
              { backgroundColor: colors.successLight, borderColor: colors.success },
            ]}
          >
            <Text style={[styles.orderCreatedText, { color: colors.success }]}>
              ✓ Comandă plasată!
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    paddingHorizontal: spacing.md,
    paddingVertical: 4,
  },
  rowLeft: {
    alignItems: "flex-start",
  },
  rowRight: {
    alignItems: "flex-end",
  },
  bubbleWrapper: {
    maxWidth: "80%",
  },
  bubble: {
    borderRadius: radii.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  userBubble: {
    borderBottomRightRadius: 4,
  },
  assistantBubble: {
    borderBottomLeftRadius: 4,
  },
  text: {
    fontSize: 15,
    lineHeight: 21,
  },
  userText: {
    color: "#FFFFFF",
  },
  assistantText: {},
  productsContainer: {
    paddingTop: spacing.sm,
    paddingBottom: spacing.xs,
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
