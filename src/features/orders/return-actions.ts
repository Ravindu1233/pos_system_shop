"use server";

import "server-only";
import { OrderStatus, Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { hasPermission } from "@/lib/auth/permissions";

export type ReturnState = { error?: string; success?: string } | null;
const linesSchema = z.array(z.object({ orderItemId: z.string().cuid(), quantity: z.number().int().min(1), restockQuantity: z.number().int().min(0) })).min(1).max(100);
function formatMoney(amount: number, currencyCode: string) {
  const digits = new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).resolvedOptions().maximumFractionDigits ?? 2;
  return new Intl.NumberFormat("en-LK", { style: "currency", currency: currencyCode }).format(amount / 10 ** digits);
}

function lineRefundAmounts<T extends { id: string; lineTotal: number; quantity: number }>(lines: T[], discount: number, tax: number) {
  const subtotal = lines.reduce((sum, line) => sum + line.lineTotal, 0);
  const weights = lines.map((line) => ({ id: line.id, amount: subtotal ? Math.floor(discount * line.lineTotal / subtotal) : 0 }));
  let remainder = discount - weights.reduce((sum, entry) => sum + entry.amount, 0);
  for (const entry of [...lines].sort((a, b) => (discount * b.lineTotal / subtotal % 1) - (discount * a.lineTotal / subtotal % 1))) {
    if (remainder-- <= 0) break;
    const target = weights.find((weight) => weight.id === entry.id);
    if (target) target.amount++;
  }
  const discounted = lines.map((line) => ({ ...line, net: line.lineTotal - (weights.find((weight) => weight.id === line.id)?.amount ?? 0) }));
  const netSubtotal = subtotal - discount;
  const taxed = discounted.map((line) => ({ ...line, tax: netSubtotal ? Math.floor(tax * line.net / netSubtotal) : 0 }));
  let taxRemainder = tax - taxed.reduce((sum, line) => sum + line.tax, 0);
  for (const line of [...taxed].sort((a, b) => (tax * b.net / netSubtotal % 1) - (tax * a.net / netSubtotal % 1))) {
    if (taxRemainder-- <= 0) break;
    line.tax++;
  }
  return taxed.map((line) => ({ id: line.id, total: line.net + line.tax }));
}

export async function processReturn(_state: ReturnState, formData: FormData): Promise<ReturnState> {
  const user = await requireUser();
  if (!hasPermission(user, "sales.refundCancel")) return { error: "You don’t have permission to refund or cancel sales." };
  const canViewAllSales = hasPermission(user, "sales.viewAll");
  const orderId = z.string().cuid().safeParse(formData.get("orderId"));
  const reason = z.string().trim().min(2).max(300).safeParse(formData.get("reason"));
  let input: unknown;
  try { input = JSON.parse(String(formData.get("lines") ?? "")); } catch { return { error: "Return details are invalid." }; }
  const parsedLines = linesSchema.safeParse(input);
  if (!orderId.success || !reason.success || !parsedLines.success) return { error: "Enter a reason and valid return quantities." };
  if (new Set(parsedLines.data.map((line) => line.orderItemId)).size !== parsedLines.data.length) return { error: "A product is listed more than once." };

  try {
    const result = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({ where: { id: orderId.data, shopId: user.shopId, ...(user.role === "EMPLOYEE" && !canViewAllSales ? { createdById: user.id } : {}), status: OrderStatus.COMPLETED }, include: { items: true } });
      if (!order) throw new Error("ORDER_NOT_RETURNABLE");
      if (parsedLines.data.some((line) => line.restockQuantity > line.quantity)) throw new Error("INVALID_RESTOCK");
      if (parsedLines.data.some((line) => !order.items.some((item) => item.id === line.orderItemId))) throw new Error("INVALID_ITEM");
      const previous = await tx.saleReturnItem.findMany({ where: { saleReturn: { orderId: order.id } } });
      const refunds = lineRefundAmounts(order.items, order.discountAmount + order.offerDiscountAmount + order.customDiscountAmount, order.taxAmount);
      let amount = 0;
      const details = parsedLines.data.map((line) => {
        const original = order.items.find((item) => item.id === line.orderItemId)!;
        const already = previous.filter((entry) => entry.orderItemId === line.orderItemId).reduce((sum, entry) => sum + entry.quantity, 0);
        if (already + line.quantity > original.quantity) throw new Error("QUANTITY_EXCEEDED");
        const originalRefund = refunds.find((entry) => entry.id === original.id)?.total ?? 0;
        const beforeAmount = Math.floor(originalRefund * already / original.quantity);
        const afterAmount = Math.floor(originalRefund * (already + line.quantity) / original.quantity);
        const refundAmount = afterAmount - beforeAmount;
        amount += refundAmount;
        return { ...line, itemId: original.itemId, refundAmount };
      });
      const saleReturn = await tx.saleReturn.create({ data: { shopId: user.shopId, orderId: order.id, userId: user.id, reason: reason.data, amount, items: { create: details.map(({ orderItemId, quantity, restockQuantity, refundAmount }) => ({ orderItemId, quantity, restockQuantity, refundAmount })) } }, select: { id: true } });
      for (const line of details) {
        if (!line.restockQuantity) continue;
        await tx.item.updateMany({ where: { id: line.itemId, shopId: user.shopId }, data: { stock: { increment: line.restockQuantity } } });
        await tx.stockMovement.create({ data: { shopId: user.shopId, itemId: line.itemId, type: "SALE_RETURN", quantity: line.restockQuantity, reason: `Cash refund for sale #${order.orderNo}`, orderId: order.id, userId: user.id } });
      }
      return { id: saleReturn.id, amount };
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    revalidatePath(`/orders/${orderId.data}`); revalidatePath("/orders"); revalidatePath("/inventory"); revalidatePath("/"); revalidatePath("/reports");
    return { success: `Cash refund recorded: ${formatMoney(result.amount, user.shop.currencyCode)}.` };
  } catch (error) {
    if (error instanceof Error && ["ORDER_NOT_RETURNABLE", "INVALID_RESTOCK", "INVALID_ITEM", "QUANTITY_EXCEEDED"].includes(error.message)) return { error: error.message === "QUANTITY_EXCEEDED" ? "You cannot return more than the quantity sold." : error.message === "INVALID_RESTOCK" ? "Restock quantity cannot exceed returned quantity." : "This sale is no longer available for return." };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return { error: "The sale changed at the same time. Refresh and try again." };
    throw error;
  }
}

