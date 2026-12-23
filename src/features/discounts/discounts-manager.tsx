"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { createDiscount, deleteDiscount, duplicateDiscount, setDiscountActive } from "./actions";

type Product = { id: string; name: string; sku: string };
type CategoryOption = { id: string; name: string };
type Discount = { id: string; name: string; type: "PERCENT" | "FIXED"; value: number; scope: "ORDER" | "ITEM" | "CATEGORY"; targetIds: string[]; minOrderAmount: number; startsAt: Date; endsAt: Date; isActive: boolean; availability: "active" | "inactive" | "scheduled" | "expired" };
function money(amount: number, currencyCode: string) { const digits = new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).resolvedOptions().maximumFractionDigits ?? 2; return new Intl.NumberFormat("en-LK", { style: "currency", currency: currencyCode }).format(amount / 10 ** digits); }
function dateInput(date: Date) { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(date)); }

function DiscountForm({ currencyCode, products, categories, discount, onCancel }: { currencyCode: string; products: Product[]; categories: CategoryOption[]; discount?: Discount; onCancel: () => void }) {
  const [state, action, pending] = useActionState(createDiscount, null);
  const [type, setType] = useState<"PERCENT" | "FIXED">(discount?.type ?? "PERCENT");
  const [scope, setScope] = useState<"ORDER" | "ITEM" | "CATEGORY">(discount?.scope ?? "ORDER");
  const scale = 10 ** (new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).resolvedOptions().maximumFractionDigits ?? 2);
  return <section className="panel discount-create-panel"><div className="panel-heading"><div><h2>{discount ? "Edit discount" : "Create a discount"}</h2><p>Apply savings to an order, selected products, or a category.</p></div></div>
    <form className="discount-form" action={action}>
      {discount && <input type="hidden" name="discountId" value={discount.id} />}
      <label>Discount name<input name="name" defaultValue={discount?.name} required minLength={2} maxLength={100} placeholder="e.g. Weekend 10% off" /></label>
      <label>Discount type<select name="type" value={type} onChange={(event) => setType(event.target.value as typeof type)}><option value="PERCENT">Percentage</option><option value="FIXED">Fixed amount</option></select></label>
      <label>{type === "PERCENT" ? "Percentage" : `Amount (${currencyCode})`}<input name="value" defaultValue={discount ? type === "PERCENT" ? discount.value : (discount.value / scale).toFixed(2) : undefined} required type="number" min={type === "PERCENT" ? "1" : "0.01"} max={type === "PERCENT" ? "100" : undefined} step={type === "PERCENT" ? "1" : "0.01"} /></label>
      <label>Applies to<select name="scope" value={scope} onChange={(event) => setScope(event.target.value as typeof scope)}><option value="ORDER">Whole order</option><option value="ITEM">Selected products</option><option value="CATEGORY">Category</option></select></label>
      {scope === "CATEGORY" && <label>Category<select name="targetIds" required defaultValue={discount?.targetIds[0] ?? ""}><option value="">Choose category</option>{categories.map((category) => <option value={category.id} key={category.id}>{category.name}</option>)}</select></label>}
      {scope === "ITEM" && <fieldset className="promotion-item-picker"><legend>Products included</legend><div>{products.length ? products.map((product) => <label className="promotion-item-option" key={product.id}><input type="checkbox" name="targetIds" value={product.id} defaultChecked={discount?.targetIds.includes(product.id)} /><span>{product.name}<small>{product.sku}</small></span></label>) : <p className="field-hint">Add active products in Inventory first.</p>}</div></fieldset>}
      <label>Minimum sale ({currencyCode})<input name="minOrderAmount" type="number" min="0" step="0.01" defaultValue={discount ? (discount.minOrderAmount / scale).toFixed(2) : "0"} /></label>
      <label>Starts<input name="startsAt" type="date" defaultValue={discount ? dateInput(discount.startsAt) : undefined} required /></label>
      <label>Ends<input name="endsAt" type="date" defaultValue={discount ? dateInput(discount.endsAt) : undefined} required /></label>
      {state?.error && <p className="field-error" role="alert">{state.error}</p>}{state?.success && <p className="field-success" role="status">{state.success}</p>}
      <button type="submit" className="button-primary" disabled={pending || (scope === "ITEM" && products.length === 0)}>{pending ? "Saving…" : discount ? "Save changes" : "Create discount"}</button>{discount && <button type="button" className="button-outline" onClick={onCancel}>Cancel</button>}
    </form>
  </section>;
}

