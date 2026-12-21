import { AppShell } from "@/components/business/app-shell";
import { EmployeesManager } from "@/features/employees/employees-manager";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import Link from "next/link";

export const instant = false;

export default async function EmployeesPage() {
  const user = await requireUser();
  if (user.role !== "OWNER") {
    return <AppShell user={{ name: user.name, role: user.role, shopName: user.shop.name }} year={new Date().getFullYear()}><div className="access-restricted"><div className="empty-state"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11zM9 12l2 2 4-4" /></svg><h2>Owner access required</h2><p>Your employee account cannot view the shop team list.</p></div><Link className="button-primary" href="/orders">Go to orders</Link><Link className="button-outline" href="/profile">View my profile</Link></div></AppShell>;
  }
  const employees = await prisma.user.findMany({
    where: { shopId: user.shopId, role: "EMPLOYEE" },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    select: { id: true, name: true, email: true, phone: true, isActive: true, createdAt: true },
  });

  return <AppShell user={{ name: user.name, role: user.role, shopName: user.shop.name }} year={new Date().getFullYear()}><EmployeesManager employees={employees} owner /></AppShell>;
}
