"use server";

import "server-only";

import { DiscountScope, DiscountType } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

export type DiscountState = { error?: string; success?: string } | null;

function toMinorUnits(value: string, currencyCode: string) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) return null;
  const digits = new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).resolvedOptions().maximumFractionDigits ?? 2;
  const scale = 10 ** digits;
  const result = Math.round(amount * scale);
  if (!Number.isSafeInteger(result) || Math.abs(amount * scale - result) > 1e-7) return null;
  return result;
}

export async function createDiscount(_state: DiscountState, formData: FormData): Promise<DiscountState> {
  const owner = await requireUser();
  if (owner.role !== "OWNER") return { error: "Only the shop owner can manage discounts." };
  const parsed = z.object({ id: z.string().cuid().optional(),
    name: z.string().trim().min(2).max(100),
    type: z.nativeEnum(DiscountType),
    scope: z.nativeEnum(DiscountScope),
    targetIds: z.array(z.string().cuid()).max(100),
    value: z.string().trim().min(1),
    minOrderAmount: z.string().trim(),
    startsAt: z.string(),
    endsAt: z.string(),
  }).safeParse({
    id: formData.get("discountId") || undefined,
    name: formData.get("name"),
    type: formData.get("type"),
    scope: formData.get("scope"),
    targetIds: formData.getAll("targetIds"),
    value: formData.get("value"),
    minOrderAmount: formData.get("minOrderAmount") || "0",
    startsAt: formData.get("startsAt"),
    endsAt: formData.get("endsAt"),
  });
  if (!parsed.success) return { error: "Check all discount details and try again." };
  const targetIds = [...new Set(parsed.data.targetIds)];
  if (targetIds.length !== parsed.data.targetIds.length) return { error: "Choose each discount target only once." };
  if (parsed.data.scope === "ORDER" && targetIds.length) return { error: "Whole-order discounts do not need product targets." };
  if (parsed.data.scope === "ITEM") {
    if (!targetIds.length) return { error: "Choose at least one product for this discount." };
    const targetCount = await prisma.item.count({ where: { id: { in: targetIds }, shopId: owner.shopId, isActive: true } });
    if (targetCount !== targetIds.length) return { error: "One or more selected products are unavailable." };
  }
  if (parsed.data.scope === "CATEGORY") {
    if (targetIds.length !== 1) return { error: "Choose one category for this discount." };
    const category = await prisma.category.findFirst({ where: { id: targetIds[0], shopId: owner.shopId }, select: { id: true } });
    if (!category) return { error: "Choose a category from this shop." };
  }

  let value: number;
  if (parsed.data.type === "PERCENT") {
    value = Number(parsed.data.value);
    if (!Number.isInteger(value) || value < 1 || value > 100) return { error: "Percentage discounts must be between 1 and 100." };
  } else {
    const fixed = toMinorUnits(parsed.data.value, owner.shop.currencyCode);
    if (fixed === null || fixed <= 0) return { error: `Enter a valid amount in ${owner.shop.currencyCode}.` };
    value = fixed;
  }

  const minOrderAmount = toMinorUnits(parsed.data.minOrderAmount, owner.shop.currencyCode);
  const startsAt = new Date(`${parsed.data.startsAt}T00:00:00+05:30`);
  const endsAt = new Date(`${parsed.data.endsAt}T23:59:59.999+05:30`);
  if (minOrderAmount === null || !Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || startsAt >= endsAt) {
    return { error: "Enter a valid minimum amount and date range." };
  }

  const data = {
      name: parsed.data.name,
      type: parsed.data.type,
      value,
      scope: parsed.data.scope,
      targetIds,
      minOrderAmount,
      startsAt,
      endsAt,
  };
  if (parsed.data.id) {
    const result = await prisma.discount.updateMany({ where: { id: parsed.data.id, shopId: owner.shopId }, data });
    if (!result.count) return { error: "This discount is no longer available." };
  } else await prisma.discount.create({ data: { shopId: owner.shopId, ...data }, select: { id: true } });
  revalidatePath("/discounts");
  revalidatePath("/orders/new");
  return { success: parsed.data.id ? "Discount updated." : "Discount created." };
}

export async function duplicateDiscount(_state: DiscountState, formData: FormData): Promise<DiscountState> {
  const owner = await requireUser();
  if (owner.role !== "OWNER") return { error: "Only the shop owner can manage discounts." };
  const id = z.string().cuid().safeParse(formData.get("discountId"));
  if (!id.success) return { error: "Invalid discount." };
  const source = await prisma.discount.findFirst({ where: { id: id.data, shopId: owner.shopId } });
  if (!source) return { error: "This discount is no longer available." };
  await prisma.discount.create({ data: { shopId: owner.shopId, name: `${source.name} (copy)`.slice(0, 100), type: source.type, value: source.value, scope: source.scope, targetIds: source.targetIds, minOrderAmount: source.minOrderAmount, startsAt: source.startsAt, endsAt: source.endsAt, isActive: false } });
  revalidatePath("/discounts");
  return { success: "Discount duplicated as inactive." };
}

export async function deleteDiscount(_state: DiscountState, formData: FormData): Promise<DiscountState> {
  const owner = await requireUser();
  if (owner.role !== "OWNER") return { error: "Only the shop owner can manage discounts." };
  const id = z.string().cuid().safeParse(formData.get("discountId"));
  if (!id.success) return { error: "Invalid discount." };
  const result = await prisma.discount.deleteMany({ where: { id: id.data, shopId: owner.shopId } });
  if (!result.count) return { error: "This discount is no longer available." };
  revalidatePath("/discounts"); revalidatePath("/orders/new");
  return { success: "Discount deleted." };
}

export async function setDiscountActive(_state: DiscountState, formData: FormData): Promise<DiscountState> {
  const owner = await requireUser();
  if (owner.role !== "OWNER") return { error: "Only the shop owner can manage discounts." };
  const parsed = z.object({ id: z.string().cuid(), active: z.enum(["true", "false"]) }).safeParse({
    id: formData.get("discountId"),
    active: formData.get("active"),
  });
  if (!parsed.success) return { error: "Invalid discount." };
  const result = await prisma.discount.updateMany({
    where: { id: parsed.data.id, shopId: owner.shopId },
    data: { isActive: parsed.data.active === "true" },
  });
  if (!result.count) return { error: "This discount is no longer available." };
  revalidatePath("/discounts");
  revalidatePath("/orders/new");
  return { success: parsed.data.active === "true" ? "Discount activated." : "Discount deactivated." };
}
