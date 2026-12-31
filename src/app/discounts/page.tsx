import { AppShell } from "@/components/business/app-shell";
import { DiscountsManager } from "@/features/discounts/discounts-manager";
import { requireOwner } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

export const instant = false;

export default async function DiscountsPage() {
  const user = await requireOwner();
  const [discounts, products, categories, offerCount] = await Promise.all([
    prisma.discount.findMany({
      where: { shopId: user.shopId },
      orderBy: [{ isActive: "desc" }, { startsAt: "desc" }, { name: "asc" }],
      select: { id: true, name: true, type: true, value: true, scope: true, targetIds: true, minOrderAmount: true, startsAt: true, endsAt: true, isActive: true },
    }),
    prisma.item.findMany({ where: { shopId: user.shopId, isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true, sku: true } }),
    prisma.category.findMany({ where: { shopId: user.shopId }, orderBy: { name: "asc" }, select: { id: true, name: true } }),
    prisma.offer.count({ where: { shopId: user.shopId } }),
  ]);
  const now = new Date();
  const withAvailability = discounts.map((discount) => ({
    ...discount,
    availability: !discount.isActive ? "inactive" as const : discount.startsAt > now ? "scheduled" as const : discount.endsAt < now ? "expired" as const : "active" as const,
  }));

  return <AppShell user={{ name: user.name, role: user.role, shopName: user.shop.name }} year={now.getFullYear()}><DiscountsManager discounts={withAvailability} currencyCode={user.shop.currencyCode} owner={user.role === "OWNER"} products={products} categories={categories} offerCount={offerCount} /></AppShell>;
}