export async function cancelSale(_state: ReturnState, formData: FormData): Promise<ReturnState> {
  const user = await requireUser();
  if (!hasPermission(user, "sales.refundCancel")) return { error: "You don’t have permission to refund or cancel sales." };
  const canViewAllSales = hasPermission(user, "sales.viewAll");
  const orderId = z.string().cuid().safeParse(formData.get("orderId"));
  const reason = z.string().trim().min(2).max(300).safeParse(formData.get("reason"));
  if (!orderId.success || !reason.success) return { error: "Enter a cancellation reason." };
  try {
    await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({ where: { id: orderId.data, shopId: user.shopId, ...(user.role === "EMPLOYEE" && !canViewAllSales ? { createdById: user.id } : {}), status: OrderStatus.COMPLETED }, include: { items: true, returns: true } });
      if (!order || order.returns.length) throw new Error("ORDER_NOT_CANCELLABLE");
      const refunds = lineRefundAmounts(order.items, order.discountAmount + order.offerDiscountAmount + order.customDiscountAmount, order.taxAmount);
      await tx.saleReturn.create({ data: { shopId: user.shopId, orderId: order.id, userId: user.id, reason: `Sale cancelled: ${reason.data}`, amount: order.total, isCancellation: true, items: { create: order.items.map((line) => ({ orderItemId: line.id, quantity: line.quantity, restockQuantity: line.quantity, refundAmount: refunds.find((entry) => entry.id === line.id)?.total ?? 0 })) } } });
      for (const line of order.items) {
        await tx.item.updateMany({ where: { id: line.itemId, shopId: user.shopId }, data: { stock: { increment: line.quantity } } });
        await tx.stockMovement.create({ data: { shopId: user.shopId, itemId: line.itemId, type: "SALE_VOIDED", quantity: line.quantity, reason: `Cancelled sale #${order.orderNo}`, orderId: order.id, userId: user.id } });
      }
      await tx.order.update({ where: { id: order.id }, data: { status: OrderStatus.CANCELLED } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    revalidatePath(`/orders/${orderId.data}`); revalidatePath("/orders"); revalidatePath("/inventory"); revalidatePath("/"); revalidatePath("/reports");
    return { success: "Sale cancelled and cash refund recorded." };
  } catch (error) {
    if (error instanceof Error && error.message === "ORDER_NOT_CANCELLABLE") return { error: "Only a sale with no earlier returns can be cancelled." };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return { error: "The sale changed at the same time. Refresh and try again." };
    throw error;
  }
}
