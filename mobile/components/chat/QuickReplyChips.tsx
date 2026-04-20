import React from "react";
import { ScrollView, TouchableOpacity, Text, StyleSheet } from "react-native";
import { ThemeColors, spacing, radii } from "../../lib/theme";

type Props = {
  replies: string[];
  onPress: (reply: string) => void;
  colors: ThemeColors;
};

export default function QuickReplyChips({ replies, onPress, colors }: Props) {
  if (replies.length === 0) return null;

  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.container}
      keyboardShouldPersistTaps="handled"
    >
      {replies.map((reply, index) => (
        <TouchableOpacity
          key={index}
          style={[
            styles.chip,
            {
              backgroundColor: colors.chipBackground,
              borderColor: colors.border,
            },
          ]}
          onPress={() => onPress(reply)}
          activeOpacity={0.7}
        >
          <Text style={[styles.chipText, { color: colors.text }]}>{reply}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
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
    height: 34,
    borderWidth: 1,
    borderRadius: radii.pill,
    paddingHorizontal: 14,
    justifyContent: "center",
    alignItems: "center",
  },
  chipText: {
    fontSize: 14,
    fontWeight: "500",
    lineHeight: 18,
    textAlign: "center",
    textAlignVertical: "center",
    includeFontPadding: false,
  },
});
