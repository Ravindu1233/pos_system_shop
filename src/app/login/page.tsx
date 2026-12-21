import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { LoginForm } from "./login-form";
import { LoginThemeButton } from "./login-theme-button";

export const instant = false;

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/");

  return <main className="login-page"><header className="login-top"><div className="mobile-brand"><span className="brand-mark"><span>↗</span></span><strong>Business Manager</strong></div><LoginThemeButton /></header><div className="login-main"><div className="login-heading"><span className="login-emblem"><span>↗</span></span><h1>Welcome back</h1><p>Sign in to your business workspace.</p></div><LoginForm /></div><footer className="login-footer">© Business Manager</footer></main>;
}
