import type { Metadata } from "next";
import { ThemeProvider } from "@/components/business/theme-provider";
import { getCurrentUser } from "@/lib/auth/session";
import "./globals.css";

export const metadata: Metadata = {
  title: "Storefront | Business dashboard",
  description: "A clear view of your store orders, sales and inventory.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  const user = await getCurrentUser();
  const initialTheme = user?.theme === "DARK" ? "dark" : "light";
  return (
    <html lang="en" className={`h-full antialiased${initialTheme === "dark" ? " dark" : ""}`}>
      <body className="min-h-full flex flex-col">
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;450;500;550;600;650;700;750&display=swap"
          precedence="default"
        />
        <ThemeProvider key={user?.id ?? "anonymous"} userId={user?.id ?? null} initialTheme={initialTheme}>{children}</ThemeProvider>
      </body>
    </html>
  );
}
