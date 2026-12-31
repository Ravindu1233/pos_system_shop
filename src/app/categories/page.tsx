import { AppShell } from "@/components/business/app-shell";
import { CategoriesManager } from "@/features/inventory/categories-manager";
import { requirePermission } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

export const instant = false;

export default async function CategoriesPage() {
  const user = await requirePermission("categories.manage");
  const categories = await prisma.category.findMany({
    where: { shopId: user.shopId },
    orderBy: { name: "asc" },
    select: { id: true, name: true, _count: { select: { items: { where: { isActive: true } } } } },
  });

  return <AppShell user={{ name: user.name, role: user.role, shopName: user.shop.name }} year={new Date().getFullYear()}><CategoriesManager categories={categories} owner /></AppShell>;
}
