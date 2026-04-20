import { useEffect, useRef } from "react";
import { Animated, StyleSheet, View } from "react-native";
import { ThemeColors, radii, cardShadow } from "../../lib/theme";

type Props = {
  colors: ThemeColors;
  isDark: boolean;
};

export default function ProductSkeleton({ colors, isDark }: Props) {
  const pulse = useRef(new Animated.Value(0.6)).current;

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.6, duration: 700, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  return (
    <View style={styles.row}>
      {[0, 1, 2, 3].map((i) => (
        <Animated.View
          key={i}
          style={[
            styles.card,
            cardShadow(isDark),
            { backgroundColor: colors.surface, opacity: pulse },
          ]}
        >
          <View style={[styles.image, { backgroundColor: colors.surfaceAlt }]} />
          <View style={styles.body}>
            <View style={[styles.barLg, { backgroundColor: colors.surfaceAlt }]} />
            <View style={[styles.barSm, { backgroundColor: colors.surfaceAlt }]} />
          </View>
        </Animated.View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
  },
  card: {
    width: "48.5%",
    borderRadius: radii.xl,
    overflow: "hidden",
    marginBottom: 12,
  },
  image: {
    width: "100%",
    height: 130,
  },
  body: {
    padding: 12,
    gap: 8,
  },
  barLg: {
    height: 12,
    width: "80%",
    borderRadius: 6,
  },
  barSm: {
    height: 10,
    width: "40%",
    borderRadius: 5,
  },
});
