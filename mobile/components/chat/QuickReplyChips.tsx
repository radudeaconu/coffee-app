import React, { useEffect, useRef } from "react";
import { Animated, ScrollView, Pressable, StyleSheet, Text, View } from "react-native";
import { ThemeColors, spacing, radii } from "../../lib/theme";
import { lightTap } from "../../lib/haptics";

type Props = {
  replies: string[];
  onPress: (reply: string) => void;
  colors: ThemeColors;
};

export default function QuickReplyChips({ replies, onPress, colors }: Props) {
  const opacity = useRef(new Animated.Value(0)).current;
  const translate = useRef(new Animated.Value(6)).current;
  const signature = replies.join("|");

  useEffect(() => {
    opacity.setValue(0);
    translate.setValue(6);
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.timing(translate, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [signature, opacity, translate]);

  if (replies.length === 0) return null;

  function handlePress(reply: string) {
    lightTap();
    onPress(reply);
  }

  return (
    <Animated.View style={{ opacity, transform: [{ translateY: translate }] }}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        {replies.map((reply, index) => (
          <Pressable
            key={`${signature}-${index}`}
            style={({ pressed }) => [
              styles.chip,
              {
                backgroundColor: colors.surface,
                borderColor: colors.border,
              },
              pressed && { transform: [{ scale: 0.96 }] },
            ]}
            onPress={() => handlePress(reply)}
            accessibilityRole="button"
            accessibilityLabel={reply}
          >
            <View style={[styles.dot, { backgroundColor: colors.primary }]} />
            <Text style={[styles.chipText, { color: colors.text }]} numberOfLines={1}>
              {reply}
            </Text>
          </Pressable>
        ))}
      </ScrollView>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    flexDirection: "row",
    alignItems: "center",
  },
  chip: {
    height: 36,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 4,
    elevation: 1,
  },
  dot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  chipText: {
    fontSize: 13,
    fontWeight: "600",
    lineHeight: 18,
    includeFontPadding: false,
  },
});
