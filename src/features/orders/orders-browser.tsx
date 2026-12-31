"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

type OrderCard = {
  id: string;
  orderNo: number;
  status: string;
  customerName: string;
  total: number;
  createdAt: Date;
  createdBy: { name: string };
  items: { itemId: string; name: string; quantity: number }[];
};

const statuses = ["ALL", "COMPLETED", "CANCELLED", "VOIDED"];
const statusLabel = (status: string) => status === "COMPLETED" ? "Completed" : status.charAt(0) + status.slice(1).toLowerCase();
const localDateKey = (date: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);

function formatMoney(amount: number, currencyCode: string) {
  const digits = new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).resolvedOptions().maximumFractionDigits ?? 2;
  return new Intl.NumberFormat("en-LK", { style: "currency", currency: currencyCode }).format(amount / 10 ** digits);
}

export function OrdersBrowser({ orders, currencyCode, canViewAllSales }: { orders: OrderCard[]; currencyCode: string; canViewAllSales: boolean }) {
  const [status, setStatus] = useState("ALL");
  const [query, setQuery] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");

  const visible = useMemo(() => orders.filter((order) => {
    const date = localDateKey(order.createdAt);
    const q = query.trim().toLocaleLowerCase();
    return (status === "ALL" || order.status === status) &&
      (!q || `#${order.orderNo} ${order.customerName} ${order.items.map((item) => item.name).join(" ")}`.toLocaleLowerCase().includes(q)) &&
      (!from || date >= from) && (!to || date <= to);
  }), [orders, status, query, from, to]);

  return <div className="orders-page">
    <header className="page-header"><div><h1>Orders</h1><p>Sales and order history.</p></div><Link className="button-primary" href="/orders/new">＋ New sale</Link></header>
    <div className="order-tabs" role="tablist" aria-label="Filter orders by status">{statuses.map((value) => <button key={value} type="button" role="tab" aria-selected={status === value} className={status === value ? "active" : ""} onClick={() => setStatus(value)}>{value === "ALL" ? "All" : statusLabel(value)}<span>{value === "ALL" ? orders.length : orders.filter((order) => order.status === value).length}</span></button>)}</div>
    <div className="order-filters"><label className="inventory-search"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m16 16 5 5"/></svg><span className="sr-only">Search orders</span><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search orders" /></label><div className="order-date-filters"><label>From<input aria-label="From date" type="date" value={from} max={to || undefined} onChange={(event) => setFrom(event.target.value)} /></label><label>To<input aria-label="To date" type="date" value={to} min={from || undefined} onChange={(event) => setTo(event.target.value)} /></label>{(from || to) && <button type="button" onClick={() => { setFrom(""); setTo(""); }}>Clear</button>}</div></div>
    {from && to && from > to && <p className="field-error form-error" role="alert">The end date must be on or after the start date.</p>}
    <div className="order-results"><span>{visible.length} {visible.length === 1 ? "order" : "orders"}</span><span>{canViewAllSales ? "All team members" : "My sales"}</span></div>
    {visible.length ? <div className="order-card-grid">{visible.map((order) => <Link className="order-card" href={`/orders/${order.id}`} key={order.id} aria-label={`View sale ${order.orderNo}, ${order.customerName}`}><div className="order-card-top"><strong>#{order.orderNo}</strong><span className={`status-badge status-${order.status.toLowerCase()}`}><span />{statusLabel(order.status)}</span></div><h2>{order.customerName}</h2><p className="order-card-date">{order.createdAt.toLocaleString("en-LK", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Colombo" })}</p><div className="order-card-items">{order.items.slice(0, 2).map((item) => <span key={item.itemId}>{item.quantity} × {item.name}</span>)}{order.items.length > 2 && <small>+ {order.items.length - 2} more items</small>}</div><div className="order-card-bottom"><div><small>{order.createdBy.name}</small><strong>{formatMoney(order.total, currencyCode)}</strong></div><span aria-hidden="true">↗</span></div></Link>)}</div> : <div className="inventory-empty"><div className="empty-state"><strong>No orders found</strong><p>{orders.length ? "No orders match these filters." : "Sales will appear here after checkout."}</p></div></div>}
  </div>;
}
