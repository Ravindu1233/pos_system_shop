import { notFound } from "next/navigation";
import { AppShell } from "@/components/business/app-shell";
import { InventoryItemDetail } from "@/features/inventory/item-detail";
import { requireUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { prisma } from "@/lib/db/prisma";

export const instant = false;

export default async function InventoryItemPage({ params }: PageProps<"/inventory/[itemId]">) {
  const { itemId } = await params;
  const user = await requireUser();
  const item = await prisma.item.findFirst({
    where: { id: itemId, shopId: user.shopId, isActive: true },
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
      category: { select: { name: true } },
    },
  });
  if (!item) notFound();
  const movements = await prisma.stockMovement.findMany({
    where: { itemId, shopId: user.shopId },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: { user: { select: { name: true } }, order: { select: { orderNo: true } } },
  });
  return <AppShell user={{ name: user.name, role: user.role, shopName: user.shop.name }} year={new Date().getFullYear()}><InventoryItemDetail item={item} movements={movements} currencyCode={user.shop.currencyCode} owner={user.role === "OWNER" || hasPermission(user, "inventory.edit") || hasPermission(user, "inventory.add") || hasPermission(user, "inventory.delete")} canViewCost={hasPermission(user, "inventory.viewCost")} /></AppShell>;
}
