import { useEffect } from "react";
import { Stack, useRouter, useSegments } from "expo-router";
import { ActivityIndicator, View } from "react-native";
import * as SplashScreen from "expo-splash-screen";
import { AuthProvider, useAuth } from "../lib/auth";
import { CartProvider } from "../lib/cart";
import { ToastProvider } from "../lib/toast";
import { registerForPushNotifications } from "../lib/notifications";
import Toast from "../components/toast";

SplashScreen.preventAutoHideAsync().catch(() => {});

function RootNavigator() {
  const { user, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading) {
      SplashScreen.hideAsync();
    }
  }, [isLoading]);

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
      <View style={{ flex: 1, justifyContent: "center", alignItems: "center", backgroundColor: "#6F4E37" }}>
        <ActivityIndicator size="large" color="#fff" />
      </View>
    );
  }

  return (
    <>
      <Stack>
        <Stack.Screen name="(auth)" options={{ headerShown: false }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen
          name="product/[id]"
          options={{ title: "Produs", headerTintColor: "#6F4E37" }}
        />
        <Stack.Screen
          name="cart"
          options={{ title: "Coș", headerTintColor: "#6F4E37" }}
        />
        <Stack.Screen
          name="checkout"
          options={{ title: "Checkout", headerTintColor: "#6F4E37" }}
        />
        <Stack.Screen
          name="order-confirmation"
          options={{ headerShown: false }}
        />
        <Stack.Screen
          name="agents/profile"
          options={{ title: "Profil Client", headerTintColor: "#6F4E37" }}
        />
        <Stack.Screen
          name="agents/offers"
          options={{ title: "Oferte Dinamice", headerTintColor: "#6F4E37" }}
        />
        <Stack.Screen
          name="agents/reactivation"
          options={{ title: "Anti-Churn", headerTintColor: "#6F4E37" }}
        />
        <Stack.Screen
          name="agents/inventory"
          options={{ title: "Inventar Predictiv", headerTintColor: "#6F4E37" }}
        />
        <Stack.Screen
          name="agents/shifts"
          options={{ title: "Planificare Ture", headerTintColor: "#6F4E37" }}
        />
        <Stack.Screen
          name="agents/pricing"
          options={{ title: "Prețuri Dinamice", headerTintColor: "#6F4E37" }}
        />
      </Stack>
      <Toast />
    </>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <CartProvider>
        <ToastProvider>
          <RootNavigator />
        </ToastProvider>
      </CartProvider>
    </AuthProvider>
  );
}
