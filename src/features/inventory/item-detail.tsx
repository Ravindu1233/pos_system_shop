import type { Prisma } from "@prisma/client";
import Link from "next/link";

type Item = { id: string; name: string; sku: string; barcode: string | null; price: number; costPrice?: number; stock: number; reorderLevel: number; unit: string; category: { name: string } | null };
type Movement = Prisma.StockMovementGetPayload<{ include: { user: { select: { name: true } }; order: { select: { orderNo: true } } } }>;

function Icon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    package: "m12 3 9 5-9 5-9-5 9-5zM3 8v9l9 5 9-5V8M12 13v9",
    back: "m15 18-6-6 6-6M20 12H9",
    in: "M12 19V5m-7 7 7-7 7 7",
    out: "M12 5v14m7-7-7 7-7-7",
    adjust: "M12 3 4 7.5v9L12 21l8-4.5v-9L12 3zM4 7.5l8 4.5 8-4.5M12 12v9",
    calendar: "M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2z",
    user: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
  };
  return <svg width="18" height="18" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name] ?? paths.package} /></svg>;
}

function money(amount: number, currencyCode: string) {
  const digits = new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).resolvedOptions().maximumFractionDigits ?? 2;
  return new Intl.NumberFormat("en-LK", { style: "currency", currency: currencyCode }).format(amount / 10 ** digits);
}

function movementLabel(type: Movement["type"]) {
  const labels: Record<Movement["type"], string> = {
    INITIAL: "Opening stock", ORDER_APPROVED: "Order fulfilled", ORDER_CANCELLED: "Order cancelled",
    ADJUST_IN: "Stock added", ADJUST_OUT: "Stock removed", SALE: "Sale", SALE_RETURN: "Sale return", SALE_VOIDED: "Sale voided",
  };
  return labels[type];
}

export function InventoryItemDetail({ item, movements, currencyCode, owner, canViewCost }: { item: Item; movements: Movement[]; currencyCode: string; owner: boolean; canViewCost: boolean }) {
  const stockState = item.stock <= 0 ? "out" : item.stock <= item.reorderLevel ? "low" : "in";
  const status = stockState === "out" ? "Out of stock" : stockState === "low" ? "Low stock" : "In stock";
  return <>
    <Link href="/inventory" className="back-link"><Icon name="back" /> Back to inventory</Link>
    <header className="page-header"><div><h1>{item.name}</h1><p>{item.category?.name ?? "Uncategorized"} · {item.sku}</p></div></header>
    <section className="item-detail-card">
      <div className="item-detail-intro"><span className="item-image detail-item-image"><Icon name="package" /></span><div><span className={`stock-badge stock-${stockState}`}><span />{status}</span><strong className="detail-stock-number">{item.stock} <small>{item.unit}</small></strong><p>Reorder when stock reaches {item.reorderLevel} {item.unit}</p></div></div>
      <dl className="item-detail-grid"><div><dt>Selling price</dt><dd>{money(item.price, currencyCode)}</dd></div>{canViewCost && item.costPrice !== undefined && <><div><dt>Cost price</dt><dd>{money(item.costPrice, currencyCode)}</dd></div><div><dt>Stock value</dt><dd>{money(item.costPrice * item.stock, currencyCode)}</dd></div></>}<div><dt>Unit</dt><dd>{item.unit}</dd></div><div><dt>SKU</dt><dd>{item.sku}</dd></div><div><dt>Barcode</dt><dd>{item.barcode ?? "Not set"}</dd></div><div><dt>Category</dt><dd>{item.category?.name ?? "Uncategorized"}</dd></div></dl>
      <div className="detail-stock-action"><Link href="/inventory" className="button-outline">{owner ? "Manage inventory" : "Back to inventory"}</Link></div>
    </section>
    <section className="movement-section" aria-labelledby="movement-heading"><div className="movement-heading"><div><h2 id="movement-heading">Stock movement history</h2><p>Recent stock receipts, sales, and adjustments for this item.</p></div><span>{movements.length}{movements.length === 100 ? "+" : ""} {movements.length === 1 ? "entry" : "entries"}</span></div>
      {movements.length === 0 ? <div className="panel dashboard-empty">Stock receipts and adjustments will appear here.</div> : <div className="movement-log"><div className="movement-log-header" aria-hidden="true"><span>Movement</span><span>Date</span><span>Reference</span><span>User</span><span>Quantity</span></div>{movements.map((movement) => {
        const positive = movement.quantity > 0;
        const adjustment = movement.type === "ADJUST_IN" || movement.type === "ADJUST_OUT";
        const reference = movement.order ? `Sale #${movement.order.orderNo}` : movement.reason ?? "—";
        return <article className="movement-row" key={movement.id}><span className={`movement-icon ${adjustment ? "movement-adjustment" : positive ? "movement-in" : "movement-out"}`}><Icon name={adjustment ? "adjust" : positive ? "in" : "out"} /></span><div className="movement-type"><strong>{movementLabel(movement.type)}</strong><p>{movement.reason && !movement.order ? movement.reason : ""}</p></div><div className="movement-meta movement-date"><Icon name="calendar" /><span>{movement.createdAt.toLocaleString("en-LK", { dateStyle: "medium", timeStyle: "short" })}</span></div><div className="movement-meta"><small>Reference</small><span>{reference}</span></div><div className="movement-meta"><Icon name="user" /><span>{movement.user?.name ?? "System"}</span></div><strong className={`movement-quantity ${positive ? "quantity-in" : "quantity-out"}`}>{positive ? "+" : "−"}{Math.abs(movement.quantity)} {item.unit}</strong></article>;
      })}</div>}
    </section>
  </>;
}
