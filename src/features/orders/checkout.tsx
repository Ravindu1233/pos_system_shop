"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useActionState } from "react";
import Link from "next/link";
import { completeSale } from "./actions";
import type { CheckoutState } from "./actions";

type CheckoutItem = {
  id: string;
  name: string;
  sku: string;
  barcode: string | null;
  price: number;
  stock: number;
  unit: string;
  imageUrl: string | null;
  category: { id: string; name: string } | null;
};
type Category = { id: string; name: string };
type CartLine = { itemId: string; quantity: number };
type CheckoutDiscount = { id: string; name: string; type: "PERCENT" | "FIXED"; value: number; scope: "ORDER" | "ITEM" | "CATEGORY"; targetIds: string[]; minOrderAmount: number };
type CheckoutOffer = { id: string; name: string; type: "BUY_X_GET_Y" | "BUNDLE_PRICE"; buyQty: number | null; freeQty: number | null; bundlePrice: number | null; itemIds: string[] };
const ITEM_BATCH_SIZE = 40;

function BarcodeScanner({ onDetected, onClose }: { onDetected: (barcode: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const stopRef = useRef<(() => void) | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let cancelled = false;
    let stop: (() => void) | null = null;
    async function start() {
      try {
        const { BrowserMultiFormatReader } = await import("@zxing/browser");
        const reader = new BrowserMultiFormatReader();
        const controls = await reader.decodeFromVideoDevice(undefined, videoRef.current ?? undefined, (result) => {
          if (result) {
            controlsStop();
            onDetected(result.getText());
          }
        });
        stop = () => controls.stop();
        if (cancelled) stop(); else stopRef.current = stop;
      } catch {
        if (!cancelled) setError("Camera could not start. Allow camera access and try again, or close this window to add items manually.");
      }
    }
    function controlsStop() { stop?.(); stopRef.current?.(); }
    void start();
    return () => { cancelled = true; stop?.(); stopRef.current?.(); stopRef.current = null; };
  }, [onDetected]);
  return <div className="dialog-backdrop scanner-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="inventory-dialog barcode-scanner-dialog" role="dialog" aria-modal="true" aria-labelledby="barcode-scanner-title"><header className="inventory-dialog-header"><button type="button" className="dialog-close" onClick={onClose} aria-label="Close scanner">×</button><h2 id="barcode-scanner-title">Scan product barcode</h2><p>Point your phone camera at a product barcode.</p></header><div className="barcode-scanner-preview"><video ref={videoRef} muted playsInline autoPlay aria-label="Barcode camera preview" />{error && <p className="field-error" role="alert">{error}</p>}</div><footer className="inventory-dialog-footer"><button type="button" className="button-outline" onClick={onClose}>Enter items manually</button></footer></section></div>;
}

function discountMatchesLine(discount: CheckoutDiscount, itemId: string, categoryId: string | undefined) {
  return discount.scope === "ORDER" || (discount.scope === "ITEM" ? discount.targetIds.includes(itemId) : Boolean(categoryId && discount.targetIds.includes(categoryId)));
}

function Icon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    back: "m15 18-6-6 6-6M20 12H9",
    bag: "M5 8h14l1 13H4L5 8zM9 8V6a3 3 0 0 1 6 0v2",
    package: "m12 3 9 5-9 5-9-5 9-5zM3 8v9l9 5 9-5V8M12 13v9",
    search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.4-4.4",
    plus: "M12 5v14M5 12h14",
    minus: "M5 12h14",
    trash: "M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6",
    check: "m5 12 4 4L19 6",
    cash: "M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6",
  };
  return <svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name] ?? paths.bag} /></svg>;
}

function formatMoney(amount: number, currencyCode: string) {
  const digits = new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).resolvedOptions().maximumFractionDigits ?? 2;
  return new Intl.NumberFormat("en-LK", { style: "currency", currency: currencyCode }).format(amount / 10 ** digits);
}

