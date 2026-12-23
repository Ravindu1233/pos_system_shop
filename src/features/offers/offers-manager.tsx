"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { createOffer, deleteOffer, duplicateOffer, setOfferActive } from "./actions";

type Product = { id: string; name: string; sku: string; price: number };
type Offer = { id: string; name: string; type: "BUY_X_GET_Y" | "BUNDLE_PRICE"; buyQty: number | null; freeQty: number | null; bundlePrice: number | null; itemIds: string[]; startsAt: Date; endsAt: Date; isActive: boolean; availability: "active" | "inactive" | "scheduled" | "expired" };
function money(amount: number, currency: string) { const digits = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2; return new Intl.NumberFormat("en-LK", { style: "currency", currency }).format(amount / 10 ** digits); }
function dateInput(date: Date) { return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(date)); }

function OfferForm({ products, currencyCode, offer, onCancel }: { products: Product[]; currencyCode: string; offer?: Offer; onCancel: () => void }) {
  const [state, action, pending] = useActionState(createOffer, null);
  const [type, setType] = useState<"BUY_X_GET_Y" | "BUNDLE_PRICE">(offer?.type ?? "BUY_X_GET_Y");
  const scale = 10 ** (new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).resolvedOptions().maximumFractionDigits ?? 2);
  return <section className="panel"><div className="panel-heading"><div><h2>{offer ? "Edit offer" : "Create an offer"}</h2><p>Offers apply to selected products in an immediate sale.</p></div></div>
    <form className="promotion-form" action={action}>
      {offer && <input type="hidden" name="offerId" value={offer.id} />}
      <label className="inventory-field">Offer name<input className="inventory-control" name="name" defaultValue={offer?.name} minLength={2} maxLength={100} placeholder="e.g. Buy 2 get 1 free" required /></label>
      <label className="inventory-field">Offer type<select className="inventory-control" name="type" value={type} onChange={(event) => setType(event.target.value as typeof type)}><option value="BUY_X_GET_Y">Buy X, get Y free</option><option value="BUNDLE_PRICE">Bundle price</option></select></label>
      {type === "BUY_X_GET_Y" ? <div className="promotion-grid"><label className="inventory-field">Buy quantity<input className="inventory-control" name="buyQty" type="number" min="1" max="1000" defaultValue={offer?.buyQty ?? 2} required /></label><label className="inventory-field">Free quantity<input className="inventory-control" name="freeQty" type="number" min="1" max="1000" defaultValue={offer?.freeQty ?? 1} required /></label></div> : <label className="inventory-field">Bundle price ({currencyCode})<input className="inventory-control" name="bundlePrice" type="number" min="0" step="0.01" defaultValue={offer?.bundlePrice != null ? (offer.bundlePrice / scale).toFixed(2) : undefined} required /></label>}
      <fieldset className="promotion-item-picker"><legend>Products included</legend><div>{products.length ? products.map((product) => <label className="promotion-item-option" key={product.id}><input type="checkbox" name="itemIds" value={product.id} defaultChecked={offer?.itemIds.includes(product.id)} /><span>{product.name}<small>{product.sku} · {money(product.price, currencyCode)}</small></span></label>) : <p className="field-hint">Add active products in Inventory first.</p>}</div></fieldset>
      <div className="promotion-grid"><label className="inventory-field">Starts<input className="inventory-control" name="startsAt" type="date" defaultValue={offer ? dateInput(offer.startsAt) : undefined} required /></label><label className="inventory-field">Ends<input className="inventory-control" name="endsAt" type="date" defaultValue={offer ? dateInput(offer.endsAt) : undefined} required /></label></div>
      {state?.error && <p className="field-error" role="alert">{state.error}</p>}{state?.success && <p className="field-success" role="status">{state.success}</p>}
      <button className="button-primary" type="submit" disabled={pending || products.length === 0}>{pending ? "Saving…" : offer ? "Save changes" : "Create offer"}</button>{offer && <button className="button-outline" type="button" onClick={onCancel}>Cancel</button>}
    </form>
  </section>;
}

