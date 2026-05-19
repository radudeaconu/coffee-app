import React, { createContext, useContext, useEffect, useState } from "react";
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

  useEffect(() => {
    loadStoredToken();
  }, []);

  async function loadStoredToken() {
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
  }

  async function signIn(email: string, password: string) {
    const { data } = await api.post("/users/login", { email, password });
    await SecureStore.setItemAsync("access_token", data.access_token);
    setToken(data.access_token);
    const me = await api.get("/users/me");
    setUser(me.data);
  }

  async function signUp(email: string, password: string, fullName: string) {
    await api.post("/users/register", {
      email,
      password,
      full_name: fullName,
    });
    await signIn(email, password);
  }

  async function signOut() {
    await SecureStore.deleteItemAsync("access_token");
    setToken(null);
    setUser(null);
  }

  async function refreshUser() {
    try {
      const { data } = await api.get("/users/me");
      setUser(data);
    } catch {
      // ignore — keep last known user
    }
  }

  return React.createElement(
    AuthContext.Provider,
    { value: { user, token, isLoading, signIn, signUp, signOut, refreshUser } },
    children
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
