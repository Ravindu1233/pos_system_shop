"use client";

import { useTheme } from "@/components/business/theme-provider";

export function LoginThemeButton() {
  const { theme, toggleTheme } = useTheme();
  return <button className="theme-button" type="button" onClick={toggleTheme} aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}>{theme === "light" ? "☾" : "☼"}</button>;
}
