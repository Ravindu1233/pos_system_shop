"use client";

import { useActionState, useState } from "react";
import { changeTemporaryPassword } from "@/app/login/actions";

export function ChangePasswordForm() {
  const [state, action, pending] = useActionState(changeTemporaryPassword, null);
  const [showPassword, setShowPassword] = useState(false);

  return <form className="password-change-form" action={action}>
    <label className="inventory-field" htmlFor="new-password">New password<input className="inventory-control" id="new-password" name="password" type={showPassword ? "text" : "password"} required minLength={8} maxLength={128} autoComplete="new-password" /></label>
    <label className="inventory-field" htmlFor="confirm-password">Confirm new password<input className="inventory-control" id="confirm-password" name="confirmation" type={showPassword ? "text" : "password"} required minLength={8} maxLength={128} autoComplete="new-password" /></label>
    <label className="password-visibility-toggle"><input type="checkbox" checked={showPassword} onChange={(event) => setShowPassword(event.target.checked)} />Show password</label>
    {state?.error && <p className="field-error" role="alert">{state.error}</p>}
    <button className="button-primary" type="submit" disabled={pending}>{pending ? "Saving…" : "Save new password"}</button>
  </form>;
}
