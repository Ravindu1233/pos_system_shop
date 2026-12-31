"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { saveThemePreference } from "@/features/theme/actions";

export type Theme = "light" | "dark";
type ThemeContextValue = {
  theme: Theme;
  isSaving: boolean;
  saveError: string | null;
  toggleTheme: () => void;
};
const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children, userId, initialTheme }: { children: ReactNode; userId: string | null; initialTheme: Theme }) {
  const [theme, setTheme] = useState(initialTheme);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const toggleTheme = useCallback(() => {
    if (isSaving) return;
    const previous = theme;
    const next: Theme = previous === "dark" ? "light" : "dark";
    setTheme(next);
    document.documentElement.classList.toggle("dark", next === "dark");
    setSaveError(null);

    if (!userId) return;

    setIsSaving(true);
    void saveThemePreference(next).then((result) => {
      if (!result.success) {
        setTheme(previous);
        document.documentElement.classList.toggle("dark", previous === "dark");
        setSaveError("Couldn't save theme. Try again.");
      }
    }).catch(() => {
      setTheme(previous);
      document.documentElement.classList.toggle("dark", previous === "dark");
      setSaveError("Couldn't save theme. Try again.");
    }).finally(() => setIsSaving(false));
  }, [isSaving, theme, userId]);

  const value = useMemo<ThemeContextValue>(() => ({ theme, isSaving, saveError, toggleTheme }), [theme, isSaving, saveError, toggleTheme]);
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("ThemeProvider is required.");
  return value;
}
