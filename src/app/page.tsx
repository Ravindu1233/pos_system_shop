import Link from "next/link";
import { OrderStatus } from "@prisma/client";
import { AppShell } from "@/components/business/app-shell";
import { PeriodFilter } from "@/features/dashboard/period-filter";
import { requireOwner } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

export const instant = false;

function Icon({ children }: { children: string }) {
  return <svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={children} /></svg>;
}

function money(amount: number, currencyCode: string) {
  const digits = new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).resolvedOptions().maximumFractionDigits ?? 2;
  return new Intl.NumberFormat("en-LK", { style: "currency", currency: currencyCode }).format(amount / 10 ** digits);
}

function statusLabel(status: string) {
  if (status === "COMPLETED" || status === "APPROVED") return "Completed";
  return status.charAt(0) + status.slice(1).toLowerCase();
}

export default async function Home({ searchParams }: PageProps<"/">) {
  const user = await requireOwner();
  const { period: requestedPeriod } = await searchParams;
  const period = requestedPeriod === "7" ? 7 : 30;
  const now = new Date();
  const colomboNow = new Date(now.toLocaleString("en-US", { timeZone: "Asia/Colombo" }));
  const todayStart = new Date(`${colomboNow.getFullYear()}-${String(colomboNow.getMonth() + 1).padStart(2, "0")}-${String(colomboNow.getDate()).padStart(2, "0")}T00:00:00+05:30`);
  const periodStart = new Date(todayStart.getTime() - (period - 1) * 86_400_000);
  const scope = { shopId: user.shopId };
  const saleStatuses: OrderStatus[] = [OrderStatus.COMPLETED, OrderStatus.APPROVED];

  const [totalOrders, statusGroups, sales, itemCount, categoryCount, lowStockItems, recentOrders] = await Promise.all([
    prisma.order.count({ where: { ...scope, status: { in: [OrderStatus.COMPLETED, OrderStatus.CANCELLED, OrderStatus.VOIDED] }, createdAt: { gte: periodStart, lte: now } } }),
    prisma.order.groupBy({ by: ["status"], where: { ...scope, status: { in: [OrderStatus.COMPLETED, OrderStatus.CANCELLED, OrderStatus.VOIDED] }, createdAt: { gte: periodStart, lte: now } }, _count: { _all: true } }),
    prisma.order.findMany({
      where: { ...scope, status: { in: saleStatuses }, createdAt: { gte: periodStart, lte: now } },
      select: { total: true, createdAt: true, returns: { select: { amount: true } } },
    }),
    prisma.item.count({ where: { shopId: user.shopId, isActive: true } }),
    prisma.category.count({ where: { shopId: user.shopId } }),
    prisma.item.findMany({
      where: { shopId: user.shopId, isActive: true, stock: { lte: prisma.item.fields.reorderLevel } },
      orderBy: [{ stock: "asc" }, { name: "asc" }],
      take: 5,
      select: { id: true, name: true, sku: true, stock: true, unit: true },
    }),
    prisma.order.findMany({
      where: { ...scope, status: { in: [OrderStatus.COMPLETED, OrderStatus.CANCELLED, OrderStatus.VOIDED] } },
      orderBy: { createdAt: "desc" },
      take: 5,
      select: { id: true, orderNo: true, customerName: true, total: true, status: true, createdAt: true },
    }),
  ]);

  const counts = new Map(statusGroups.map((group) => [group.status, group._count._all]));
  const completedCount = (counts.get(OrderStatus.COMPLETED) ?? 0) + (counts.get(OrderStatus.APPROVED) ?? 0);
  const cancelledCount = (counts.get(OrderStatus.CANCELLED) ?? 0) + (counts.get(OrderStatus.VOIDED) ?? 0);
  const revenue = sales.reduce((sum, order) => sum + order.total - order.returns.reduce((returned, entry) => returned + entry.amount, 0), 0);
  const todaysSales = sales.filter((sale) => sale.createdAt >= todayStart && sale.createdAt <= now);
  const todayRevenue = todaysSales.reduce((sum, order) => sum + order.total - order.returns.reduce((returned, entry) => returned + entry.amount, 0), 0);
  const dailyRevenue = Array.from({ length: period }, (_, index) => {
    const day = new Date(periodStart.getTime() + index * 86_400_000);
    return sales.filter((sale) => sale.createdAt >= day && sale.createdAt < new Date(day.getTime() + 86_400_000)).reduce((sum, sale) => sum + sale.total - sale.returns.reduce((returned, entry) => returned + entry.amount, 0), 0);
  });
  const maxRevenue = Math.max(...dailyRevenue, 1);
  const roughAxisStep = maxRevenue / 4;
  const axisMagnitude = 10 ** Math.floor(Math.log10(Math.max(1, roughAxisStep)));
  const normalizedAxisStep = roughAxisStep / axisMagnitude;
  const axisStep = Math.max(1, (normalizedAxisStep <= 1 ? 1 : normalizedAxisStep <= 2 ? 2 : normalizedAxisStep <= 5 ? 5 : 10) * axisMagnitude);
  const axisMaximum = axisStep * 4;
  const revenueTicks = Array.from({ length: 5 }, (_, index) => axisMaximum - index * axisStep);
  const dailySalesCounts = dailyRevenue.map((_, index) => {
    const day = new Date(periodStart.getTime() + index * 86_400_000);
    return sales.filter((sale) => sale.createdAt >= day && sale.createdAt < new Date(day.getTime() + 86_400_000)).length;
  });
  const dateIndices = Array.from({ length: 6 }, (_, index) => Math.round(index * (period - 1) / 5));
  const dateLabels = [...new Set(dateIndices)].map((dayIndex) => {
    const date = new Date(periodStart.getTime() + dayIndex * 86_400_000);
    return date.toLocaleDateString("en-LK", { day: "numeric", month: "short", timeZone: "Asia/Colombo" });
  });
  const statusRows = [
    { label: "Completed", count: completedCount, style: "approved" },
    { label: "Cancelled / voided", count: cancelledCount, style: "cancelled" },
  ].filter((row) => row.count > 0);

  return (
    <AppShell user={{ name: user.name, role: user.role, shopName: user.shop.name }} year={now.getFullYear()}>
      <header className="page-header"><div><h1>Business at a glance</h1><p>Welcome back, {user.name.split(" ")[0]}. Here&apos;s how your business is doing.</p></div><Link className="button-primary" href="/orders/new"><Icon> M12 5v14M5 12h14 </Icon> New sale</Link></header>
      <div className="overview-toolbar"><div className="overview-label"><span className="online-dot" /> Your business overview</div><PeriodFilter value={String(period) as "7" | "30"} /></div>
      <section className="stats-grid dashboard-stats-grid">
        <article className="stat-card"><div className="stat-top"><span>Total revenue</span><span className="stat-icon tone-blue"><Icon> M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6 </Icon></span></div><strong>{money(revenue, user.shop.currencyCode)}</strong><div className="stat-detail">Completed sales · last {period} days</div></article>
        <article className="stat-card"><div className="stat-top"><span>Total orders</span><span className="stat-icon tone-green"><Icon> M5 8h14l1 13H4L5 8zM9 8V6a3 3 0 0 1 6 0v2 </Icon></span></div><strong>{totalOrders}</strong><div className="stat-detail">Over the last {period} days</div></article>
        <article className="stat-card"><div className="stat-top"><span>Inventory items</span><span className="stat-icon tone-violet"><Icon> m12 3 9 5-9 5-9-5 9-5zM3 8v9l9 5 9-5V8M12 13v9 </Icon></span></div><strong>{itemCount.toLocaleString()}</strong><div className="stat-detail">Across {categoryCount} categories</div></article>
        <article className="stat-card"><div className="stat-top"><span>Today&apos;s sales</span><span className="stat-icon tone-amber"><Icon>M3 3v18h18M7 14h3v4H7zM13 9h3v9h-3z</Icon></span></div><strong>{money(todayRevenue, user.shop.currencyCode)}</strong><div className="stat-detail">{todaysSales.length} {todaysSales.length === 1 ? "sale" : "sales"} today</div></article>
      </section>
      <section className="analytics-grid">
        <article className="panel"><div className="panel-heading"><div><h2>Revenue overview</h2><p>Completed sales over the last {period} days</p></div><span className="chart-legend"><i /> Revenue</span></div><div className="revenue-summary"><strong>{money(revenue, user.shop.currencyCode)}</strong><span>Sales received in this period</span></div><div className="dashboard-chart"><div className="dashboard-y-axis">{revenueTicks.map((tick, index) => <small key={index} title={money(tick, user.shop.currencyCode)}>{money(tick, user.shop.currencyCode)}</small>)}</div><div className="dashboard-bars">{dailyRevenue.map((amount, index) => { const date = new Date(periodStart.getTime() + index * 86_400_000); const dateLabel = date.toLocaleDateString("en-LK", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Colombo" }); const count = dailySalesCounts[index] ?? 0; const tooltip = `${dateLabel}: ${money(amount, user.shop.currencyCode)} revenue, ${count} ${count === 1 ? "sale" : "sales"}`; return <button key={`${dateLabel}-${index}`} type="button" className="dashboard-bar-column" title={tooltip} aria-label={tooltip}><span className="dashboard-bar-track"><span style={{ height: `${amount ? Math.max(2, amount / axisMaximum * 100) : 0}%` }} /></span></button>; })}</div></div><div className="chart-dates">{dateLabels.map((label, index) => <span key={`${label}-${index}`}>{label}</span>)}</div></article>
        <article className="panel"><div className="panel-heading"><div><h2>Order status</h2><p>A quick look at your orders</p></div></div><div className="status-total"><strong>{totalOrders}</strong><span>Total orders</span></div><div className="status-stack">{statusRows.map((row) => <i key={row.label} className={row.style} style={{ flex: row.count }} />)}</div><div className="status-list">{statusRows.map((row) => <div key={row.label}><i className={row.style} />{row.label}<strong>{row.count}</strong><small>{totalOrders ? Math.round(row.count / totalOrders * 100) : 0}%</small></div>)}</div><Link className="text-link" href="/orders">View all orders ↗</Link></article>
      </section>
      <section className="lower-grid">
        <article className="panel"><div className="panel-heading"><div><h2>Recent sales</h2><p>Latest activity at your shop</p></div><Link className="text-link" href="/orders">View all ↗</Link></div>{recentOrders.length ? <div className="table-scroll"><table><thead><tr><th>SALE / CUSTOMER</th><th>DATE</th><th>AMOUNT</th><th>STATUS</th></tr></thead><tbody>{recentOrders.map((order) => <tr key={order.id}><td><Link className="order-number" href={`/orders/${order.id}`}>#{order.orderNo}</Link><span className="customer-name">{order.customerName}</span></td><td>{order.createdAt.toLocaleDateString("en-LK", { day: "2-digit", month: "short", timeZone: "Asia/Colombo" })}</td><td className="order-amount">{money(order.total, user.shop.currencyCode)}</td><td><span className={`status-badge status-${order.status.toLowerCase()}`}><span />{statusLabel(order.status)}</span></td></tr>)}</tbody></table></div> : <div className="dashboard-empty">Sales will appear here after the first checkout.</div>}</article>
        <article className="panel"><div className="panel-heading"><div><h2>Low stock alerts <span className="count-badge">{lowStockItems.length}</span></h2><p>Products at or below their reorder level</p></div></div>{lowStockItems.length ? <div className="stock-list">{lowStockItems.map((item) => <div className="stock-row" key={item.id}><span className="item-image"><Icon>m12 3 9 5-9 5-9-5 9-5zM3 8v9l9 5 9-5V8M12 13v9</Icon></span><div><strong>{item.name}</strong><small>{item.sku}</small></div><span className="stock-quantity">{item.stock} {item.unit}</span></div>)}</div> : <div className="dashboard-empty">No products need restocking.</div>}<Link className="text-link" href="/inventory">Manage inventory ↗</Link></article>
      </section>
    </AppShell>
  );
}
