import { AppShell } from "@/components/business/app-shell";
import { EmployeesManager } from "@/features/employees/employees-manager";
import { requireOwner } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

export const instant = false;

export default async function EmployeesPage() {
  const user = await requireOwner();
  const employees = await prisma.user.findMany({
    where: { shopId: user.shopId, role: "EMPLOYEE" },
    orderBy: [{ isActive: "desc" }, { name: "asc" }],
    select: { id: true, name: true, email: true, phone: true, address: true, isActive: true, permissions: true, createdAt: true },
  });

  return <AppShell user={{ name: user.name, role: user.role, shopName: user.shop.name }} year={new Date().getFullYear()}><EmployeesManager employees={employees} owner /></AppShell>;
}
