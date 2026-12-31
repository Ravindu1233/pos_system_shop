import { AppShell } from "@/components/business/app-shell";
import { SettingsManager } from "@/features/settings/settings-manager";
import { requireOwner } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

export const instant = false;

export default async function SettingsPage() {
  const user = await requireOwner();
  const [productCount, orderCount, discountCount, offerCount] = await Promise.all([
    prisma.item.count({ where: { shopId: user.shopId } }),
    prisma.order.count({ where: { shopId: user.shopId } }),
    prisma.discount.count({ where: { shopId: user.shopId } }),
    prisma.offer.count({ where: { shopId: user.shopId } }),
  ]);
  return <AppShell user={{ name: user.name, role: user.role, shopName: user.shop.name }} year={new Date().getFullYear()}><SettingsManager settings={{ name: user.shop.name, address: user.shop.address, phone: user.shop.phone, receiptFooterMessage: user.shop.receiptFooterMessage, currencyCode: user.shop.currencyCode, taxEnabled: user.shop.taxEnabled, taxRateBps: user.shop.taxRateBps, canChangeCurrency: productCount === 0 && orderCount === 0 && discountCount === 0 && offerCount === 0, owner: user.role === "OWNER" }} /></AppShell>;
}