export function Checkout({ items, categories, discounts, offers, currencyCode, taxEnabled, taxRateBps, canApplyCustomDiscount }: { items: CheckoutItem[]; categories: Category[]; discounts: CheckoutDiscount[]; offers: CheckoutOffer[]; currencyCode: string; taxEnabled: boolean; taxRateBps: number; canApplyCustomDiscount: boolean }) {
  const [state, action, pending] = useActionState<CheckoutState, FormData>(completeSale, null);
  const [search, setSearch] = useState("");
  const [categoryId, setCategoryId] = useState("all");
  const [itemLimit, setItemLimit] = useState(ITEM_BATCH_SIZE);
  const [lines, setLines] = useState<CartLine[]>([]);
  const [paymentMethod, setPaymentMethod] = useState("CASH");
  const [customerName, setCustomerName] = useState("Walk-in customer");
  const [received, setReceived] = useState("");
  const [discountId, setDiscountId] = useState("");
  const [customDiscountType, setCustomDiscountType] = useState<"PERCENT" | "FIXED">("PERCENT");
  const [customDiscountValue, setCustomDiscountValue] = useState("");
  const [customDiscountReason, setCustomDiscountReason] = useState("");
  const [offerId, setOfferId] = useState("");
  const [freeItemId, setFreeItemId] = useState("");
  const [scannerOpen, setScannerOpen] = useState(false);
  const [scanMessage, setScanMessage] = useState("");

  const cart = useMemo(() => lines.flatMap((line) => {
    const item = items.find((candidate) => candidate.id === line.itemId);
    return item ? [{ ...line, item, lineTotal: item.price * line.quantity }] : [];
  }), [items, lines]);
  const subtotal = cart.reduce((sum, line) => sum + line.lineTotal, 0);
  const selectedDiscount = discounts.find((discount) => discount.id === discountId && subtotal >= discount.minOrderAmount && cart.some((line) => discountMatchesLine(discount, line.itemId, line.item.category?.id)));
  const eligibleDiscountSubtotal = selectedDiscount ? cart.filter((line) => discountMatchesLine(selectedDiscount, line.itemId, line.item.category?.id)).reduce((sum, line) => sum + line.lineTotal, 0) : 0;
  const selectedOffer = offers.find((offer) => offer.id === offerId);
  const offerQualifies = (offer: CheckoutOffer) => {
    const included = cart.filter((line) => offer.itemIds.includes(line.itemId));
    if (offer.type === "BUY_X_GET_Y") return included.reduce((sum, line) => sum + line.quantity, 0) >= (offer.buyQty ?? 0) + (offer.freeQty ?? 0);
    return offer.itemIds.length > 1 && offer.itemIds.every((id) => included.some((line) => line.itemId === id));
  };
  let offerSavings = 0;
  if (selectedOffer?.type === "BUY_X_GET_Y") {
    const included = cart.filter((line) => selectedOffer.itemIds.includes(line.itemId));
    const quantity = included.reduce((sum, line) => sum + line.quantity, 0);
    const cycle = (selectedOffer.buyQty ?? 0) + (selectedOffer.freeQty ?? 0);
    const remainder = cycle ? quantity % cycle : 0;
    const freeCount = cycle ? Math.floor(quantity / cycle) * (selectedOffer.freeQty ?? 0) + Math.min(selectedOffer.freeQty ?? 0, Math.max(0, remainder - (selectedOffer.buyQty ?? 0))) : 0;
    const freeLine = included.find((line) => line.itemId === freeItemId);
    if (freeLine && freeLine.quantity >= freeCount) offerSavings = freeCount * freeLine.item.price;
  } else if (selectedOffer?.type === "BUNDLE_PRICE" && selectedOffer.itemIds.length) {
    const count = Math.min(...selectedOffer.itemIds.map((id) => cart.find((line) => line.itemId === id)?.quantity ?? 0));
    const regular = selectedOffer.itemIds.reduce((sum, id) => sum + (items.find((item) => item.id === id)?.price ?? 0), 0);
    offerSavings = Math.max(0, regular - (selectedOffer.bundlePrice ?? 0)) * count;
  }
  const freeLine = cart.find((line) => line.itemId === freeItemId);
  const eligibleOfferSavings = selectedOffer?.type === "BUY_X_GET_Y"
    ? freeLine && (!selectedDiscount || discountMatchesLine(selectedDiscount, freeLine.itemId, freeLine.item.category?.id)) ? offerSavings : 0
    : selectedOffer?.type === "BUNDLE_PRICE" && selectedOffer.itemIds.length
      ? Math.round(offerSavings * cart.filter((line) => selectedOffer.itemIds.includes(line.itemId) && (!selectedDiscount || discountMatchesLine(selectedDiscount, line.itemId, line.item.category?.id))).reduce((sum, line) => sum + line.lineTotal, 0) / Math.max(1, cart.filter((line) => selectedOffer.itemIds.includes(line.itemId)).reduce((sum, line) => sum + line.lineTotal, 0)))
      : 0;
  const discountBase = Math.max(0, eligibleDiscountSubtotal - eligibleOfferSavings);
  const discountAmount = selectedDiscount ? selectedDiscount.type === "PERCENT" ? Math.round(discountBase * selectedDiscount.value / 100) : Math.min(discountBase, selectedDiscount.value) : 0;
  const customDiscountBase = Math.max(0, subtotal - offerSavings - discountAmount);
  const customValue = Number(customDiscountValue);
  const customDiscountAmount = discountId !== "CUSTOM" || !customDiscountValue || !Number.isFinite(customValue)
    ? 0
    : customDiscountType === "PERCENT"
      ? customValue >= 0 && customValue <= 100 ? Math.round(customDiscountBase * customValue / 100) : 0
      : Math.round(customValue * 10 ** (new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).resolvedOptions().maximumFractionDigits ?? 2));
  const appliedCustomDiscountAmount = Math.max(0, Math.min(customDiscountBase, customDiscountAmount));
  const taxAmount = taxEnabled ? Math.round((subtotal - offerSavings - discountAmount - appliedCustomDiscountAmount) * taxRateBps / 10000) : 0;
  const total = subtotal - offerSavings - discountAmount - appliedCustomDiscountAmount + taxAmount;
  const currencyDigits = new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).resolvedOptions().maximumFractionDigits ?? 2;
  const receivedValue = Number(received);
  const receivedMinor = received.trim() && Number.isFinite(receivedValue) ? Math.max(0, Math.round(receivedValue * 10 ** currencyDigits)) : 0;
  const balance = Math.max(0, receivedMinor - total);
  const amountDue = Math.max(0, total - receivedMinor);
  const visibleItems = items.filter((item) =>
    (categoryId === "all" || item.category?.id === categoryId) &&
    `${item.name} ${item.sku}`.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()),
  );
  const renderedItems = visibleItems.slice(0, itemLimit);

  function setQuantity(item: CheckoutItem, next: number) {
    const quantity = Math.max(0, Math.min(item.stock, Math.floor(next)));
    setLines((current) => quantity === 0
      ? current.filter((line) => line.itemId !== item.id)
      : current.some((line) => line.itemId === item.id)
        ? current.map((line) => line.itemId === item.id ? { ...line, quantity } : line)
        : [...current, { itemId: item.id, quantity }],
    );
  }

  const handleScan = useCallback((barcode: string) => {
    const item = items.find((candidate) => candidate.barcode === barcode);
    if (!item) {
      setScanMessage(`No product matches barcode ${barcode}. Add its barcode in Inventory first.`);
    } else {
      const current = lines.find((line) => line.itemId === item.id)?.quantity ?? 0;
      if (current >= item.stock) setScanMessage(`${item.name} has no more stock available.`);
      else {
        setLines((previous) => previous.some((line) => line.itemId === item.id)
          ? previous.map((line) => line.itemId === item.id ? { ...line, quantity: line.quantity + 1 } : line)
          : [...previous, { itemId: item.id, quantity: 1 }]);
        setScanMessage(`${item.name} added to the sale.`);
      }
    }
    setScannerOpen(false);
  }, [items, lines]);

  if (state?.success) {
    return <section className="sale-complete panel" role="status"><span className="sale-complete-icon"><Icon name="check" /></span><p className="eyebrow">PAYMENT COMPLETE</p><h1>Sale #{state.success.orderNo} completed</h1><p>The sale and stock changes have been saved.</p>{state.success.change > 0 && <p className="change-due">Change due <strong>{formatMoney(state.success.change, currencyCode)}</strong></p>}<button className="button-primary" onClick={() => window.location.reload()}>Start another sale</button><Link className="button-outline" href="/">Back to dashboard</Link></section>;
  }

  return <div className="order-create-page">
    <header className="order-create-header"><Link className="checkout-back" href="/"><Icon name="back" /></Link><div><h1>New sale</h1><p>Checkout completes the sale immediately</p></div><span className="order-create-count"><Icon name="bag" />{cart.reduce((sum, line) => sum + line.quantity, 0)}</span></header>
    <form action={action} className="order-create-grid">
      <div className="order-create-main">
        <section className="order-catalogue"><div className="checkout-catalogue-heading"><h2><span>1</span>Add items</h2><button type="button" className="button-outline barcode-scan-button" onClick={() => { setScanMessage(""); setScannerOpen(true); }}>Scan barcode</button></div>{scanMessage && <p className={scanMessage.startsWith("No product") || scanMessage.includes("no more stock") ? "field-error scan-message" : "field-success scan-message"} role="status">{scanMessage}</p>}<label className="inventory-search"><Icon name="search" /><span className="sr-only">Search items for sale</span><input autoFocus value={search} onChange={(event) => { setSearch(event.target.value); setItemLimit(ITEM_BATCH_SIZE); }} placeholder="Search items or SKU..." /></label><div className="category-chips" aria-label="Filter products"><button type="button" className={categoryId === "all" ? "active" : ""} onClick={() => { setCategoryId("all"); setItemLimit(ITEM_BATCH_SIZE); }}>All items</button>{categories.map((category) => <button type="button" key={category.id} className={categoryId === category.id ? "active" : ""} onClick={() => { setCategoryId(category.id); setItemLimit(ITEM_BATCH_SIZE); }}>{category.name}</button>)}</div>
          <div className="order-item-picker" aria-label="Available items">{renderedItems.length ? renderedItems.map((item) => { const quantity = lines.find((line) => line.itemId === item.id)?.quantity ?? 0; return <article className={`order-picker-row ${quantity ? "selected" : ""}`} key={item.id}><div className="order-picker-copy"><h3>{item.name}</h3><p>{item.sku} · {item.stock} {item.unit} available</p></div><strong className="order-picker-price">{formatMoney(item.price, currencyCode)}</strong><QuantityStepper name={item.name} quantity={quantity} maximum={item.stock} onChange={(value) => setQuantity(item, value)} /></article>; }) : <div className="inventory-empty"><div className="empty-state"><Icon name="package" /><strong>No matching items</strong><p>Try another search or category.</p></div></div>}{visibleItems.length > renderedItems.length && <button type="button" className="order-items-load-more" onClick={() => setItemLimit((current) => Math.min(visibleItems.length, current + ITEM_BATCH_SIZE))}>Show {Math.min(ITEM_BATCH_SIZE, visibleItems.length - renderedItems.length)} more items</button>}</div>
        </section>
        <section className="order-customer-section"><h2><span>2</span>Customer details</h2><div className="order-customer-fields"><label className="inventory-field">Customer name<input className="inventory-control" name="customerName" value={customerName} onChange={(event) => setCustomerName(event.target.value)} maxLength={120} required /></label><label className="inventory-field"><span>Phone number <small>(optional)</small></span><input className="inventory-control" name="customerPhone" type="tel" maxLength={32} placeholder="Phone number" /></label></div></section>
      </div>
      <section className="order-cart-section">
        <h2><span>3</span>Sale summary<small>{cart.length} {cart.length === 1 ? "item" : "items"}</small></h2>
        {cart.length ? <div className="order-cart-lines">{cart.map((line) => <div className="order-cart-line" key={line.itemId}><div className="order-cart-line-top"><strong>{line.item.name}</strong><button type="button" className="cart-remove" aria-label={`Remove ${line.item.name}`} onClick={() => setQuantity(line.item, 0)}><Icon name="trash" /></button></div><p>{formatMoney(line.item.price, currencyCode)} each</p><div className="order-cart-line-bottom"><QuantityStepper name={`${line.item.name} in cart`} quantity={line.quantity} maximum={line.item.stock} onChange={(value) => setQuantity(line.item, value)} /><strong>{formatMoney(line.lineTotal, currencyCode)}</strong></div></div>)}</div> : <div className="order-cart-empty"><Icon name="bag" /><p>Your cart is empty</p></div>}
        <div className="inventory-field order-discount"><label htmlFor="order-discount">Discount</label><select id="order-discount" className="inventory-control" value={discountId} onChange={(event) => { setDiscountId(event.target.value); setCustomDiscountValue(""); setCustomDiscountReason(""); }}><option value="">No discount</option>{canApplyCustomDiscount && <option value="CUSTOM">Custom</option>}{discounts.map((discount) => <option key={discount.id} value={discount.id} disabled={subtotal < discount.minOrderAmount || (discount.scope !== "ORDER" && !cart.some((line) => discount.scope === "ITEM" ? discount.targetIds.includes(line.itemId) : Boolean(line.item.category?.id && discount.targetIds.includes(line.item.category.id))))}>{discount.name} — {discount.type === "PERCENT" ? `${discount.value}% off` : `${formatMoney(discount.value, currencyCode)} off`}{discount.scope !== "ORDER" ? ` · ${discount.scope === "ITEM" ? "selected products" : "category"}` : ""}{discount.minOrderAmount ? ` · minimum ${formatMoney(discount.minOrderAmount, currencyCode)}` : ""}</option>)}</select></div>
        {discountId === "CUSTOM" && canApplyCustomDiscount && <div className="custom-discount-fields"><div className="custom-discount-controls"><div className="custom-discount-type" role="group" aria-label="Custom discount type"><button type="button" className={customDiscountType === "PERCENT" ? "active" : ""} aria-pressed={customDiscountType === "PERCENT"} onClick={() => setCustomDiscountType("PERCENT")}>%</button><button type="button" className={customDiscountType === "FIXED" ? "active" : ""} aria-pressed={customDiscountType === "FIXED"} onClick={() => setCustomDiscountType("FIXED")}>LKR</button></div><label className="inventory-field" htmlFor="custom-discount-value">Discount value<input id="custom-discount-value" className="inventory-control" type="number" min="0" max={customDiscountType === "PERCENT" ? 100 : customDiscountBase / 10 ** currencyDigits} step={customDiscountType === "PERCENT" ? 1 : 0.01} value={customDiscountValue} onChange={(event) => setCustomDiscountValue(event.target.value)} placeholder={customDiscountType === "PERCENT" ? "0–100" : "0.00"} /></label></div><label className="inventory-field" htmlFor="custom-discount-reason"><span>Reason <small>(optional)</small></span><input id="custom-discount-reason" className="inventory-control" maxLength={200} value={customDiscountReason} onChange={(event) => setCustomDiscountReason(event.target.value)} placeholder="Why was this discount applied?" /></label></div>}
        <div className="inventory-field order-discount"><label htmlFor="order-offer">Offer</label><select id="order-offer" className="inventory-control" value={offerId} onChange={(event) => setOfferId(event.target.value)}><option value="">No offer</option>{offers.map((offer) => <option key={offer.id} value={offer.id} disabled={!offerQualifies(offer)}>{offer.name} — {offer.type === "BUY_X_GET_Y" ? `Buy ${offer.buyQty}, get ${offer.freeQty} free` : `Bundle ${formatMoney(offer.bundlePrice ?? 0, currencyCode)}`}{!offerQualifies(offer) ? " · add qualifying products" : ""}</option>)}</select></div>
        {selectedOffer?.type === "BUY_X_GET_Y" && <div className="inventory-field order-discount"><label htmlFor="free-item">Choose free item</label><select id="free-item" className="inventory-control" value={freeItemId} onChange={(event) => setFreeItemId(event.target.value)}><option value="">Select eligible item</option>{cart.filter((line) => selectedOffer.itemIds.includes(line.itemId)).map((line) => <option key={line.itemId} value={line.itemId}>{line.item.name} ({line.quantity} in cart)</option>)}</select></div>}
        <dl className="order-totals">{(discountAmount > 0 || offerSavings > 0 || appliedCustomDiscountAmount > 0) && <div><dt>Subtotal</dt><dd>{formatMoney(subtotal, currencyCode)}</dd></div>}{discountAmount > 0 && <div><dt>{selectedDiscount?.name ?? "Discount"}</dt><dd>− {formatMoney(discountAmount, currencyCode)}</dd></div>}{offerSavings > 0 && <div><dt>{selectedOffer?.name ?? "Offer"}</dt><dd>− {formatMoney(offerSavings, currencyCode)}</dd></div>}{appliedCustomDiscountAmount > 0 && <div><dt>Custom discount ({customDiscountType === "PERCENT" ? `${customValue}%` : formatMoney(appliedCustomDiscountAmount, currencyCode)}){customDiscountReason.trim() ? ` · ${customDiscountReason.trim()}` : ""}</dt><dd>− {formatMoney(appliedCustomDiscountAmount, currencyCode)}</dd></div>}{taxEnabled && taxAmount > 0 && <div><dt>Tax ({(taxRateBps / 100).toFixed(2)}%)</dt><dd>{formatMoney(taxAmount, currencyCode)}</dd></div>}<div className="order-total-final"><dt>Total</dt><dd>{formatMoney(total, currencyCode)}</dd></div></dl>
        <div className="inventory-field order-discount"><label htmlFor="payment-method">Payment method</label><select id="payment-method" name="paymentMethod" className="inventory-control" value={paymentMethod} onChange={(event) => setPaymentMethod(event.target.value)}><option value="CASH">Cash</option><option value="CARD">Credit card</option><option value="BANK_TRANSFER">Bank transfer</option></select></div>
        {paymentMethod === "CASH" && <><div className="inventory-field cash-received"><label htmlFor="amount-received">Cash received ({currencyCode})</label><input id="amount-received" className="inventory-control" name="receivedAmount" inputMode="decimal" value={received} onChange={(event) => setReceived(event.target.value)} placeholder={formatMoney(total, currencyCode)} required /></div><div className="cash-balance-row"><span>Balance (change)</span><strong>{formatMoney(balance, currencyCode)}</strong></div>{amountDue > 0 && <div className="cash-amount-due"><span>Amount due</span><strong>{formatMoney(amountDue, currencyCode)}</strong></div>}</>}
        {paymentMethod !== "CASH" && <input type="hidden" name="receivedAmount" value="" />}
        <input type="hidden" name="lines" value={JSON.stringify(lines)} />
        <input type="hidden" name="discountId" value={discountId} />
        <input type="hidden" name="customDiscountType" value={discountId === "CUSTOM" ? customDiscountType : ""} />
        <input type="hidden" name="customDiscountValue" value={discountId === "CUSTOM" ? customDiscountValue : ""} />
        <input type="hidden" name="customDiscountReason" value={discountId === "CUSTOM" ? customDiscountReason : ""} />
        <input type="hidden" name="offerId" value={selectedOffer && offerSavings > 0 ? selectedOffer.id : ""} />
        <input type="hidden" name="freeItemId" value={freeItemId} />
        {state?.error && <p className="field-error form-error" role="alert">{state.error}</p>}
        <div className="order-submit-area"><button className="button-primary order-submit" type="submit" disabled={pending || cart.length === 0 || (paymentMethod === "CASH" && receivedMinor < total) || (discountId === "CUSTOM" && (!customDiscountValue || customValue < 0 || (customDiscountType === "PERCENT" ? customValue > 100 || !Number.isInteger(customValue) : customValue * 10 ** currencyDigits > customDiscountBase)))}><Icon name="check" />{pending ? "Completing sale…" : "Complete sale"}</button></div>
      </section>
    </form>
    {scannerOpen && <BarcodeScanner onDetected={handleScan} onClose={() => setScannerOpen(false)} />}
  </div>;
}

function QuantityStepper({ name, quantity, maximum, onChange }: { name: string; quantity: number; maximum: number; onChange: (quantity: number) => void }) {
  return <div className="quantity-stepper"><button type="button" aria-label={`Decrease ${name}`} disabled={quantity <= 0} onClick={() => onChange(quantity - 1)}><Icon name="minus" /></button><input aria-label={`Quantity for ${name}`} type="number" min="0" max={maximum} step="1" value={quantity} onChange={(event) => onChange(Number(event.target.value))} /><button type="button" aria-label={`Increase ${name}`} disabled={quantity >= maximum} onClick={() => onChange(quantity + 1)}><Icon name="plus" /></button></div>;
}
