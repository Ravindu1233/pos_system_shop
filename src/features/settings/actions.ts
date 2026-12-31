"use server";

import "server-only";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

export type SettingsState = { error?: string; success?: string } | null;

export async function updateShopSettings(_state: SettingsState, formData: FormData): Promise<SettingsState> {
  const user = await requireUser();
  if (user.role !== "OWNER") return { error: "Only the shop owner can update shop settings." };
  const parsed = z.object({ name: z.string().trim().min(2).max(100), address: z.string().trim().max(250), phone: z.string().trim().max(32), receiptFooterMessage: z.string().trim().max(250), currencyCode: z.string().trim().toUpperCase().length(3), taxRate: z.string(), taxEnabled: z.enum(["true", "false"]) }).safeParse({
    name: formData.get("name"), address: formData.get("address") ?? "", phone: formData.get("phone") ?? "", receiptFooterMessage: formData.get("receiptFooterMessage") ?? "", currencyCode: formData.get("currencyCode"), taxRate: formData.get("taxRate") ?? "0", taxEnabled: formData.get("taxEnabled") === "true" ? "true" : "false",
  });
  if (!parsed.success) return { error: "Check the shop details, address, phone, receipt message, and currency." };
  const rate = Number(parsed.data.taxRate);
  if (!Number.isFinite(rate) || rate < 0 || rate > 100 || Math.round(rate * 100) !== rate * 100) return { error: "Enter a tax rate from 0 to 100 with up to 2 decimal places." };
  try {
    new Intl.NumberFormat("en", { style: "currency", currency: parsed.data.currencyCode });
  } catch {
    return { error: "Choose a supported currency." };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const shop = await tx.shop.findUnique({ where: { id: user.shopId }, select: { currencyCode: true } });
      if (!shop) throw new Error("This shop is no longer available.");
      if (shop.currencyCode !== parsed.data.currencyCode) {
        const [items, orders, discounts, offers] = await Promise.all([
          tx.item.count({ where: { shopId: user.shopId } }),
          tx.order.count({ where: { shopId: user.shopId } }),
          tx.discount.count({ where: { shopId: user.shopId } }),
          tx.offer.count({ where: { shopId: user.shopId } }),
        ]);
        if (items || orders || discounts || offers) throw new Error("Currency cannot be changed after products, sales, discounts, or offers have been added.");
      }
      await tx.shop.update({ where: { id: user.shopId }, data: { name: parsed.data.name, address: parsed.data.address || null, phone: parsed.data.phone || null, receiptFooterMessage: parsed.data.receiptFooterMessage || null, currencyCode: parsed.data.currencyCode, taxEnabled: parsed.data.taxEnabled === "true", taxRateBps: Math.round(rate * 100) } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Error && error.message.includes("Currency cannot be changed")) return { error: error.message };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return { error: "Shop data changed at the same time. Refresh the page and try again." };
    throw error;
  }
  for (const path of ["/settings", "/", "/inventory", "/orders", "/orders/new", "/reports", "/discounts", "/offers"]) revalidatePath(path);
  return { success: "Shop settings saved." };
}
