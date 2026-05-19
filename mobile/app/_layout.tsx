import { useEffect } from "react";
import { Stack, useRouter, useSegments } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { StripeProvider } from "@stripe/stripe-react-native";
import { AuthProvider, useAuth } from "../lib/auth";
import { CartProvider } from "../lib/cart";
import { ToastProvider } from "../lib/toast";
import { ThemeProvider, useTheme } from "../lib/theme";
import { LocationProvider } from "../lib/location";
import { registerForPushNotifications } from "../lib/notifications";
import Toast from "../components/toast";

const STRIPE_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? "";

function RootNavigator() {
  const { user, isLoading } = useAuth();
  const { colors, isDark } = useTheme();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (isLoading) return;

    const inAuth = segments[0] === "(auth)";

    if (!user && !inAuth) {
      router.replace("/(auth)/login");
    } else if (user && inAuth) {
      router.replace("/(tabs)/home");
    }

    if (user) {
      registerForPushNotifications().catch(() => {});
    }
  }, [user, isLoading, segments]);

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: colors.primary }}>
        <ActivityIndicator size="large" color="#fff" />
      </View>
    );
  }

  return (
    <>
      <StatusBar style={isDark ? "light" : "dark"} />
      <Stack
        screenOptions={{
          headerTintColor: colors.primary,
          headerStyle: { backgroundColor: colors.surface },
          headerTitleStyle: { color: colors.text },
          contentStyle: { backgroundColor: colors.background },
          headerBackTitle: "Inapoi",
        }}
      >
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="product/[id]" options={{ title: "Produs" }} />
        <Stack.Screen name="cart" options={{ title: "Cos" }} />
        <Stack.Screen name="rewards" options={{ title: "Magazin puncte" }} />
        <Stack.Screen name="checkout" options={{ title: "Checkout" }} />
        <Stack.Screen name="order-confirmation" options={{ headerShown: false }} />
        <Stack.Screen name="order/[id]" options={{ title: "Detalii comanda" }} />
        <Stack.Screen name="edit-order/[id]" options={{ title: "Modifica comanda" }} />
        <Stack.Screen name="agents/profile" options={{ title: "Profil Client" }} />
        <Stack.Screen name="agents/offers" options={{ title: "Oferte Dinamice" }} />
        <Stack.Screen name="agents/reactivation" options={{ title: "Anti-Churn" }} />
        <Stack.Screen name="agents/inventory" options={{ title: "Inventar Predictiv" }} />
        <Stack.Screen name="agents/shifts" options={{ title: "Planificare Ture" }} />
        <Stack.Screen name="agents/pricing" options={{ title: "Preturi Dinamice" }} />
        <Stack.Screen name="map" options={{ title: "Harta Locatii", presentation: "modal" }} />
      </Stack>
      <Toast />
    </>
  );
}

export default function RootLayout() {
  return (
    <StripeProvider
      publishableKey={STRIPE_PUBLISHABLE_KEY}
      merchantIdentifier="merchant.ro.coffeechain"
    >
      <AuthProvider>
        <LocationProvider>
          <CartProvider>
            <ToastProvider>
              <ThemeProvider>
                <RootNavigator />
              </ThemeProvider>
            </ToastProvider>
          </CartProvider>
        </LocationProvider>
      </AuthProvider>
    </StripeProvider>
  );
}
