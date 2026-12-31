import Link from "next/link";
import { redirect } from "next/navigation";
import { AppShell } from "@/components/business/app-shell";
import { requireUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";

export const instant = false;

const allLinks = [
  { href: "/reports", title: "Reports", description: "Sales and business performance", icon: "M3 3v18h18M7 14l4-4 4 3 6-7" },
  { href: "/employees", title: "Employees", description: "Manage your team", icon: "M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM20 8v6M23 11h-6" },
  { href: "/categories", title: "Categories", description: "Organize your products", icon: "M20 13 11 22l-9-9V2h11l7 7a3 3 0 0 1 0 4zM7 7h.01" },
  { href: "/discounts", title: "Discounts", description: "Manage order discounts", icon: "M12 2 9.5 4.5 6 4l-.5 3.5L2 10l2 3-1 3.5 3.5 1L8 21l3-2 3 2 1.5-3.5 3.5-1-1-3.5 2-3-3.5-2.5L16 4.5l-3.5.5L12 2zM9 9h.01M15 15h.01M8 16l8-8" },
  { href: "/offers", title: "Offers", description: "Manage bundles and product offers", icon: "M20 12v8H4v-8M2 7h20v5H2zM12 7v13M12 7H7.5a2.5 2.5 0 1 1 2.5-2c0 1 2 2 2 2zM12 7h4.5a2.5 2.5 0 1 0-2.5-2c0 1-2 2-2 2z" },
  { href: "/profile", title: "My profile", description: "Your account and password", icon: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" },
  { href: "/settings", title: "Settings", description: "Shop workspace preferences", icon: "M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.7 2.9-.2-.1a1.7 1.7 0 0 0-1.9.1 1.7 1.7 0 0 0-.9 1.5v.2H9v-.2a1.7 1.7 0 0 0-.9-1.5 1.7 1.7 0 0 0-1.9-.1l-.2.1-1.7-2.9.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-.9H3v-3.4h.2a1.7 1.7 0 0 0 1.5-.9 1.7 1.7 0 0 0-.3-1.9l-.1-.1L6 5l.2.1a1.7 1.7 0 0 0 1.9-.1A1.7 1.7 0 0 0 9 3.5v-.2h6v.2a1.7 1.7 0 0 0 .9 1.5 1.7 1.7 0 0 0 1.9.1L18 5l1.7 2.9-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5.9h.2v3.4h-.2z" },
] as const;

function Icon({ path }: { path: string }) {
  return <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>;
}

export default async function MorePage() {
  const user = await requireUser();
  const links = user.role === "OWNER" ? allLinks : allLinks.filter((link) =>
    link.href === "/profile" ||
    (link.href === "/reports" && hasPermission(user, "reports.view")) ||
    (link.href === "/categories" && hasPermission(user, "categories.manage")),
  );
  if (user.role === "EMPLOYEE" && !links.some((link) => link.href !== "/profile")) redirect("/orders/new");
  return <AppShell user={{ name: user.name, role: user.role, shopName: user.shop.name }} year={new Date().getFullYear()}>
    <header className="page-header"><div><h1>More</h1><p>More tools to manage your business.</p></div></header>
    <nav className="more-list" aria-label="More workspace pages">{links.filter((link) => link.href !== "/employees" || user.role === "OWNER").map((link) => <Link href={link.href} key={link.href}><span className="more-icon"><Icon path={link.icon} /></span><div><strong>{link.title}</strong><p>{link.description}</p></div><span className="more-link-arrow" aria-hidden="true">↗</span></Link>)}</nav>
  </AppShell>;
}