export function OffersManager({ offers, products, currencyCode, owner, discountCount }: { offers: Offer[]; products: Product[]; currencyCode: string; owner: boolean; discountCount: number }) {
  const [editing, setEditing] = useState<Offer | undefined>();
  return <><header className="page-header"><div><h1>Offers</h1><p>Set product offers for your customers.</p></div></header>
    <nav className="promotion-tabs" aria-label="Promotion type"><Link href="/discounts">Discounts<span>{discountCount}</span></Link><Link href="/offers" aria-current="page">Offers<span>{offers.length}</span></Link></nav>
    {owner && <OfferForm key={editing?.id ?? "new"} products={products} currencyCode={currencyCode} offer={editing} onCancel={() => setEditing(undefined)} />}
    <section className="panel" style={{ marginTop: 18 }}><div className="panel-heading"><div><h2>Shop offers <span className="count-badge">{offers.length}</span></h2><p>Offers are checked against the products and quantities in each sale.</p></div></div>
      {offers.length ? <div className="promotion-grid">{offers.map((offer) => <OfferCard key={offer.id} offer={offer} products={products} currencyCode={currencyCode} owner={owner} onEdit={() => setEditing(offer)} />)}</div> : <div className="inventory-empty"><div className="empty-state"><strong>No offers yet</strong><p>Offers you create will appear here.</p></div></div>}
    </section></>;
}

function OfferCard({ offer, products, currencyCode, owner, onEdit }: { offer: Offer; products: Product[]; currencyCode: string; owner: boolean; onEdit: () => void }) {
  const [state, action, pending] = useActionState(setOfferActive, null);
  const [duplicateState, duplicateAction, duplicatePending] = useActionState(duplicateOffer, null);
  const [deleteState, deleteAction, deletePending] = useActionState(deleteOffer, null);
  const title = offer.type === "BUY_X_GET_Y" ? `Buy ${offer.buyQty}, get ${offer.freeQty} free` : `${money(offer.bundlePrice ?? 0, currencyCode)} bundle`;
  const names = offer.itemIds.map((id) => products.find((product) => product.id === id)?.name ?? "Unavailable product").join(", ");
  return <article className="promotion-card"><div className="promotion-card-top"><span className="promotion-card-icon offer-icon">%</span><span className={`promotion-status promotion-${offer.availability}`}><span />{offer.availability}</span></div><h2>{offer.name}</h2><strong className="promotion-value">{title}</strong><p className="promotion-description">{names}</p><p className="promotion-dates">{offer.startsAt.toLocaleDateString("en-LK", { dateStyle: "medium" })} – {offer.endsAt.toLocaleDateString("en-LK", { dateStyle: "medium" })}</p>{state?.error && <p className="field-error" role="alert">{state.error}</p>}{duplicateState?.error && <p className="field-error" role="alert">{duplicateState.error}</p>}{deleteState?.error && <p className="field-error" role="alert">{deleteState.error}</p>}{owner && <div className="promotion-card-actions"><button className="button-outline" type="button" onClick={onEdit}>Edit</button><form action={duplicateAction}><input type="hidden" name="offerId" value={offer.id} /><button className="button-outline" type="submit" disabled={duplicatePending}>Duplicate</button></form><form action={deleteAction} onSubmit={(event) => { if (!window.confirm(`Delete ${offer.name}?`)) event.preventDefault(); }}><input type="hidden" name="offerId" value={offer.id} /><button className="button-outline" type="submit" disabled={deletePending}>Delete</button></form><form action={action}><input type="hidden" name="offerId" value={offer.id} /><input type="hidden" name="active" value={String(!offer.isActive)} /><button className="button-outline" type="submit" disabled={pending}>{pending ? "Saving…" : offer.isActive ? "Deactivate" : "Activate"}</button></form></div>}</article>;
}
