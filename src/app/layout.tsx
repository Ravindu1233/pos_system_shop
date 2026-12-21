import type { Metadata } from "next";
import { ThemeProvider } from "@/components/business/theme-provider";
import "./globals.css";

export const metadata: Metadata = {
  title: "Storefront | Business dashboard",
  description: "A clear view of your store orders, sales and inventory.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=DM+Sans:wght@400;450;500;550;600;650;700;750&display=swap"
          precedence="default"
        />
        <ThemeProvider>{children}</ThemeProvider>
      </body>
    </html>
  );
}
