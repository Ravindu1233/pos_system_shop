import Link from "next/link";
import { notFound } from "next/navigation";
import { AppShell } from "@/components/business/app-shell";
import { getOrderForUser } from "@/features/orders/queries";
import { requireUser } from "@/lib/auth/session";
import { ReturnControls } from "@/features/orders/return-controls";
import { PrintReceiptButton } from "@/features/orders/print-receipt-button";

export const instant = false;

function formatMoney(amount: number, currencyCode: string) {
  const digits = new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).resolvedOptions().maximumFractionDigits ?? 2;
  return new Intl.NumberFormat("en-LK", { style: "currency", currency: currencyCode }).format(amount / 10 ** digits);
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

  return (
    <AppShell user={{ name: user.name, role: user.role, shopName: user.shop.name }} year={new Date().getFullYear()}>
      <Link href="/orders" className="back-link">← Back to orders</Link>
      <header className="page-header order-detail-heading"><div><h1>Sale #{order.orderNo}</h1><p>Completed {order.createdAt.toLocaleString("en-LK", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" })}</p></div><span className={`status-badge status-${order.status.toLowerCase()}`}><span />{statusLabel(order.status)}</span></header>
      <div className="order-detail-grid">
        <div>
          <section className="order-detail-section"><h2>Customer information</h2><dl className="order-info"><div><dt>Customer</dt><dd>{order.customerName}</dd></div><div><dt>Phone</dt><dd>{order.customerPhone || "Not recorded"}</dd></div><div><dt>Cashier</dt><dd>{order.createdBy.name}</dd></div><div><dt>Sale number</dt><dd>#{order.orderNo}</dd></div></dl></section>
          <section className="order-detail-section"><h2>Items <small>{order.items.length}</small></h2><div className="order-detail-lines">{order.items.map((line) => <div className="order-detail-line" key={line.id}><div><strong>{line.name}</strong><p>{line.quantity} × {formatMoney(line.unitPrice, user.shop.currencyCode)}</p></div><strong>{formatMoney(line.lineTotal, user.shop.currencyCode)}</strong></div>)}</div><dl className="order-totals"><div><dt>Subtotal</dt><dd>{formatMoney(order.subtotal, user.shop.currencyCode)}</dd></div>{order.discountAmount > 0 && <div><dt>{order.offer?.name ?? order.discount?.name ?? "Discount"}</dt><dd>− {formatMoney(order.discountAmount, user.shop.currencyCode)}</dd></div>}<div className="order-total-final"><dt>Total paid</dt><dd>{formatMoney(order.total, user.shop.currencyCode)}</dd></div></dl></section>
        </div>
          {order.offerDiscountAmount > 0 && <div className="order-detail-tax"><span>Offer savings</span><strong>{formatMoney(order.offerDiscountAmount, user.shop.currencyCode)}</strong></div>}
          {order.taxAmount > 0 && <div className="order-detail-tax"><span>Tax ({(order.taxRateBps / 100).toFixed(2)}%)</span><strong>{formatMoney(order.taxAmount, user.shop.currencyCode)}</strong></div>}
          {order.returns.length > 0 && <section className="order-detail-section"><h2>Returns and cash refunds</h2>{order.returns.map((saleReturn) => <article className="return-history-row" key={saleReturn.id}><strong>{saleReturn.isCancellation ? "Sale cancelled - cash refund" : "Cash refund"} {formatMoney(saleReturn.amount, user.shop.currencyCode)}</strong><p>{saleReturn.reason} - {saleReturn.user.name}</p><ul>{saleReturn.items.map((line) => <li key={line.id}>{line.quantity} x {line.orderItem.name}; {line.restockQuantity} returned to stock</li>)}</ul></article>)}</section>}
          <ReturnControls key={order.returns.length} orderId={order.id} canReturn={order.status === "COMPLETED"} lines={order.items.map((line) => ({ id: line.id, name: line.name, quantity: line.quantity, returned: order.returns.reduce((sum, saleReturn) => sum + saleReturn.items.filter((entry) => entry.orderItemId === line.id).reduce((qty, entry) => qty + entry.quantity, 0), 0) }))} />
        <section className="order-timeline-section"><h2>Payment</h2>{order.payments.length ? order.payments.map((payment) => <div className="payment-detail" key={payment.id}><div><span>Method</span><strong>{paymentLabel(payment.method)}</strong></div><div><span>Amount</span><strong>{formatMoney(payment.amount, user.shop.currencyCode)}</strong></div>{payment.method === "CASH" && <><div><span>Cash received</span><strong>{formatMoney(payment.receivedAmount, user.shop.currencyCode)}</strong></div><div><span>Change</span><strong>{formatMoney(payment.changeAmount, user.shop.currencyCode)}</strong></div></>}</div>) : <p className="payment-empty">No payment details recorded for this older order.</p>}</section>
      </div><PrintReceiptButton />
    </AppShell>
  );
}
