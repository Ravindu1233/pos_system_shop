import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth/session";
import { LoginForm } from "./login-form";

export const instant = false;

export default async function LoginPage() {
  if (await getCurrentUser()) redirect("/");

  return <main className="login-page login-split-page">
    <section className="login-welcome-panel" aria-label="Business Manager">
      <div className="login-brand"><span className="login-brand-mark" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M3 3v18h18M7 14l4-4 4 3 6-7" /></svg></span><span>Business Manager</span></div>
      <div className="login-welcome-copy"><h1>Run your shop from one place.</h1><p>Sales, inventory, discounts and reports for your team.</p></div>
      <div className="login-feature-list" aria-label="Workspace features">
        <div className="login-feature-card"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 5h16v14H4zM8 9h8M8 13h5M7 19v2m10-2v2" /></svg><span>Fast billing</span></div>
        <div className="login-feature-card"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m12 3 9 5-9 5-9-5 9-5zM3 8v9l9 5 9-5V8M12 13v9" /></svg><span>Stock control</span></div>
        <div className="login-feature-card"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM17 11l2 2 4-4" /></svg><span>Role access</span></div>
      </div>
      <footer className="login-panel-footer">© 2026 Business Manager</footer>
    </section>
    <section className="login-form-panel" aria-label="Sign in">
      <div className="login-main">
        <div className="login-heading"><h2>Welcome back</h2><p>Sign in to your business workspace.</p></div>
        <LoginForm />
      </div>
    </section>
  </main>;
}