export function DiscountsManager({ discounts, currencyCode, owner, products, categories, offerCount }: { discounts: Discount[]; currencyCode: string; owner: boolean; products: Product[]; categories: CategoryOption[]; offerCount: number }) {
  const [editing, setEditing] = useState<Discount | undefined>();
  return <><header className="page-header"><div><h1>Discounts</h1><p>Offer order and product savings to your customers.</p></div></header>
    <nav className="promotion-tabs" aria-label="Promotion type"><Link href="/discounts" aria-current="page">Discounts<span>{discounts.length}</span></Link><Link href="/offers">Offers<span>{offerCount}</span></Link></nav>
    {owner && <DiscountForm key={editing?.id ?? "new"} currencyCode={currencyCode} products={products} categories={categories} discount={editing} onCancel={() => setEditing(undefined)} />}
    <section className="panel discounts-list-panel"><div className="panel-heading"><div><h2>Shop discounts <span className="count-badge">{discounts.length}</span></h2><p>Only active discounts within their date range can be used at checkout.</p></div></div>{discounts.length ? <div className="discount-list">{discounts.map((discount) => <DiscountRow key={discount.id} discount={discount} currencyCode={currencyCode} owner={owner} products={products} categories={categories} onEdit={() => setEditing(discount)} />)}</div> : <div className="inventory-empty"><div className="empty-state"><strong>No discounts yet</strong><p>Discounts you create will be listed here.</p></div></div>}</section>
  </>;
}

function DiscountRow({ discount, currencyCode, owner, products, categories, onEdit }: { discount: Discount; currencyCode: string; owner: boolean; products: Product[]; categories: CategoryOption[]; onEdit: () => void }) {
  const [state, action, pending] = useActionState(setDiscountActive, null);
  const [duplicateState, duplicateAction, duplicatePending] = useActionState(duplicateDiscount, null);
  const [deleteState, deleteAction, deletePending] = useActionState(deleteDiscount, null);
  const available = discount.availability === "active";
  const valueLabel = discount.type === "PERCENT" ? `${discount.value}% off` : `${money(discount.value, currencyCode)} off`;
  const target = discount.scope === "ORDER" ? "Whole order" : discount.scope === "CATEGORY" ? categories.find((category) => category.id === discount.targetIds[0])?.name ?? "Selected category" : `${discount.targetIds.map((id) => products.find((product) => product.id === id)?.name ?? "Unavailable product").join(", ")} only`;
  return <article className="discount-row"><span className={`discount-symbol ${discount.type === "PERCENT" ? "percent" : "fixed"}`}>{discount.type === "PERCENT" ? "%" : currencyCode}</span><div className="discount-copy"><strong>{discount.name}</strong><span>{valueLabel} · {target} · Minimum sale {money(discount.minOrderAmount, currencyCode)}</span><small>{discount.startsAt.toLocaleDateString("en-LK", { dateStyle: "medium" })} – {discount.endsAt.toLocaleDateString("en-LK", { dateStyle: "medium" })}</small>{state?.error && <small className="field-error" role="alert">{state.error}</small>}{duplicateState?.error && <small className="field-error" role="alert">{duplicateState.error}</small>}{deleteState?.error && <small className="field-error" role="alert">{deleteState.error}</small>}</div><span className={`discount-state ${available ? "available" : "unavailable"}`}>{discount.availability.charAt(0).toUpperCase() + discount.availability.slice(1)}</span>{owner && <div className="discount-toggle"><button type="button" className="button-outline" onClick={onEdit}>Edit</button><form action={duplicateAction}><input type="hidden" name="discountId" value={discount.id} /><button type="submit" className="button-outline" disabled={duplicatePending}>Duplicate</button></form><form action={deleteAction} onSubmit={(event) => { if (!window.confirm(`Delete ${discount.name}?`)) event.preventDefault(); }}><input type="hidden" name="discountId" value={discount.id} /><button type="submit" className="button-outline" disabled={deletePending}>Delete</button></form><form action={action}><input type="hidden" name="discountId" value={discount.id} /><input type="hidden" name="active" value={String(!discount.isActive)} /><button type="submit" className="button-outline" disabled={pending}>{pending ? "Saving…" : discount.isActive ? "Deactivate" : "Activate"}</button></form></div>}</article>;
}
