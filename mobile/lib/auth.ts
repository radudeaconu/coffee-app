import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import * as SecureStore from "expo-secure-store";
import api from "./api";

type User = {
  id: string;
  email: string;
  full_name: string;
  role: string;
  is_active: boolean;
  loyalty_points: number;
  credit_balance: number;
  created_at: string;
};

type AuthState = {
  user: User | null;
  token: string | null;
  isLoading: boolean;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, fullName: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshUser: () => Promise<void>;
};

const AuthContext = createContext<AuthState>({} as AuthState);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const loadStoredToken = useCallback(async () => {
    try {
      const storedToken = await SecureStore.getItemAsync("access_token");
      if (storedToken) {
        setToken(storedToken);
        const { data } = await api.get("/users/me");
        setUser(data);
      }
    } catch {
      await SecureStore.deleteItemAsync("access_token");
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadStoredToken();
  }, [loadStoredToken]);

  const signIn = useCallback(async (email: string, password: string) => {
    const { data } = await api.post("/users/login", { email, password });
    await SecureStore.setItemAsync("access_token", data.access_token);
    setToken(data.access_token);
    const me = await api.get("/users/me");
    setUser(me.data);
  }, []);

  const signUp = useCallback(
    async (email: string, password: string, fullName: string) => {
      await api.post("/users/register", {
        email,
        password,
        full_name: fullName,
      });
      await signIn(email, password);
    },
    [signIn]
  );

  const signOut = useCallback(async () => {
    await SecureStore.deleteItemAsync("access_token");
    setToken(null);
    setUser(null);
  }, []);

  const refreshUser = useCallback(async () => {
    try {
      const { data } = await api.get("/users/me");
      setUser(data);
    } catch {
      // ignore — keep last known user
    }
  }, []);

  // Stable value object so consumers don't re-trigger their useEffect/
  // useFocusEffect every time the provider re-renders. Without this,
  // any screen that depends on refreshUser (orders, rewards, profile,
  // cart, order-confirmation) flickers between loading and content
  // because refreshUser was a new function on every render.
  const value = useMemo<AuthState>(
    () => ({ user, token, isLoading, signIn, signUp, signOut, refreshUser }),
    [user, token, isLoading, signIn, signUp, signOut, refreshUser]
  );

  return React.createElement(AuthContext.Provider, { value }, children);
}

export function useAuth() {
  return useContext(AuthContext);
}
