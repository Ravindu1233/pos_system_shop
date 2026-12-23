"use client";

import { useActionState } from "react";
import Link from "next/link";
import { useTheme } from "@/components/business/theme-provider";
import { updateShopSettings } from "./actions";

const currencies = [
  ["LKR", "Sri Lankan Rupee"], ["USD", "US Dollar"], ["EUR", "Euro"], ["GBP", "British Pound"], ["INR", "Indian Rupee"],
  ["AUD", "Australian Dollar"], ["CAD", "Canadian Dollar"], ["NZD", "New Zealand Dollar"], ["JPY", "Japanese Yen"],
  ["CNY", "Chinese Yuan"], ["SGD", "Singapore Dollar"], ["MYR", "Malaysian Ringgit"], ["THB", "Thai Baht"],
  ["AED", "UAE Dirham"], ["SAR", "Saudi Riyal"], ["PKR", "Pakistani Rupee"], ["BDT", "Bangladeshi Taka"],
  ["ZAR", "South African Rand"], ["NGN", "Nigerian Naira"], ["KES", "Kenyan Shilling"], ["BRL", "Brazilian Real"],
  ["MXN", "Mexican Peso"], ["CHF", "Swiss Franc"], ["SEK", "Swedish Krona"], ["NOK", "Norwegian Krone"],
].map(([code, name]) => ({ code, name }));

type Settings = { name: string; currencyCode: string; taxEnabled: boolean; taxRateBps: number; canChangeCurrency: boolean; productCount: number; orderCount: number; owner: boolean; userName: string; email: string; role: "OWNER" | "EMPLOYEE" };

export function SettingsManager({ settings }: { settings: Settings }) {
  const [state, action, pending] = useActionState(updateShopSettings, null);
  const { theme, toggleTheme } = useTheme();
  const currency = currencies.find((entry) => entry.code === settings.currencyCode);
  const currencyName = currency?.name ?? settings.currencyCode;
  return <>
    <header className="page-header"><div><h1>Settings</h1><p>Manage your shop workspace.</p></div></header>
    <section className="settings-section"><h2>Business profile</h2><div className="settings-row"><Link href="/profile" className="user-avatar" aria-label="Open my profile">{settings.userName.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</Link><div><strong>{settings.userName}</strong><p>{settings.email}</p></div><span className="profile-role">{settings.role === "OWNER" ? "Owner" : "Employee"}</span></div></section>
    <section className="panel settings-page-card">
      <div className="panel-heading"><div><h2>Shop details</h2><p>Business name and currency used throughout your workspace.</p></div></div>
      <form className="settings-form" action={action}>
        <label className="inventory-field">Shop name<input className="inventory-control" name="name" defaultValue={settings.name} minLength={2} maxLength={100} required readOnly={!settings.owner} /></label>
        <label className="inventory-field">Shop currency{settings.owner && settings.canChangeCurrency ? <select className="inventory-control" name="currencyCode" defaultValue={settings.currencyCode}>{!currency && <option value={settings.currencyCode}>{settings.currencyCode}</option>}{currencies.map((entry) => <option key={entry.code} value={entry.code}>{entry.code} — {entry.name}</option>)}</select> : <><input className="inventory-control" value={`${settings.currencyCode} — ${currencyName}`} readOnly /><input type="hidden" name="currencyCode" value={settings.currencyCode} /></>}</label>
        <label className="inventory-field">Sales tax rate (%)<input className="inventory-control" type="number" name="taxRate" min="0" max="100" step="0.01" defaultValue={(settings.taxRateBps / 100).toFixed(2)} readOnly={!settings.owner} /></label>
        <label className="settings-tax-toggle"><input type="checkbox" name="taxEnabled" value="true" defaultChecked={settings.taxEnabled} disabled={!settings.owner} /> Apply this tax rate to new sales</label>
        {settings.owner && !settings.canChangeCurrency && <p className="settings-currency-note">Currency is locked because this shop already has products or sales. Existing prices and records must keep their original currency.</p>}
        {!settings.owner && <p className="settings-currency-note">Only the shop owner can change these settings.</p>}
        {settings.owner && <>{state?.error && <p className="field-error" role="alert">{state.error}</p>}{state?.success && <p className="field-success" role="status">{state.success}</p>}<button className="button-primary" type="submit" disabled={pending}>{pending ? "Saving…" : "Save settings"}</button></>}
      </form>
    </section>
    <section className="settings-section settings-appearance-section"><h2>Appearance</h2><div className="settings-row"><span className="more-icon" aria-hidden="true">{theme === "light" ? "☾" : "☼"}</span><div><strong>Dark mode</strong><p>{theme === "dark" ? "Dark appearance is on" : "Light appearance is on"}</p></div><button className="button-outline" type="button" role="switch" aria-checked={theme === "dark"} aria-label="Dark mode" onClick={toggleTheme}>{theme === "light" ? "Enable" : "Disable"}</button></div></section>
    <section className="panel settings-page-card settings-data-card"><div className="panel-heading"><div><h2>Workspace data</h2><p>A quick view of the records in this shop.</p></div></div><div className="settings-data-grid"><div><span>Products</span><strong>{settings.productCount}</strong></div><div><span>Sales</span><strong>{settings.orderCount}</strong></div><div><span>Currency</span><strong>{settings.currencyCode}</strong></div></div></section>
  </>;
}
