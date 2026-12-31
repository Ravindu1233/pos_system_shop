"use client";

import { useTheme } from "@/components/business/theme-provider";

export function LoginThemeButton() {
  const { theme, toggleTheme } = useTheme();
  return <button className="theme-button login-theme-fixed" type="button" onClick={toggleTheme} aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"} title={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={theme === "light" ? "M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13z" : "M12 3v2M12 19v2M5.64 5.64l1.42 1.42m9.88 9.88 1.42 1.42M3 12h2m14 0h2M5.64 18.36l1.42-1.42m9.88-9.88 1.42-1.42M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z"} /></svg></button>;
}
