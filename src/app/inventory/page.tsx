import { AppShell } from "@/components/business/app-shell";
import { InventoryBrowser } from "@/features/inventory/inventory-browser";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

export const instant = false;

export default async function InventoryPage() {
  const user = await requireUser();
  const [items, categories] = await Promise.all([
    prisma.item.findMany({
      where: { shopId: user.shopId, isActive: true },
      orderBy: { name: "asc" },
      include: { category: { select: { id: true, name: true } } },
    }),
    prisma.category.findMany({
      where: { shopId: user.shopId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  return (
    <AppShell user={{ name: user.name, role: user.role, shopName: user.shop.name }} year={new Date().getFullYear()}>
      <InventoryBrowser
        items={items}
        categories={categories}
        currencyCode={user.shop.currencyCode}
        owner={user.role === "OWNER"}
      />
    </AppShell>
  );
}
