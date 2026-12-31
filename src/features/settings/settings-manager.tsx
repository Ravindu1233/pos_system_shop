"use client";

import { useActionState, useEffect, useState } from "react";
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

type Settings = { name: string; address: string | null; phone: string | null; receiptFooterMessage: string | null; currencyCode: string; taxEnabled: boolean; taxRateBps: number; canChangeCurrency: boolean; owner: boolean };

export function SettingsManager({ settings }: { settings: Settings }) {
  const [state, action, pending] = useActionState(updateShopSettings, null);
  const { theme, toggleTheme, isSaving } = useTheme();
  const [name, setName] = useState(settings.name);
  const [address, setAddress] = useState(settings.address ?? "");
  const [phone, setPhone] = useState(settings.phone ?? "");
  const [receiptFooterMessage, setReceiptFooterMessage] = useState(settings.receiptFooterMessage ?? "");
  const [currencyCode, setCurrencyCode] = useState(settings.currencyCode);
  const [taxRate, setTaxRate] = useState((settings.taxRateBps / 100).toFixed(2));
  const [taxEnabled, setTaxEnabled] = useState(settings.taxEnabled);
  const currency = currencies.find((entry) => entry.code === settings.currencyCode);
  const currencyName = currency?.name ?? settings.currencyCode;
  useEffect(() => {
    if (!state?.success) return;
    setName(settings.name);
    setAddress(settings.address ?? "");
    setPhone(settings.phone ?? "");
    setReceiptFooterMessage(settings.receiptFooterMessage ?? "");
    setCurrencyCode(settings.currencyCode);
    setTaxRate((settings.taxRateBps / 100).toFixed(2));
    setTaxEnabled(settings.taxEnabled);
  }, [state?.success, settings.name, settings.address, settings.phone, settings.receiptFooterMessage, settings.currencyCode, settings.taxRateBps, settings.taxEnabled]);
  const taxRateChanged = !Number.isFinite(Number(taxRate)) || Number(taxRate) !== settings.taxRateBps / 100;
  const isDirty = name !== settings.name || address !== (settings.address ?? "") || phone !== (settings.phone ?? "") || receiptFooterMessage !== (settings.receiptFooterMessage ?? "") || currencyCode !== settings.currencyCode || taxRateChanged || taxEnabled !== settings.taxEnabled;

  return <>
    <header className="page-header"><div><h1>Settings</h1><p>Manage your shop workspace.</p></div></header>
    <section className="panel settings-page-card">
      <div className="panel-heading"><div><h2>Shop details</h2><p>Business name, address, and receipt details.</p></div></div>
      <form className="settings-form" action={action}>
        <label className="inventory-field">Shop name<input className="inventory-control" name="name" value={name} onChange={(event) => setName(event.target.value)} minLength={2} maxLength={100} required readOnly={!settings.owner} /></label>
        <label className="inventory-field settings-shop-address">Shop address<textarea className="inventory-control" name="address" value={address} onChange={(event) => setAddress(event.target.value)} maxLength={250} rows={2} readOnly={!settings.owner} /></label>
        <label className="inventory-field">Shop phone<input className="inventory-control" name="phone" type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} maxLength={32} readOnly={!settings.owner} /></label>
        <label className="inventory-field">Shop currency{settings.owner && settings.canChangeCurrency ? <select className="inventory-control" name="currencyCode" value={currencyCode} onChange={(event) => setCurrencyCode(event.target.value)}>{!currency && <option value={settings.currencyCode}>{settings.currencyCode}</option>}{currencies.map((entry) => <option key={entry.code} value={entry.code}>{entry.code} — {entry.name}</option>)}</select> : <><input className="inventory-control" value={`${settings.currencyCode} — ${currencyName}`} readOnly /><input type="hidden" name="currencyCode" value={settings.currencyCode} /></>}</label>
        <label className="inventory-field">Sales tax rate (%)<input className="inventory-control" type="number" name="taxRate" min="0" max="100" step="0.01" value={taxRate} onChange={(event) => setTaxRate(event.target.value)} readOnly={!settings.owner} /></label>
        <label className="settings-tax-toggle"><input type="checkbox" name="taxEnabled" value="true" checked={taxEnabled} onChange={(event) => setTaxEnabled(event.target.checked)} disabled={!settings.owner} /> Apply this tax rate to new sales</label>
        <label className="inventory-field settings-receipt-footer"><span>Receipt footer message <small>(optional)</small></span><textarea className="inventory-control" name="receiptFooterMessage" value={receiptFooterMessage} onChange={(event) => setReceiptFooterMessage(event.target.value)} maxLength={250} rows={2} readOnly={!settings.owner} /></label>
        {settings.owner && !settings.canChangeCurrency && <p className="settings-currency-note">Currency is locked because this shop already has products or sales. Existing prices and records must keep their original currency.</p>}
        {!settings.owner && <p className="settings-currency-note">Only the shop owner can change these settings.</p>}
        {settings.owner && <>{state?.error && <p className="field-error" role="alert">{state.error}</p>}{state?.success && <p className="field-success" role="status">{state.success}</p>}<button className="button-primary settings-save-button" type="submit" disabled={pending || !isDirty}>{pending ? "Saving…" : "Save settings"}</button></>}
      </form>
    </section>
    <section className="settings-section settings-appearance-section"><h2>Appearance</h2><div className="settings-row"><span className="more-icon" aria-hidden="true">{theme === "light" ? "☾" : "☼"}</span><div><strong>Dark mode</strong><p>{theme === "dark" ? "Dark appearance is on" : "Light appearance is on"}</p></div><button className={`theme-switch ${theme === "dark" ? "is-on" : ""}`} type="button" role="switch" aria-checked={theme === "dark"} aria-label="Dark mode" onClick={toggleTheme} disabled={isSaving}><span className="theme-switch-track"><span /></span></button></div></section>
  </>;
}
