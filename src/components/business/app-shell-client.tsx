"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { logout } from "@/app/login/actions";
import { useTheme } from "./theme-provider";
import { hasPermission } from "@/lib/auth/permissions";

type WorkspaceUser = { name: string; role: "OWNER" | "EMPLOYEE"; shopName: string; permissions: string[] };

function Icon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    dashboard: "M3 3h7v7H3zM14 3h7v7h-7zM14 14h7v7h-7zM3 14h7v7H3z",
    orders: "M5 8h14l1 13H4L5 8zM9 8V6a3 3 0 0 1 6 0v2",
    inventory: "m12 3 9 5-9 5-9-5 9-5zM3 8v9l9 5 9-5V8M12 13v9",
    reports: "M3 3v18h18M7 14l4-4 4 3 6-7",
    employees: "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM20 8v6M23 11h-6",
    categories: "M20 13 11 22l-9-9V2h11l7 7a3 3 0 0 1 0 4zM7 7h.01",
    discounts: "M12 2 9.5 4.5 6 4l-.5 3.5L2 10l2 3-1 3.5 3.5 1L8 21l3-2 3 2 1.5-3.5 3.5-1-1-3.5 2-3-3.5-2.5L16 4.5l-3.5.5L12 2zM9 9h.01M15 15h.01M8 16l8-8",
    offers: "M20 12v8H4v-8M2 7h20v5H2zM12 7v13M12 7H7.5a2.5 2.5 0 1 1 2.5-2c0 1 2 2 2 2zM12 7h4.5a2.5 2.5 0 1 0-2.5-2c0 1-2 2-2 2z",
    profile: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z",
    settings: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.7 2.9-.2-.1a1.7 1.7 0 0 0-1.9.1 1.7 1.7 0 0 0-.9 1.5v.2H9v-.2a1.7 1.7 0 0 0-.9-1.5 1.7 1.7 0 0 0-1.9-.1l-.2.1-1.7-2.9.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-.9H3v-3.4h.2a1.7 1.7 0 0 0 1.5-.9 1.7 1.7 0 0 0-.3-1.9l-.1-.1L6 5l.2.1a1.7 1.7 0 0 0 1.9-.1A1.7 1.7 0 0 0 9 3.5v-.2h6v.2a1.7 1.7 0 0 0 .9 1.5 1.7 1.7 0 0 0 1.9.1L18 5l1.7 2.9-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5.9h.2v3.4h-.2a1.7 1.7 0 0 0-1.4.8z",
    plus: "M12 5v14M5 12h14",
    collapse: "M4 4h16v16H4zM9 4v16M14 9l-3 3 3 3",
    moon: "M20.9 13A9 9 0 0 1 11 3.1 9 9 0 1 0 20.9 13z",
    sun: "M12 3v2M12 19v2M5.64 5.64l1.42 1.42m9.88 9.88 1.42 1.42M3 12h2m14 0h2M5.64 18.36l1.42-1.42m9.88-9.88 1.42-1.42M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0z",
    chevron: "m7 10 5 5 5-5",
    more: "M4 6h16M4 12h16M4 18h16",
  };
  return <svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name] ?? paths.dashboard} /></svg>;
}

const mainNav = [
  { href: "/", label: "Dashboard", icon: "dashboard" },
  { href: "/orders", label: "Orders", icon: "orders" },
  { href: "/inventory", label: "Inventory", icon: "inventory" },
  { href: "/reports", label: "Reports", icon: "reports" },
];
const extraNav = [
  { href: "/employees", label: "Employees", icon: "employees" },
  { href: "/categories", label: "Categories", icon: "categories" },
  { href: "/discounts", label: "Discounts & Offers", icon: "discounts" },
];

