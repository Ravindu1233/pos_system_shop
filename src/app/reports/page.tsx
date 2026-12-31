import Link from "next/link";
import { OrderStatus } from "@prisma/client";
import { AppShell } from "@/components/business/app-shell";
import { requirePermission } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { prisma } from "@/lib/db/prisma";

export const instant = false;

type SearchParams = Promise<{ from?: string | string[]; to?: string | string[] }>;

function dateValue(value: string | string[] | undefined) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(`${value}T00:00:00+05:30`);
  const calendarDateIsValid = new Date(`${value}T00:00:00.000Z`).toISOString().slice(0, 10) === value;
  return Number.isNaN(date.getTime()) || !calendarDateIsValid ? null : date;
}

function isoDate(date: Date) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function money(amount: number, currencyCode: string) {
  const digits = new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).resolvedOptions().maximumFractionDigits ?? 2;
  return new Intl.NumberFormat("en-LK", { style: "currency", currency: currencyCode }).format(amount / 10 ** digits);
}

function Icon({ children }: { children: string }) {
  return <svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={children} /></svg>;
}

export default async function ReportsPage({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePermission("reports.view");
  const canViewCost = hasPermission(user, "inventory.viewCost");
  const params = await searchParams;
  const now = new Date();
  const colomboToday = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Colombo" }));
  const defaultTo = new Date(`${colomboToday.getFullYear()}-${String(colomboToday.getMonth() + 1).padStart(2, "0")}-${String(colomboToday.getDate()).padStart(2, "0")}T00:00:00+05:30`);
  const defaultFrom = new Date(defaultTo);
  defaultFrom.setUTCDate(defaultFrom.getUTCDate() - 29);
  let from = dateValue(params.from) ?? defaultFrom;
  let to = dateValue(params.to) ?? defaultTo;
  if (from > to) [from, to] = [defaultFrom, defaultTo];
  const maxEnd = new Date(to.getTime() + 86_400_000);
  const scope = { shopId: user.shopId };
  const orders = await prisma.order.findMany({
    where: {
      ...scope,
      status: OrderStatus.COMPLETED,
      createdAt: { gte: from, lt: maxEnd },
    },
    orderBy: { createdAt: "asc" },
    select: {
      id: true,
      total: true,
      discountAmount: true,
      offerDiscountAmount: true,
      createdAt: true,
      items: { select: { id: true, itemId: true, name: true, quantity: true, ...(canViewCost ? { costPrice: true } : {}), lineTotal: true } },
      returns: { select: { amount: true, items: { select: { orderItemId: true, quantity: true, refundAmount: true } } } },
    },
  });

  const revenue = orders.reduce((sum, order) => sum + order.total - order.returns.reduce((returned, entry) => returned + entry.amount, 0), 0);
  const unitsSold = orders.reduce((sum, order) => sum + order.items.reduce((qty, item) => qty + item.quantity, 0) - order.returns.reduce((returned, entry) => returned + entry.items.reduce((lineQty, line) => lineQty + line.quantity, 0), 0), 0);
  const cost = orders.reduce((sum, order) => sum + order.items.reduce((lineCost, item) => {
    const returned = order.returns.flatMap((entry) => entry.items).filter((line) => line.orderItemId === item.id).reduce((qty, line) => qty + line.quantity, 0);
    return lineCost + (item.costPrice ?? 0) * Math.max(0, item.quantity - returned);
  }, 0), 0);
  const grossProfit = canViewCost ? revenue - cost : null;
  const productTotals = new Map<string, { name: string; quantity: number; revenue: number; cost: number }>();
  for (const order of orders) {
    const lineSubtotal = order.items.reduce((sum, item) => sum + item.lineTotal, 0);
    const totalDiscount = order.discountAmount + order.offerDiscountAmount;
    const allocations = order.items.map((item, index) => {
      const exact = lineSubtotal ? totalDiscount * item.lineTotal / lineSubtotal : 0;
      return { index, amount: Math.floor(exact), remainder: exact - Math.floor(exact) };
    });
    const unallocated = totalDiscount - allocations.reduce((sum, allocation) => sum + allocation.amount, 0);
    for (const allocation of [...allocations].sort((a, b) => b.remainder - a.remainder || a.index - b.index).slice(0, Math.max(0, unallocated))) {
      const target = allocations[allocation.index];
      if (target) target.amount += 1;
    }
    for (const [index, item] of order.items.entries()) {
      const current = productTotals.get(item.itemId) ?? { name: item.name, quantity: 0, revenue: 0, cost: 0 };
      const returnedLines = order.returns.flatMap((entry) => entry.items).filter((line) => line.orderItemId === order.items[index].id);
      const returnedQty = returnedLines.reduce((sum, line) => sum + line.quantity, 0);
      const returnedRefund = returnedLines.reduce((sum, line) => sum + line.refundAmount, 0);
      current.quantity += item.quantity - returnedQty;
      current.revenue += item.lineTotal - allocations[index].amount - returnedRefund;
      current.cost += (item.costPrice ?? 0) * item.quantity;
      productTotals.set(item.itemId, current);
    }
  }
  const allProducts = [...productTotals.entries()].map(([id, product]) => {
    const { cost: productCost, ...publicValues } = product;
    return { id, ...publicValues, ...(canViewCost ? { profit: product.revenue - productCost } : {}) };
  });
  const productCount = allProducts.filter((product) => product.quantity > 0).length;
  const products = allProducts.sort((a, b) => b.quantity - a.quantity || b.revenue - a.revenue).slice(0, 8);

  const rangeDays = Math.floor((to.getTime() - from.getTime()) / 86_400_000) + 1;
  const bucketSize = rangeDays > 62 ? 7 : 1;
  const bucketCount = Math.ceil(rangeDays / bucketSize);
  const buckets = Array.from({ length: bucketCount }, (_, index) => {
    const start = new Date(from.getTime() + index * bucketSize * 86_400_000);
    const end = new Date(start.getTime() + bucketSize * 86_400_000);
    const bucketOrders = orders.filter((order) => order.createdAt >= start && order.createdAt < end);
    return {
      label: rangeDays > 62 ? start.toLocaleDateString("en-LK", { day: "numeric", month: "short", timeZone: "Asia/Colombo" }) : start.toLocaleDateString("en-LK", { day: "numeric", month: "short", timeZone: "Asia/Colombo" }),
      date: start.toLocaleDateString("en-LK", { dateStyle: "medium", timeZone: "Asia/Colombo" }),
      revenue: bucketOrders.reduce((sum, order) => sum + order.total - order.returns.reduce((returned, entry) => returned + entry.amount, 0), 0),
      sales: bucketOrders.length,
    };
  });
  const maxBucket = Math.max(...buckets.map((bucket) => bucket.revenue), 1);
  const axisMagnitude = 10 ** Math.floor(Math.log10(Math.max(1, maxBucket / 4)));
  const axisStep = Math.ceil(maxBucket / 4 / axisMagnitude) * axisMagnitude;
  const axisMax = axisStep * 4;
  const axisTicks = Array.from({ length: 5 }, (_, index) => axisMax - index * axisStep);
  const todayKey = isoDate(defaultTo);
  const last7Start = isoDate(new Date(defaultTo.getTime() - 6 * 86_400_000));
  const last30Start = isoDate(new Date(defaultTo.getTime() - 29 * 86_400_000));
  const monthStart = `${todayKey.slice(0, 7)}-01`;
  const currentFrom = isoDate(from);
  const currentTo = isoDate(to);
  const quickRanges = [
    { label: "Today", from: todayKey, to: todayKey },
    { label: "Last 7 days", from: last7Start, to: todayKey },
    { label: "Last 30 days", from: last30Start, to: todayKey },
    { label: "This month", from: monthStart, to: todayKey },
  ];
  const desktopLabelEvery = Math.max(1, Math.ceil(bucketCount / 10));
  const mobileLabelEvery = Math.max(1, Math.ceil(bucketCount / 5));

  return <AppShell user={{ name: user.name, role: user.role, shopName: user.shop.name }} year={now.getFullYear()}>
    <header className="page-header"><div><h1>Reports</h1><p>Sales and product performance for your shop.</p></div></header>
    <form className="report-filters panel" method="get"><div><label htmlFor="report-from">From</label><input id="report-from" type="date" name="from" defaultValue={isoDate(from)} max={isoDate(to)} /></div><div><label htmlFor="report-to">To</label><input id="report-to" type="date" name="to" defaultValue={isoDate(to)} min={isoDate(from)} max={isoDate(defaultTo)} /></div><button className="button-primary" type="submit">Apply dates</button><div className="report-quick-ranges" aria-label="Quick date ranges">{quickRanges.map((range) => { const active = currentFrom === range.from && currentTo === range.to; return <Link key={range.label} className={`button-outline ${active ? "active" : ""}`} href={`/reports?from=${range.from}&to=${range.to}`} aria-current={active ? "page" : undefined}>{range.label}</Link>; })}</div></form>
    <p className="report-period">{from.toLocaleDateString("en-LK", { dateStyle: "medium", timeZone: "Asia/Colombo" })} – {to.toLocaleDateString("en-LK", { dateStyle: "medium", timeZone: "Asia/Colombo" })} · All shop sales</p>
    <section className="stats-grid report-stats"><article className="stat-card"><div className="stat-top"><span>Sales revenue</span><span className="stat-icon tone-blue"><Icon>M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6</Icon></span></div><strong>{money(revenue, user.shop.currencyCode)}</strong><div className="stat-detail">From completed sales</div></article><article className="stat-card"><div className="stat-top"><span>Sales completed</span><span className="stat-icon tone-green"><Icon>M5 8h14l1 13H4L5 8zM9 8V6a3 3 0 0 1 6 0v2</Icon></span></div><strong>{orders.length}</strong><div className="stat-detail">For this date range</div></article><article className="stat-card"><div className="stat-top"><span>Units sold</span><span className="stat-icon tone-violet"><Icon>m12 3 9 5-9 5-9-5 9-5zM3 8v9l9 5 9-5V8M12 13v9</Icon></span></div><strong>{unitsSold.toLocaleString()}</strong><div className="stat-detail">Across {productCount} products</div></article>{canViewCost && grossProfit !== null && <article className="stat-card"><div className="stat-top"><span>Estimated gross profit</span><span className="stat-icon tone-amber"><Icon>M3 3v18h18M7 14l4-4 4 3 6-7</Icon></span></div><strong>{money(grossProfit, user.shop.currencyCode)}</strong><div className="stat-detail">Revenue less recorded item cost</div></article>}</section>
    <section className="report-grid"><article className="panel report-chart-panel"><div className="panel-heading"><div><h2>Sales over time</h2><p>{bucketSize === 1 ? "Daily revenue" : "Weekly revenue"} during the selected period</p></div></div>{buckets.some((bucket) => bucket.revenue > 0) ? <div className="report-chart-layout"><div className="report-y-axis" aria-label="Revenue axis in LKR">{axisTicks.map((tick, index) => <small key={index}>{money(tick, user.shop.currencyCode)}</small>)}</div><div className="report-bars">{buckets.map((bucket, index) => { const tooltip = `${bucket.date}: ${money(bucket.revenue, user.shop.currencyCode)} revenue, ${bucket.sales} ${bucket.sales === 1 ? "sale" : "sales"}`; const desktopLabel = bucketCount <= 14 || index % desktopLabelEvery === 0 || index === bucketCount - 1; const mobileLabel = bucketCount <= 6 || index % mobileLabelEvery === 0 || index === bucketCount - 1; return <button type="button" className="report-bar-column" key={`${bucket.label}-${index}`} title={tooltip} aria-label={tooltip}><span className="report-bar-track"><span style={{ height: `${bucket.revenue ? Math.max(2, bucket.revenue / axisMax * 100) : 0}%` }} /></span><small className={desktopLabel ? "report-date-desktop" : "report-date-desktop hidden"}>{bucket.label}</small><small className={mobileLabel ? "report-date-mobile" : "report-date-mobile hidden"}>{bucket.label}</small></button>; })}</div></div> : <div className="dashboard-empty report-empty">No completed sales in this date range.</div>}</article>
      <article className="panel report-products-panel"><div className="panel-heading"><div><h2>Best selling products</h2><p>Ranked by units sold</p></div></div>{products.length ? <div className="report-product-list">{products.map((product, index) => <div className="report-product-row" key={product.id}><span className="report-rank">{index + 1}</span><div><strong>{product.name}</strong><small>{product.quantity} units{product.profit === undefined ? "" : ` · ${money(product.profit, user.shop.currencyCode)} estimated profit`}</small></div><b>{money(product.revenue, user.shop.currencyCode)}</b></div>)}</div> : <div className="dashboard-empty">Product results will appear after a sale.</div>}</article></section>
  </AppShell>;
}
