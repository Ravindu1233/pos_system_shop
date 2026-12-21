"use client";

import { useActionState } from "react";
import { logout } from "@/app/login/actions";
import { changePassword, updateProfile } from "./actions";

type Profile = { name: string; email: string; phone: string | null; role: "OWNER" | "EMPLOYEE"; shopName: string };

export function ProfileManager({ profile }: { profile: Profile }) {
  const [profileState, profileAction, profilePending] = useActionState(updateProfile, null);
  const [passwordState, passwordAction, passwordPending] = useActionState(changePassword, null);
  const initials = profile.name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  return <>
    <header className="page-header"><div><h1>My profile</h1><p>Manage your personal account details.</p></div></header>
    <section className="panel profile-page-card">
      <div className="profile-overview"><span className="user-avatar profile-avatar">{initials}</span><div><h2>{profile.name}</h2><span className="profile-role">{profile.role === "OWNER" ? "Shop owner" : "Employee"}</span></div></div>
      <form className="profile-edit-form" action={profileAction}>
        <div className="panel-heading"><div><h2>Personal information</h2><p>These details are used for your account.</p></div></div>
        <div className="profile-form-grid"><label className="inventory-field">Full name<input className="inventory-control" name="name" defaultValue={profile.name} minLength={2} maxLength={100} autoComplete="name" required /></label><label className="inventory-field">Email address<input className="inventory-control" name="email" type="email" defaultValue={profile.email} autoComplete="email" required /></label><label className="inventory-field">Phone number<input className="inventory-control" name="phone" type="tel" defaultValue={profile.phone ?? ""} maxLength={32} autoComplete="tel" /></label><label className="inventory-field">Shop<input className="inventory-control" value={profile.shopName} readOnly /></label></div>
        {profileState?.error && <p className="field-error" role="alert">{profileState.error}</p>}{profileState?.success && <p className="field-success" role="status">{profileState.success}</p>}
        <button className="button-primary" type="submit" disabled={profilePending}>{profilePending ? "Saving…" : "Save profile"}</button>
      </form>
    </section>
    <section className="panel profile-password-card"><div className="panel-heading"><div><h2>Change password</h2><p>Use at least 8 characters for your new password.</p></div></div>
      <form className="profile-form-grid" action={passwordAction}><label className="inventory-field">Current password<input className="inventory-control" name="currentPassword" type="password" autoComplete="current-password" required /></label><label className="inventory-field">New password<input className="inventory-control" name="newPassword" type="password" minLength={8} autoComplete="new-password" required /></label><label className="inventory-field">Confirm new password<input className="inventory-control" name="confirmPassword" type="password" minLength={8} autoComplete="new-password" required /></label><div className="profile-password-submit"><button className="button-outline" type="submit" disabled={passwordPending}>{passwordPending ? "Saving…" : "Change password"}</button></div>{passwordState?.error && <p className="field-error" role="alert">{passwordState.error}</p>}{passwordState?.success && <p className="field-success" role="status">{passwordState.success}</p>}</form>
    </section>
    <section className="settings-section profile-session-section"><h2>Session</h2><p>Sign out of your business account on this device.</p><form action={logout}><button className="button-outline" type="submit">Log out</button></form></section>
  </>;
}
