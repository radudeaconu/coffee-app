import { useMemo } from "react";
import { TouchableOpacity, View, Text, StyleSheet } from "react-native";
import { Tabs, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useCart } from "../../lib/cart";
import { useTheme, ThemeColors } from "../../lib/theme";

function CartBadge() {
  const router = useRouter();
  const { getItemCount } = useCart();
  const { colors } = useTheme();
  const count = getItemCount();
  const styles = useMemo(() => createStyles(colors), [colors]);

  return (
    <TouchableOpacity onPress={() => router.push("/cart")} style={{ marginRight: 16 }}>
      <Ionicons name="cart-outline" size={24} color={colors.primary} />
      {count > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{count}</Text>
        </View>
      )}
    </TouchableOpacity>
  );
}

export default function TabLayout() {
  const { colors } = useTheme();

  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.tabBarBackground,
          borderTopColor: colors.border,
        },
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.primary,
        headerTitleStyle: { color: colors.text },
        headerRight: () => <CartBadge />,
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: "Acasa",
          tabBarIcon: ({ color, size }) => <Ionicons name="home-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="menu"
        options={{
          title: "Meniu",
          headerShown: false,
          tabBarIcon: ({ color, size }) => <Ionicons name="cafe-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="orders"
        options={{
          title: "Comenzi",
          tabBarIcon: ({ color, size }) => <Ionicons name="receipt-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="ai"
        options={{
          title: "AI",
          headerShown: false,
          tabBarIcon: ({ color, size }) => <Ionicons name="sparkles-outline" size={size} color={color} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: "Profil",
          headerShown: false,
          tabBarIcon: ({ color, size }) => <Ionicons name="person-outline" size={size} color={color} />,
        }}
      />
    </Tabs>
  );
}

function createStyles(colors: ThemeColors) {
  return StyleSheet.create({
    badge: {
      position: "absolute",
      right: -6,
      top: -4,
      backgroundColor: colors.error,
      borderRadius: 9,
      width: 18,
      height: 18,
      justifyContent: "center",
      alignItems: "center",
    },
    badgeText: { color: "#fff", fontSize: 11, fontWeight: "700" },
  });
}
