"use server";

import { OrderStatus, PaymentMethod, Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { hasPermission } from "@/lib/auth/permissions";

const checkoutInput = z.object({
  customerName: z.string().trim().min(1).max(120),
  customerPhone: z.string().trim().max(32),
  paymentMethod: z.enum([PaymentMethod.CASH, PaymentMethod.CARD, PaymentMethod.BANK_TRANSFER]),
  receivedAmount: z.string().trim(),
  discountId: z.string(),
  customDiscountType: z.string(),
  customDiscountValue: z.string().trim(),
  customDiscountReason: z.string().trim().max(200),
  offerId: z.string(),
  freeItemId: z.string(),
});

const cartLineInput = z.array(z.object({
  itemId: z.string().cuid(),
  quantity: z.number().int().min(1).max(100_000),
})).min(1).max(100);

export type CheckoutState = { error?: string; success?: { orderNo: number; change: number } } | null;

function toMinorUnits(value: string, currencyCode: string) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) return null;
  const digits = new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).resolvedOptions().maximumFractionDigits ?? 2;
  const scale = 10 ** digits;
  const minor = Math.round(amount * scale);
  if (!Number.isSafeInteger(minor) || Math.abs(amount * scale - minor) > 1e-7) return null;
  return minor;
}

class CheckoutError extends Error {}

