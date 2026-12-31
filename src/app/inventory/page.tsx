import { AppShell } from "@/components/business/app-shell";
import { InventoryBrowser } from "@/features/inventory/inventory-browser";
import { requireUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { prisma } from "@/lib/db/prisma";

export const instant = false;

export default async function InventoryPage({ searchParams }: PageProps<"/inventory">) {
  const user = await requireUser();
  const [params, items, categories] = await Promise.all([
    searchParams,
    prisma.item.findMany({
      where: { shopId: user.shopId, isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        sku: true,
        barcode: true,
        price: true,
        ...(hasPermission(user, "inventory.viewCost") ? { costPrice: true } : {}),
        stock: true,
        reorderLevel: true,
        unit: true,
        category: { select: { id: true, name: true } },
      },
    }),
    prisma.category.findMany({
      where: { shopId: user.shopId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  const requestedCategory = typeof params.category === "string" ? params.category : "";
  const initialCategoryId = categories.some((category) => category.id === requestedCategory) ? requestedCategory : "all";

  return (
    <AppShell user={{ name: user.name, role: user.role, shopName: user.shop.name }} year={new Date().getFullYear()}>
      <InventoryBrowser
        items={items}
        categories={categories}
        initialCategoryId={initialCategoryId}
        currencyCode={user.shop.currencyCode}
        owner={user.role === "OWNER"}
        permissions={user.permissions}
      />
    </AppShell>
  );
}
