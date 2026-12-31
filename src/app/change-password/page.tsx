import { redirect } from "next/navigation";
import { logout } from "@/app/login/actions";
import { ChangePasswordForm } from "@/features/employees/change-password-form";
import { requireUser } from "@/lib/auth/session";

export const instant = false;

export default async function ChangePasswordPage() {
  const user = await requireUser({ allowPasswordChange: true });
  if (!user.mustChangePassword) redirect(user.role === "EMPLOYEE" ? "/orders/new" : "/");

  return <main className="first-login-page"><section className="panel password-change-panel"><div className="panel-heading"><div><h1>Change your password</h1><p>Choose a new password to finish setting up your cashier account.</p></div></div><ChangePasswordForm /><form className="first-login-logout" action={logout}><button className="button-outline" type="submit">Log out</button></form></section></main>;
}
