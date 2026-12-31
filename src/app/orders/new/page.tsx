import { AppShell } from "@/components/business/app-shell";
import { Checkout } from "@/features/orders/checkout";
import { requireUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";
import { prisma } from "@/lib/db/prisma";

export const instant = false;

export default async function NewSalePage() {
  const user = await requireUser();
  const [items, categories] = await Promise.all([
    prisma.item.findMany({
      where: { shopId: user.shopId, isActive: true },
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        sku: true,
        barcode: true,
        price: true,
        stock: true,
        unit: true,
        imageUrl: true,
        category: { select: { id: true, name: true } },
      },
    }),
    prisma.category.findMany({
      where: { shopId: user.shopId },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);
  const discounts = await prisma.discount.findMany({
    where: {
      shopId: user.shopId,
      isActive: true,
      startsAt: { lte: new Date() },
      endsAt: { gte: new Date() },
    },
    orderBy: { name: "asc" },
    select: { id: true, name: true, type: true, value: true, scope: true, targetIds: true, minOrderAmount: true },
  });
  const offers = await prisma.offer.findMany({
    where: { shopId: user.shopId, isActive: true, startsAt: { lte: new Date() }, endsAt: { gte: new Date() } },
    orderBy: { name: "asc" },
    select: { id: true, name: true, type: true, buyQty: true, freeQty: true, bundlePrice: true, itemIds: true },
  });

  return (
    <AppShell user={{ name: user.name, role: user.role, shopName: user.shop.name }} year={new Date().getFullYear()} orderCreate>
      <Checkout items={items} categories={categories} discounts={discounts} offers={offers} currencyCode={user.shop.currencyCode} taxEnabled={user.shop.taxEnabled} taxRateBps={user.shop.taxRateBps} canApplyCustomDiscount={hasPermission(user, "sales.customDiscount")} />
    </AppShell>
  );
}