export function AppShellClient({ children, user, year, orderCreate = false, breadcrumb }: { children: ReactNode; user: WorkspaceUser; year: number; orderCreate?: boolean; breadcrumb?: { parent: string; current: string } }) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const { theme, toggleTheme, isSaving, saveError } = useTheme();
  const isOwner = user.role === "OWNER";
  const canViewReports = hasPermission(user, "reports.view");
  const canManageCategories = hasPermission(user, "categories.manage");
  const visibleMainNav = isOwner ? mainNav : mainNav.filter((item) => item.href !== "/" && (item.href !== "/reports" || canViewReports));
  const employeeMoreNav = [
    ...(canViewReports ? [mainNav[3]] : []),
    ...(canManageCategories ? [extraNav[1]] : []),
  ];
  const visibleBottomNav = isOwner
    ? [...mainNav.slice(0, 3), { href: "/more", label: "More", icon: "more" }]
    : [mainNav[1], mainNav[2], { href: "/profile", label: "Profile", icon: "profile" }, ...(employeeMoreNav.length ? [{ href: "/more", label: "More", icon: "more" }] : [])];
  const initials = user.name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const active = (href: string) => href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`) || (href === "/discounts" && pathname === "/offers");
  const mobileMoreActive = ["/more", "/reports", "/employees", "/categories", "/discounts", "/offers", "/profile", "/settings"].some(active);

  return (
    <div className={`app-shell ${collapsed ? "sidebar-collapsed" : ""} ${orderCreate ? "order-create-shell" : ""}`}>
      <aside className="desktop-sidebar">
        <Link href="/" className="brand"><span className="brand-mark"><Icon name="reports" /></span><span className="brand-word">Business<br />Manager</span></Link>
        <div className="workspace"><span className="workspace-avatar">BM</span><div><strong>{user.shopName}</strong><small>Business workspace</small></div><Icon name="chevron" /></div>
        <div className="nav-label">WORKSPACE</div>
        <nav aria-label="Main navigation">{visibleMainNav.map((item) => <Link key={item.href} href={item.href} className={`side-link ${active(item.href) ? "active" : ""}`}><Icon name={item.icon} /><span>{item.label}</span></Link>)}</nav>
        {(isOwner || canManageCategories) && <><div className="nav-label management-label">MANAGEMENT</div><nav aria-label="Management navigation">{(isOwner ? extraNav : [extraNav[1]]).map((item) => <Link key={item.href} href={item.href} className={`side-link ${active(item.href) ? "active" : ""}`}><Icon name={item.icon} /><span>{item.label}</span></Link>)}</nav></>}
        <div className="sidebar-footer">
          <Link href="/profile" className={`side-link ${active("/profile") ? "active" : ""}`}><Icon name="profile" /><span>My profile</span></Link>
          {isOwner && <Link href="/settings" className={`side-link ${active("/settings") ? "active" : ""}`}><Icon name="settings" /><span>Settings</span></Link>}
          <button className="collapse-button" onClick={() => setCollapsed(!collapsed)}><Icon name="collapse" /><span>{collapsed ? "Expand sidebar" : "Collapse sidebar"}</span></button>
          <div className="sidebar-account"><span className="user-avatar">{initials}</span><div><strong>{user.name}</strong><small>{user.role === "OWNER" ? "Owner" : "Employee"}</small></div><span className="online-dot" /><form action={logout}><button className="shell-signout" type="submit" aria-label="Sign out" title="Sign out">↪</button></form></div>
        </div>
      </aside>
      <div className="main-area">
        <header className="topbar"><Link href="/" className="mobile-brand"><span className="brand-mark"><Icon name="reports" /></span><strong>Business Manager</strong></Link><div className="desktop-breadcrumb">{breadcrumb ? <><Link href="/orders">{breadcrumb.parent}</Link><span>/</span><strong>{breadcrumb.current}</strong></> : <>Workspace <span>/</span><strong>{pathname === "/" ? "Dashboard" : pathname.slice(1).replace(/^./, (letter) => letter.toUpperCase())}</strong></>}</div><div className="topbar-actions"><span className="demo-label"><span />{user.shopName}</span><button type="button" className="theme-button" onClick={toggleTheme} disabled={isSaving} aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"} title={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}><Icon name={theme === "light" ? "moon" : "sun"} /></button>{saveError && <span className="theme-save-error" role="alert">{saveError}</span>}<span className="user-avatar top-avatar">{initials}</span></div></header>
        <main>{children}</main>
        <footer className="page-footer"><span>© {year} {user.shopName}</span><span>A little clarity. A better business. ↗</span></footer>
      </div>
      {pathname !== "/" && pathname !== "/orders" && pathname !== "/inventory" && pathname !== "/reports" && pathname !== "/employees" && pathname !== "/categories" && pathname !== "/discounts" && pathname !== "/offers" && pathname !== "/profile" && pathname !== "/settings" && <Link className="floating-new" href="/orders/new" aria-label="New order"><Icon name="plus" /></Link>}
      <nav className="bottom-nav" aria-label="Mobile navigation">{visibleBottomNav.map((item) => <Link key={item.href} href={item.href} className={(item.href === "/more" ? mobileMoreActive : active(item.href)) ? "active" : ""}><Icon name={item.icon} /><span>{item.label}</span></Link>)}</nav>
    </div>
  );
}
