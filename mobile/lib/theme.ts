import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from "react";
import { useColorScheme, ViewStyle } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";

// ── Types ──────────────────────────────────────────────────────────────────

export type ThemeMode = "light" | "dark" | "system";

export interface ThemeColors {
  primary: string;
  primaryLight: string;
  secondary: string;
  accent: string;
  background: string;
  surface: string;
  surfaceAlt: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  border: string;
  inputBackground: string;
  chipBackground: string;
  chipActiveBackground: string;
  chipActiveText: string;
  error: string;
  errorLight: string;
  success: string;
  successLight: string;
  warning: string;
  warningLight: string;
  info: string;
  infoLight: string;
  overlay: string;
  tabBarBackground: string;
  statusBarStyle: "dark-content" | "light-content";
  cardBackground: string;
  buttonText: string;
}

interface ThemeContextType {
  colors: ThemeColors;
  mode: ThemeMode;
  isDark: boolean;
  setMode: (mode: ThemeMode) => void;
  toggleTheme: () => void;
}

// ── Color Palettes ─────────────────────────────────────────────────────────

const lightColors: ThemeColors = {
  primary: "#6F4E37",
  primaryLight: "#8B6B4F",
  secondary: "#D4A574",
  accent: "#FBBF24",
  background: "#FBF8F4",
  surface: "#FFFFFF",
  surfaceAlt: "#F5F0EB",
  text: "#1A0F0A",
  textSecondary: "#5C4A3A",
  textMuted: "#8B7355",
  border: "#E8DFD5",
  inputBackground: "#F5F0EB",
  chipBackground: "#F0EAE3",
  chipActiveBackground: "#6F4E37",
  chipActiveText: "#FFFFFF",
  error: "#DC3545",
  errorLight: "#FFF3F3",
  success: "#2E7D32",
  successLight: "#E8F5E9",
  warning: "#F0AD4E",
  warningLight: "#FFF8E1",
  info: "#0275D8",
  infoLight: "#E3F2FD",
  overlay: "rgba(0,0,0,0.08)",
  tabBarBackground: "#FFFFFF",
  statusBarStyle: "dark-content",
  cardBackground: "#FFFFFF",
  buttonText: "#FFFFFF",
};

const darkColors: ThemeColors = {
  primary: "#D4A574",
  primaryLight: "#E0BB8D",
  secondary: "#6F4E37",
  accent: "#FBBF24",
  background: "#1A1412",
  surface: "#2D2420",
  surfaceAlt: "#3A302A",
  text: "#F5F0EB",
  textSecondary: "#C9B99A",
  textMuted: "#A89279",
  border: "#3A302A",
  inputBackground: "#2D2420",
  chipBackground: "#3A302A",
  chipActiveBackground: "#D4A574",
  chipActiveText: "#1A0F0A",
  error: "#FF6B6B",
  errorLight: "#3A2020",
  success: "#66BB6A",
  successLight: "#1A3A1A",
  warning: "#FFB74D",
  warningLight: "#3A3020",
  info: "#64B5F6",
  infoLight: "#1A2A3A",
  overlay: "rgba(0,0,0,0.3)",
  tabBarBackground: "#1A1412",
  statusBarStyle: "light-content",
  cardBackground: "#2D2420",
  buttonText: "#1A0F0A",
};

// ── Design Tokens ──────────────────────────────────────────────────────────

export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
} as const;

export const radii = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  pill: 999,
} as const;

export const typography = {
  h1: { fontSize: 28, fontWeight: "bold" as const },
  h2: { fontSize: 24, fontWeight: "bold" as const },
  h3: { fontSize: 20, fontWeight: "600" as const },
  body: { fontSize: 16 },
  bodySmall: { fontSize: 14 },
  caption: { fontSize: 13 },
  tiny: { fontSize: 12 },
} as const;

export function cardShadow(isDark: boolean): ViewStyle {
  if (isDark) {
    return { borderWidth: 1, borderColor: "#3A302A" };
  }
  return {
    elevation: 2,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
  };
}

// ── Context ────────────────────────────────────────────────────────────────

const STORAGE_KEY = "@coffee_theme_mode";

const ThemeContext = createContext<ThemeContextType>({
  colors: lightColors,
  mode: "system",
  isDark: false,
  setMode: () => {},
  toggleTheme: () => {},
});

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>("system");
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY).then((stored) => {
      if (stored === "light" || stored === "dark" || stored === "system") {
        setModeState(stored);
      }
      setLoaded(true);
    });
  }, []);

  const setMode = useCallback((newMode: ThemeMode) => {
    setModeState(newMode);
    AsyncStorage.setItem(STORAGE_KEY, newMode);
  }, []);

  const isDark = mode === "system" ? systemScheme === "dark" : mode === "dark";

  const toggleTheme = useCallback(() => {
    setMode(isDark ? "light" : "dark");
  }, [isDark, setMode]);

  const colors = useMemo(() => (isDark ? darkColors : lightColors), [isDark]);

  const value = useMemo(
    () => ({ colors, mode, isDark, setMode, toggleTheme }),
    [colors, mode, isDark, setMode, toggleTheme]
  );

  if (!loaded) return null;

  return React.createElement(ThemeContext.Provider, { value }, children);
}

export function useTheme() {
  return useContext(ThemeContext);
}
