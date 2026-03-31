import { useEffect, useRef, useMemo } from "react";
import { Animated, Text, StyleSheet } from "react-native";
import { useToast } from "../lib/toast";
import { useTheme, ThemeColors, radii } from "../lib/theme";

export default function Toast() {
  const { toast } = useToast();
  const { colors, isDark } = useTheme();
  const styles = useMemo(() => createStyles(colors, isDark), [colors, isDark]);
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (toast.visible) {
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 200, useNativeDriver: true }),
        Animated.delay(1500),
        Animated.timing(opacity, { toValue: 0, duration: 300, useNativeDriver: true }),
      ]).start();
    }
  }, [toast.visible, toast.message]);

  if (!toast.visible) return null;

  return (
    <Animated.View style={[styles.container, { opacity }]}>
      <Text style={styles.text}>{toast.message}</Text>
    </Animated.View>
  );
}

function createStyles(colors: ThemeColors, isDark: boolean) {
  return StyleSheet.create({
    container: {
      position: "absolute",
      bottom: 100,
      left: 24,
      right: 24,
      backgroundColor: isDark ? colors.surfaceAlt : colors.text,
      borderRadius: radii.md,
      paddingVertical: 14,
      paddingHorizontal: 20,
      alignItems: "center",
      zIndex: 999,
    },
    text: {
      color: isDark ? colors.text : colors.background,
      fontSize: 15,
      fontWeight: "500",
    },
  });
}
