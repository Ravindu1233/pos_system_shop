import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/business/app-shell";
import { getOrderForUser } from "@/features/orders/queries";
import { requireUser } from "@/lib/auth/session";
import { ReturnControls } from "@/features/orders/return-controls";
import { PrintReceiptButton } from "@/features/orders/print-receipt-button";
import { hasPermission } from "@/lib/auth/permissions";

export const instant = false;

function formatMoney(amount: number, currencyCode: string) {
  const digits = new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).resolvedOptions().maximumFractionDigits ?? 2;
  return new Intl.NumberFormat("en-LK", { style: "currency", currency: currencyCode }).format(amount / 10 ** digits);
}

function formatAmount(amount: number, currencyCode: string) {
  const digits = new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).resolvedOptions().maximumFractionDigits ?? 2;
  return new Intl.NumberFormat("en-LK", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(amount / 10 ** digits);
}

function statusLabel(status: string) {
  return status === "COMPLETED" ? "Completed" : status.charAt(0) + status.slice(1).toLowerCase();
}

function paymentLabel(method: string) {
  if (method === "CARD") return "Credit card";
  return method.replaceAll("_", " ").toLowerCase().replace(/^./, (letter) => letter.toUpperCase());
}

export default async function OrderDetailsPage({ params }: PageProps<"/orders/[orderId]">) {
  const { orderId } = await params;
  const user = await requireUser();
  const order = await getOrderForUser(user, orderId);
  if (!order) notFound();
  const paidAmount = order.payments.reduce((sum, payment) => sum + payment.amount, 0);
  const amountDue = Math.max(0, order.total - paidAmount);

  return (
    <AppShell user={{ name: user.name, role: user.role, shopName: user.shop.name }} year={new Date().getFullYear()} breadcrumb={{ parent: "Orders", current: `Sale #${order.orderNo}` }}>
      <article className="invoice-print-only" aria-label="Sales invoice">
        <header className="invoice-brand">
          <div className="invoice-brand-mark" aria-hidden="true">{user.shop.name.slice(0, 1).toUpperCase()}</div>
          <h1>{user.shop.name}</h1>
          {user.shop.address && <p className="invoice-shop-address">{user.shop.address}</p>}
          {user.shop.phone && <p className="invoice-shop-phone">Phone: {user.shop.phone}</p>}
          <h2>Sales Invoice</h2>
          <p>{order.createdAt.toLocaleString("en-US", { month: "2-digit", day: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23", timeZone: "Asia/Colombo" })}</p>
        </header>
        <div className="invoice-meta"><span>Sale ID: POS {order.orderNo}</span><span>Employee: {order.createdBy.name}</span></div>
        <table className="invoice-items"><thead><tr><th>Description</th><th>Price</th><th>Quantity</th><th>Total</th></tr></thead><tbody>{order.items.map((line) => <tr key={line.id}><td>{line.name}</td><td>{formatMoney(line.unitPrice, user.shop.currencyCode)}</td><td>{line.quantity}</td><td>{formatMoney(line.lineTotal, user.shop.currencyCode)}</td></tr>)}</tbody></table>
        <div className="invoice-summary">
          {order.customDiscountAmount > 0 && <div className="invoice-custom-discount"><span>Custom discount{order.customDiscountType === "PERCENT" && order.customDiscountValue !== null ? ` (${order.customDiscountValue}%)` : ""}{order.customDiscountReason ? ` — ${order.customDiscountReason}` : ""}</span><strong>− {formatMoney(order.customDiscountAmount, user.shop.currencyCode)}</strong></div>}
          <div className="invoice-total"><span>Total</span><strong>{formatMoney(order.total, user.shop.currencyCode)}</strong></div>
          {order.payments.map((payment) => <div className="invoice-payment" key={payment.id}><span>{paymentLabel(payment.method)}</span><strong>{formatMoney(payment.amount, user.shop.currencyCode)}</strong></div>)}
        </div>
        {user.shop.receiptFooterMessage && <footer className="invoice-footer-message">{user.shop.receiptFooterMessage}</footer>}
      </article>
      <Link href="/orders" className="back-link">← Back to orders</Link>
      <header className="page-header order-detail-heading"><div className="order-heading-main"><div className="order-heading-title"><h1>Sale #{order.orderNo}</h1><span className={`status-badge status-${order.status.toLowerCase()}`}><span />{statusLabel(order.status)}</span></div><p>Completed {order.createdAt.toLocaleString("en-LK", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" })}</p></div><PrintReceiptButton /></header>
      <div className="order-detail-grid">
        <div>
          <section className="order-detail-section"><h2>Customer information</h2><dl className="order-info"><div><dt>Customer</dt><dd>{order.customerName}</dd></div><div><dt>Phone</dt><dd>{order.customerPhone || "Not recorded"}</dd></div><div><dt>Cashier</dt><dd>{order.createdBy.name}</dd></div><div><dt>Sale number</dt><dd>#{order.orderNo}</dd></div></dl></section>
                    <section className="order-detail-section order-summary-card">
            <h2>Sale summary <small>{order.items.length} {order.items.length === 1 ? "item" : "items"}</small></h2>
            <div className="order-detail-lines">{order.items.map((line) => <div className="order-detail-line" key={line.id}><div><strong>{line.name}</strong><p>{line.quantity} × {formatAmount(line.unitPrice, user.shop.currencyCode)}</p></div><strong>{formatAmount(line.lineTotal, user.shop.currencyCode)}</strong></div>)}</div>
            {(order.discountAmount + order.offerDiscountAmount + order.customDiscountAmount > 0 || order.taxAmount > 0) && <div className="order-summary-adjustments"><div><span>Subtotal</span><strong>{formatAmount(order.subtotal, user.shop.currencyCode)}</strong></div>{order.discountAmount + order.offerDiscountAmount > 0 && <div><span>Discount</span><strong>− {formatAmount(order.discountAmount + order.offerDiscountAmount, user.shop.currencyCode)}</strong></div>}{order.customDiscountAmount > 0 && <div><span>Custom discount{order.customDiscountType === "PERCENT" && order.customDiscountValue !== null ? ` (${order.customDiscountValue}%)` : ""}{order.customDiscountReason ? ` · ${order.customDiscountReason}` : ""}</span><strong>− {formatAmount(order.customDiscountAmount, user.shop.currencyCode)}</strong></div>}{order.taxAmount > 0 && <div><span>Tax</span><strong>{formatAmount(order.taxAmount, user.shop.currencyCode)}</strong></div>}</div>}
            <div className="order-summary-total"><span>Total</span><strong>{formatMoney(order.total, user.shop.currencyCode)}</strong></div>
            <div className="order-summary-payments"><h3>Payment</h3>{order.payments.length ? <>{order.payments.map((payment) => payment.method === "CASH" ? <div className="order-summary-payment-group" key={payment.id}><div><span>Cash received</span><strong>{formatAmount(payment.receivedAmount, user.shop.currencyCode)}</strong></div><div><span>Balance (change)</span><strong className="payment-balance">{formatAmount(payment.changeAmount, user.shop.currencyCode)}</strong></div></div> : <div className="order-summary-payment" key={payment.id}><span>Paid by {paymentLabel(payment.method)}</span><strong>{formatAmount(payment.amount, user.shop.currencyCode)}</strong></div>)}{order.payments.length > 0 && amountDue > 0 && <div className="order-summary-payment order-amount-due"><span>Amount due</span><strong>{formatAmount(amountDue, user.shop.currencyCode)}</strong></div>}</> : <p className="payment-empty">No payment details recorded for this older order.</p>}</div>
          </section>

        </div>
        <aside className="order-detail-aside">
          <ReturnControls key={order.returns.length} orderId={order.id} canReturn={order.status === "COMPLETED" && hasPermission(user, "sales.refundCancel")} lines={order.items.map((line) => ({ id: line.id, name: line.name, quantity: line.quantity, returned: order.returns.reduce((sum, saleReturn) => sum + saleReturn.items.filter((entry) => entry.orderItemId === line.id).reduce((qty, entry) => qty + entry.quantity, 0), 0) }))} />
          {order.returns.length > 0 && <section className="order-detail-section"><h2>Return history</h2>{order.returns.map((saleReturn) => <article className="return-history-row" key={saleReturn.id}><strong>{saleReturn.isCancellation ? "Sale cancelled - cash refund" : "Cash refund"} {formatMoney(saleReturn.amount, user.shop.currencyCode)}</strong><p>{saleReturn.reason} - {saleReturn.user.name}</p><ul>{saleReturn.items.map((line) => <li key={line.id}>{line.quantity} x {line.orderItem.name}; {line.restockQuantity} returned to stock</li>)}</ul></article>)}</section>}
        </aside>
      </div>
    </AppShell>
  );
}
