import { AppShell } from "@/components/business/app-shell";
import { OffersManager } from "@/features/offers/offers-manager";
import { requireOwner } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

export const instant = false;

export default async function OffersPage() {
  const user = await requireOwner();
  const [offers, products, discountCount] = await Promise.all([
    prisma.offer.findMany({ where: { shopId: user.shopId }, orderBy: [{ isActive: "desc" }, { startsAt: "desc" }, { name: "asc" }] }),
    prisma.item.findMany({ where: { shopId: user.shopId, isActive: true }, orderBy: { name: "asc" }, select: { id: true, name: true, sku: true, price: true } }),
    prisma.discount.count({ where: { shopId: user.shopId } }),
  ]);
  const now = new Date();
  const withAvailability = offers.map((offer) => ({ ...offer, availability: !offer.isActive ? "inactive" as const : offer.startsAt > now ? "scheduled" as const : offer.endsAt < now ? "expired" as const : "active" as const }));
  return <AppShell user={{ name: user.name, role: user.role, shopName: user.shop.name }} year={now.getFullYear()}><OffersManager offers={withAvailability} products={products} currencyCode={user.shop.currencyCode} owner={user.role === "OWNER"} discountCount={discountCount} /></AppShell>;
}
