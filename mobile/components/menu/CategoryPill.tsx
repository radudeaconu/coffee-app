import { useEffect, useRef } from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ThemeColors } from "../../lib/theme";
import { selectionTap } from "../../lib/haptics";

type IoniconName = React.ComponentProps<typeof Ionicons>["name"];

type Props = {
  icon: IoniconName;
  label: string;
  active: boolean;
  onPress: () => void;
  colors: ThemeColors;
};

export default function CategoryPill({ icon, label, active, onPress, colors }: Props) {
  const scale = useRef(new Animated.Value(active ? 1.06 : 1)).current;

  useEffect(() => {
    Animated.spring(scale, {
      toValue: active ? 1.06 : 1,
      useNativeDriver: true,
      friction: 6,
      tension: 160,
    }).start();
  }, [active, scale]);

  function handlePress() {
    selectionTap();
    onPress();
  }

  return (
    <Pressable onPress={handlePress} accessibilityLabel={`Filtreaza dupa ${label}`} accessibilityRole="button">
      <Animated.View style={{ transform: [{ scale }], alignItems: "center", width: 72 }}>
        <View
          style={[
            styles.disc,
            {
              backgroundColor: active ? colors.primary : colors.surface,
              borderColor: active ? colors.primary : colors.border,
              shadowOpacity: active ? 0.22 : 0.08,
            },
          ]}
        >
          {active && (
            <View
              style={[
                styles.ring,
                { borderColor: colors.primary, opacity: 0.18 },
              ]}
            />
          )}
          <Ionicons
            name={icon}
            size={26}
            color={active ? "#FFFFFF" : colors.primary}
          />
        </View>
        <Text
          numberOfLines={1}
          style={[
            styles.label,
            { color: active ? colors.primary : colors.textSecondary, fontWeight: active ? "700" : "500" },
          ]}
        >
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  disc: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 1,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 3,
  },
  ring: {
    position: "absolute",
    width: 74,
    height: 74,
    borderRadius: 37,
    borderWidth: 2,
  },
  label: {
    marginTop: 8,
    fontSize: 12,
    textAlign: "center",
  },
});
