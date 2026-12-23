import { AppShell } from "@/components/business/app-shell";
import { SettingsManager } from "@/features/settings/settings-manager";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

export const instant = false;

export default async function SettingsPage() {
  const user = await requireUser();
  const [productCount, orderCount, discountCount, offerCount] = await Promise.all([
    prisma.item.count({ where: { shopId: user.shopId } }),
    prisma.order.count({ where: { shopId: user.shopId } }),
    prisma.discount.count({ where: { shopId: user.shopId } }),
    prisma.offer.count({ where: { shopId: user.shopId } }),
  ]);
  return <AppShell user={{ name: user.name, role: user.role, shopName: user.shop.name }} year={new Date().getFullYear()}><SettingsManager settings={{ name: user.shop.name, currencyCode: user.shop.currencyCode, taxEnabled: user.shop.taxEnabled, taxRateBps: user.shop.taxRateBps, canChangeCurrency: productCount === 0 && orderCount === 0 && discountCount === 0 && offerCount === 0, productCount, orderCount, owner: user.role === "OWNER", userName: user.name, email: user.email, role: user.role }} /></AppShell>;
}
