"use server";

import "server-only";
import { OfferType } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

export type OfferState = { error?: string; success?: string } | null;
function toMinorUnits(value: string, currencyCode: string) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) return null;
  const digits = new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).resolvedOptions().maximumFractionDigits ?? 2;
  const minor = Math.round(amount * 10 ** digits);
  return Number.isSafeInteger(minor) && Math.abs(amount * 10 ** digits - minor) < 1e-7 ? minor : null;
}

export async function createOffer(_state: OfferState, formData: FormData): Promise<OfferState> {
  const owner = await requireUser();
  if (owner.role !== "OWNER") return { error: "Only the shop owner can manage offers." };
  const parsed = z.object({ id: z.string().cuid().optional(),
    name: z.string().trim().min(2).max(100), type: z.nativeEnum(OfferType), itemIds: z.array(z.string().cuid()).min(1).max(100),
    buyQty: z.string(), freeQty: z.string(), bundlePrice: z.string(), startsAt: z.string(), endsAt: z.string(),
  }).safeParse({
    id: formData.get("offerId") || undefined, name: formData.get("name"), type: formData.get("type"), itemIds: formData.getAll("itemIds"), buyQty: formData.get("buyQty") ?? "",
    freeQty: formData.get("freeQty") ?? "", bundlePrice: formData.get("bundlePrice") ?? "", startsAt: formData.get("startsAt"), endsAt: formData.get("endsAt"),
  });
  if (!parsed.success) return { error: "Enter an offer name, choose products and set its dates." };
  const itemIds = [...new Set(parsed.data.itemIds)];
  if (itemIds.length !== parsed.data.itemIds.length) return { error: "Choose each product only once." };
  const startsAt = new Date(`${parsed.data.startsAt}T00:00:00+05:30`);
  const endsAt = new Date(`${parsed.data.endsAt}T23:59:59.999+05:30`);
  if (!Number.isFinite(startsAt.getTime()) || !Number.isFinite(endsAt.getTime()) || startsAt >= endsAt) return { error: "Enter a valid date range." };
  const items = await prisma.item.findMany({ where: { id: { in: itemIds }, shopId: owner.shopId, isActive: true }, select: { id: true, price: true } });
  if (items.length !== itemIds.length) return { error: "One or more selected products are unavailable." };
  let buyQty: number | null = null; let freeQty: number | null = null; let bundlePrice: number | null = null;
  if (parsed.data.type === "BUY_X_GET_Y") {
    buyQty = Number(parsed.data.buyQty); freeQty = Number(parsed.data.freeQty);
    if (!Number.isSafeInteger(buyQty) || buyQty < 1 || buyQty > 1000 || !Number.isSafeInteger(freeQty) || freeQty < 1 || freeQty > 1000) return { error: "Buy and free quantities must each be between 1 and 1,000." };
  } else {
    if (itemIds.length < 2) return { error: "A bundle price needs at least two different products." };
    bundlePrice = toMinorUnits(parsed.data.bundlePrice, owner.shop.currencyCode);
    if (bundlePrice === null || bundlePrice < 0 || bundlePrice >= items.reduce((sum, item) => sum + item.price, 0)) return { error: "Bundle price must be less than the regular combined price." };
  }
  const data = { name: parsed.data.name, type: parsed.data.type, itemIds, buyQty, freeQty, bundlePrice, startsAt, endsAt };
  if (parsed.data.id) {
    const updated = await prisma.offer.updateMany({ where: { id: parsed.data.id, shopId: owner.shopId }, data });
    if (!updated.count) return { error: "This offer is no longer available." };
  } else await prisma.offer.create({ data: { shopId: owner.shopId, ...data } });
  revalidatePath("/offers"); revalidatePath("/orders/new");
  return { success: parsed.data.id ? "Offer updated." : "Offer created." };
}

export async function duplicateOffer(_state: OfferState, formData: FormData): Promise<OfferState> {
  const owner = await requireUser();
  if (owner.role !== "OWNER") return { error: "Only the shop owner can manage offers." };
  const id = z.string().cuid().safeParse(formData.get("offerId"));
  if (!id.success) return { error: "Invalid offer." };
  const source = await prisma.offer.findFirst({ where: { id: id.data, shopId: owner.shopId } });
  if (!source) return { error: "This offer is no longer available." };
  await prisma.offer.create({ data: { shopId: owner.shopId, name: `${source.name} (copy)`.slice(0, 100), type: source.type, itemIds: source.itemIds, buyQty: source.buyQty, freeQty: source.freeQty, bundlePrice: source.bundlePrice, startsAt: source.startsAt, endsAt: source.endsAt, isActive: false } });
  revalidatePath("/offers");
  return { success: "Offer duplicated as inactive." };
}

export async function deleteOffer(_state: OfferState, formData: FormData): Promise<OfferState> {
  const owner = await requireUser();
  if (owner.role !== "OWNER") return { error: "Only the shop owner can manage offers." };
  const id = z.string().cuid().safeParse(formData.get("offerId"));
  if (!id.success) return { error: "Invalid offer." };
  const result = await prisma.offer.deleteMany({ where: { id: id.data, shopId: owner.shopId } });
  if (!result.count) return { error: "This offer is no longer available." };
  revalidatePath("/offers"); revalidatePath("/orders/new");
  return { success: "Offer deleted." };
}

export async function setOfferActive(_state: OfferState, formData: FormData): Promise<OfferState> {
  const owner = await requireUser();
  if (owner.role !== "OWNER") return { error: "Only the shop owner can manage offers." };
  const parsed = z.object({ id: z.string().cuid(), active: z.enum(["true", "false"]) }).safeParse({ id: formData.get("offerId"), active: formData.get("active") });
  if (!parsed.success) return { error: "Invalid offer." };
  const updated = await prisma.offer.updateMany({ where: { id: parsed.data.id, shopId: owner.shopId }, data: { isActive: parsed.data.active === "true" } });
  if (!updated.count) return { error: "This offer is no longer available." };
  revalidatePath("/offers"); revalidatePath("/orders/new");
  return { success: parsed.data.active === "true" ? "Offer activated." : "Offer deactivated." };
}