export async function completeSale(_previousState: CheckoutState, formData: FormData): Promise<CheckoutState> {
  const user = await requireUser();
  const parsed = checkoutInput.safeParse({
    customerName: formData.get("customerName"),
    customerPhone: formData.get("customerPhone") ?? "",
    paymentMethod: formData.get("paymentMethod"),
    receivedAmount: formData.get("receivedAmount") ?? "",
    discountId: formData.get("discountId") ?? "",
    customDiscountType: formData.get("customDiscountType") ?? "",
    customDiscountValue: formData.get("customDiscountValue") ?? "",
    customDiscountReason: formData.get("customDiscountReason") ?? "",
    offerId: formData.get("offerId") ?? "",
    freeItemId: formData.get("freeItemId") ?? "",
  });
  if (!parsed.success) return { error: "Check the customer and payment details." };
  if (parsed.data.discountId === "CUSTOM" && !hasPermission(user, "sales.customDiscount")) {
    return { error: "You don’t have permission to apply a custom discount." };
  }

  let rawLines: unknown;
  try {
    rawLines = JSON.parse(String(formData.get("lines") ?? ""));
  } catch {
    return { error: "Your cart is invalid. Please review the items." };
  }
  const parsedLines = cartLineInput.safeParse(rawLines);
  if (!parsedLines.success) return { error: "Add at least one valid product to the cart." };

  const ids = parsedLines.data.map((line) => line.itemId);
  if (new Set(ids).size !== ids.length) return { error: "The cart contains a duplicate product." };

  const tendered = parsed.data.paymentMethod === "CASH"
    ? toMinorUnits(parsed.data.receivedAmount, user.shop.currencyCode)
    : null;
  if (parsed.data.paymentMethod === "CASH" && tendered === null) {
    return { error: "Enter a valid amount received." };
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const shop = await tx.shop.findFirst({ where: { id: user.shopId, isActive: true }, select: { id: true, taxEnabled: true, taxRateBps: true } });
      if (!shop) throw new CheckoutError("This shop is not active.");

      const items = await tx.item.findMany({
        where: { id: { in: ids }, shopId: user.shopId, isActive: true },
        select: { id: true, name: true, categoryId: true, price: true, costPrice: true, stock: true },
      });
      if (items.length !== ids.length) throw new CheckoutError("A product in the cart is no longer available.");

      const itemById = new Map(items.map((item) => [item.id, item]));
      const lines = parsedLines.data.map((line) => {
        const item = itemById.get(line.itemId);
        if (!item) throw new CheckoutError("A product in the cart is no longer available.");
        if (item.stock < line.quantity) throw new CheckoutError(`${item.name} does not have enough stock.`);
        const lineTotal = item.price * line.quantity;
        if (!Number.isSafeInteger(lineTotal)) throw new CheckoutError("The cart total is too large.");
        return { ...line, item, lineTotal };
      });

      const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
      if (!Number.isSafeInteger(subtotal) || subtotal <= 0) throw new CheckoutError("The sale total is invalid.");
      let discountAmount = 0;
      let offerDiscountAmount = 0;
      let customDiscountType: "PERCENT" | "FIXED" | null = null;
      let customDiscountValue: number | null = null;
      let customDiscountAmount = 0;
      const offerDiscountByItem = new Map<string, number>();
      let discountConfig: { type: "PERCENT" | "FIXED"; value: number } | null = null;
      let eligibleItemIds = new Set<string>();
      let discountId: string | null = null;
      let offerId: string | null = null;
      if (parsed.data.discountId && parsed.data.discountId !== "CUSTOM") {
        const discount = await tx.discount.findFirst({
          where: {
            id: parsed.data.discountId,
            shopId: user.shopId,
            isActive: true,
            startsAt: { lte: new Date() },
            endsAt: { gte: new Date() },
          },
          select: { id: true, type: true, value: true, scope: true, targetIds: true, minOrderAmount: true },
        });
        if (!discount) throw new CheckoutError("This discount is no longer available.");
        if (subtotal < discount.minOrderAmount) throw new CheckoutError("The sale does not meet this discount’s minimum amount.");
        const eligibleLines = discount.scope === "ORDER" ? lines : lines.filter((line) =>
          discount.scope === "ITEM" ? discount.targetIds.includes(line.item.id) : Boolean(line.item.categoryId && discount.targetIds.includes(line.item.categoryId)),
        );
        const eligibleSubtotal = eligibleLines.reduce((sum, line) => sum + line.lineTotal, 0);
        if (!eligibleSubtotal) throw new CheckoutError("This discount does not apply to products in the cart.");
        eligibleItemIds = new Set(eligibleLines.map((line) => line.item.id));
        discountConfig = { type: discount.type, value: discount.value };
        discountId = discount.id;
      }
      if (parsed.data.offerId) {
        const offer = await tx.offer.findFirst({
          where: { id: parsed.data.offerId, shopId: user.shopId, isActive: true, startsAt: { lte: new Date() }, endsAt: { gte: new Date() } },
          select: { id: true, type: true, buyQty: true, freeQty: true, bundlePrice: true, itemIds: true },
        });
        if (!offer) throw new CheckoutError("This offer is no longer available.");
        const offerItems = lines.filter((line) => offer.itemIds.includes(line.item.id));
        if (offer.type === "BUY_X_GET_Y") {
          const buyQty = offer.buyQty ?? 0;
          const freeQty = offer.freeQty ?? 0;
          const totalQty = offerItems.reduce((sum, line) => sum + line.quantity, 0);
          const cycle = buyQty + freeQty;
          const remainder = cycle > 0 ? totalQty % cycle : 0;
          const freeCount = buyQty > 0 && freeQty > 0 ? Math.floor(totalQty / cycle) * freeQty + Math.min(freeQty, Math.max(0, remainder - buyQty)) : 0;
          const freeLine = offerItems.find((line) => line.item.id === parsed.data.freeItemId);
          if (!freeLine || freeLine.quantity < freeCount) throw new CheckoutError("Choose an eligible product with enough quantity to mark free.");
          offerDiscountAmount = freeCount * freeLine.item.price;
          offerDiscountByItem.set(freeLine.item.id, offerDiscountAmount);
        } else {
          const bundleItems = await tx.item.findMany({ where: { id: { in: offer.itemIds }, shopId: user.shopId, isActive: true }, select: { id: true, price: true } });
          if (bundleItems.length !== offer.itemIds.length) throw new CheckoutError("A product in this offer is no longer available.");
          const bundleCount = offer.itemIds.length ? Math.min(...offer.itemIds.map((id) => offerItems.find((line) => line.item.id === id)?.quantity ?? 0)) : 0;
          const regularBundle = bundleItems.reduce((sum, item) => sum + item.price, 0);
          offerDiscountAmount = Math.max(0, regularBundle - (offer.bundlePrice ?? 0)) * bundleCount;
          if (offerDiscountAmount > 0) {
            let remaining = offerDiscountAmount;
            const weighted = [...offerItems].sort((a, b) => b.lineTotal - a.lineTotal);
            const offerSubtotal = offerItems.reduce((sum, line) => sum + line.lineTotal, 0);
            for (const [index, line] of weighted.entries()) {
              const allocated = index === weighted.length - 1 ? remaining : Math.min(remaining, Math.floor(offerDiscountAmount * line.lineTotal / offerSubtotal));
              offerDiscountByItem.set(line.item.id, allocated);
              remaining -= allocated;
            }
          }
        }
        if (offerDiscountAmount <= 0) throw new CheckoutError("Add enough qualifying products to use this offer.");
        offerId = offer.id;
      }
      if (discountConfig) {
        const eligibleAfterOffer = lines.filter((line) => eligibleItemIds.has(line.item.id)).reduce((sum, line) => sum + Math.max(0, line.lineTotal - (offerDiscountByItem.get(line.item.id) ?? 0)), 0);
        discountAmount = discountConfig.type === "PERCENT"
          ? Math.round(eligibleAfterOffer * discountConfig.value / 100)
          : Math.min(eligibleAfterOffer, discountConfig.value);
      }
      if (parsed.data.discountId === "CUSTOM") {
        const type = parsed.data.customDiscountType;
        const valueText = parsed.data.customDiscountValue;
        const customDiscountBase = Math.max(0, subtotal - offerDiscountAmount - discountAmount);
        if (!valueText || (type !== "PERCENT" && type !== "FIXED")) throw new CheckoutError("Enter a valid custom discount.");
        if (type === "PERCENT") {
          const percent = Number(valueText);
          if (!Number.isInteger(percent) || percent < 0 || percent > 100) throw new CheckoutError("Custom percentage must be between 0 and 100.");
          customDiscountType = "PERCENT";
          customDiscountValue = percent;
          customDiscountAmount = Math.round(customDiscountBase * percent / 100);
        } else {
          const fixedAmount = toMinorUnits(valueText, user.shop.currencyCode);
          if (fixedAmount === null || fixedAmount > customDiscountBase) throw new CheckoutError("Custom discount cannot exceed the remaining sale subtotal.");
          customDiscountType = "FIXED";
          customDiscountValue = fixedAmount;
          customDiscountAmount = fixedAmount;
        }
      }
      const taxableSubtotal = Math.max(0, subtotal - offerDiscountAmount - discountAmount - customDiscountAmount);
      const taxRateBps = shop.taxEnabled ? shop.taxRateBps : 0;
      const taxAmount = Math.round(taxableSubtotal * taxRateBps / 10_000);
      const total = taxableSubtotal + taxAmount;
      if (parsed.data.paymentMethod === "CASH" && (tendered === null || tendered < total)) {
        throw new CheckoutError("Cash received must cover the sale total.");
      }

      for (const line of lines) {
        const changed = await tx.item.updateMany({
          where: { id: line.item.id, shopId: user.shopId, isActive: true, stock: { gte: line.quantity } },
          data: { stock: { decrement: line.quantity } },
        });
        if (changed.count !== 1) throw new CheckoutError(`${line.item.name} no longer has enough stock.`);
      }

      const shopCounter = await tx.shop.update({
        where: { id: user.shopId },
        data: { orderCounter: { increment: 1 } },
        select: { orderCounter: true },
      });
      const orderNo = shopCounter.orderCounter;
      const change = parsed.data.paymentMethod === "CASH" ? (tendered ?? total) - total : 0;

      const order = await tx.order.create({
        data: {
          shopId: user.shopId,
          orderNo,
          status: OrderStatus.COMPLETED,
          customerName: parsed.data.customerName,
          customerPhone: parsed.data.customerPhone || null,
          subtotal,
          discountAmount,
          offerDiscountAmount,
          customDiscountType,
          customDiscountValue,
          customDiscountAmount,
          customDiscountReason: parsed.data.discountId === "CUSTOM" ? parsed.data.customDiscountReason || null : null,
          taxAmount,
          taxRateBps,
          discountId,
          offerId,
          total,
          createdById: user.id,
          decidedAt: new Date(),
          items: {
            create: lines.map((line) => ({
              itemId: line.item.id,
              name: line.item.name,
              unitPrice: line.item.price,
              costPrice: line.item.costPrice,
              quantity: line.quantity,
              lineTotal: line.lineTotal,
            })),
          },
          payments: {
            create: {
              method: parsed.data.paymentMethod,
              amount: total,
              receivedAmount: parsed.data.paymentMethod === "CASH" ? (tendered ?? total) : total,
              changeAmount: change,
            },
          },
        },
        select: { id: true, orderNo: true },
      });

      await tx.stockMovement.createMany({
        data: lines.map((line) => ({
          shopId: user.shopId,
          itemId: line.item.id,
          type: "SALE",
          quantity: -line.quantity,
          reason: `Sale #${order.orderNo}`,
          orderId: order.id,
          userId: user.id,
        })),
      });

      return { orderNo: order.orderNo, change };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, maxWait: 5_000, timeout: 10_000 });

    revalidatePath("/");
    revalidatePath("/inventory");
    revalidatePath("/orders");
    revalidatePath("/offers");
    return { success: result };
  } catch (error) {
    if (error instanceof CheckoutError) return { error: error.message };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") {
      return { error: "Another sale changed stock at the same time. Please review the cart and try again." };
    }
    throw error;
  }
}
