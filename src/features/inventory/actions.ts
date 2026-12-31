"use server";

import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { hasPermission } from "@/lib/auth/permissions";

const itemSchema = z.object({
  name: z.string().trim().min(2).max(120),
  sku: z.string().trim().min(1).max(40),
  barcode: z.string().trim().max(80),
  price: z.string().trim().min(1),
  costPrice: z.string().trim(),
  stock: z.coerce.number().int().min(0).max(1_000_000),
  reorderLevel: z.coerce.number().int().min(0).max(1_000_000),
  unit: z.string().trim().min(1).max(20),
  categoryId: z.string(),
});

export type CreateItemState = { error?: string; success?: string } | null;

function normalizeCategoryName(name: string) {
  return name.trim().replace(/\s+/gu, " ");
}

function categoryNameKey(name: string) {
  return normalizeCategoryName(name).toLowerCase();
}

const categoryNameSchema = z.string().transform(normalizeCategoryName).pipe(z.string().min(2).max(60));

function toMinorUnits(value: string, currencyCode: string) {
  const amount = Number(value);
  if (!Number.isFinite(amount) || amount < 0) return null;

  const fractionDigits = new Intl.NumberFormat("en", {
    style: "currency",
    currency: currencyCode,
  }).resolvedOptions().maximumFractionDigits ?? 2;
  const multiplier = 10 ** fractionDigits;
  const result = Math.round(amount * multiplier);

  if (!Number.isSafeInteger(result) || Math.abs(amount * multiplier - result) > 1e-7) {
    return null;
  }

  return result;
}

export async function createItem(
  _previousState: CreateItemState,
  formData: FormData,
): Promise<CreateItemState> {
  const user = await requireUser();
  if (!hasPermission(user, "inventory.add")) return { error: "You don’t have permission to add products." };
  const canViewCost = hasPermission(user, "inventory.viewCost");

  const parsed = itemSchema.safeParse({
    name: formData.get("name"),
    sku: formData.get("sku"),
    barcode: formData.get("barcode") ?? "",
    price: formData.get("price"),
    costPrice: canViewCost ? formData.get("costPrice") || "0" : "0",
    stock: formData.get("stock"),
    reorderLevel: formData.get("reorderLevel"),
    unit: formData.get("unit"),
    categoryId: formData.get("categoryId") || "",
  });

  if (!parsed.success) return { error: "Check the product details and try again." };

  const price = toMinorUnits(parsed.data.price, user.shop.currencyCode);
  const costPrice = toMinorUnits(parsed.data.costPrice, user.shop.currencyCode);
  if (price === null || price <= 0 || costPrice === null) {
    return { error: `Enter valid prices using ${user.shop.currencyCode} decimal places.` };
  }

  try {
    await prisma.$transaction(async (tx) => {
      if (parsed.data.categoryId) {
        const category = await tx.category.findFirst({
          where: { id: parsed.data.categoryId, shopId: user.shopId },
          select: { id: true },
        });
        if (!category) throw new Error("INVALID_CATEGORY");
      }

      const item = await tx.item.create({
        data: {
          shopId: user.shopId,
          categoryId: parsed.data.categoryId || null,
          name: parsed.data.name,
          sku: parsed.data.sku,
          barcode: parsed.data.barcode || null,
          price,
          costPrice,
          stock: parsed.data.stock,
          reorderLevel: parsed.data.reorderLevel,
          unit: parsed.data.unit,
        },
        select: { id: true },
      });

      if (parsed.data.stock > 0) {
        await tx.stockMovement.create({
          data: {
            shopId: user.shopId,
            itemId: item.id,
            type: "INITIAL",
            quantity: parsed.data.stock,
            reason: "Opening stock",
            userId: user.id,
          },
        });
      }
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const target = error.meta?.target;
      return { error: Array.isArray(target) && target.includes("barcode") ? "That barcode is already used in this shop." : "That SKU is already used in this shop." };
    }
    if (error instanceof Error && error.message === "INVALID_CATEGORY") {
      return { error: "Choose a category from this shop." };
    }
    throw error;
  }

  revalidatePath("/inventory");
  revalidatePath("/");
  revalidatePath("/orders/new");
  return { success: "Product added." };
}

export async function createCategory(
  _previousState: CreateItemState,
  formData: FormData,
): Promise<CreateItemState> {
  const user = await requireUser();
  if (!hasPermission(user, "categories.manage")) return { error: "You don’t have permission to manage categories." };

  const parsed = categoryNameSchema.safeParse(formData.get("name"));
  if (!parsed.success) return { error: "Enter a category name between 2 and 60 characters." };

  try {
    const duplicate = await prisma.$transaction(async (tx) => {
      const existing = await tx.category.findMany({ where: { shopId: user.shopId }, select: { name: true } });
      if (existing.some((category) => categoryNameKey(category.name) === categoryNameKey(parsed.data))) return true;
      await tx.category.create({ data: { shopId: user.shopId, name: parsed.data } });
      return false;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (duplicate) return { error: "That category name already exists. Names ignore case and extra spaces." };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2002" || error.code === "P2034")) {
      return { error: "That category name already exists. Names ignore case and extra spaces." };
    }
    throw error;
  }

  revalidatePath("/categories");
  revalidatePath("/inventory");
  return { success: "Category added." };
}

export async function updateItem(
  _previousState: CreateItemState,
  formData: FormData,
): Promise<CreateItemState> {
  const user = await requireUser();
  if (!hasPermission(user, "inventory.edit")) return { error: "You don’t have permission to edit products." };
  const canViewCost = hasPermission(user, "inventory.viewCost");

  const itemId = z.string().cuid().safeParse(formData.get("itemId"));
  const parsed = itemSchema.safeParse({
    name: formData.get("name"),
    sku: formData.get("sku"),
    barcode: formData.get("barcode") ?? "",
    price: formData.get("price"),
    costPrice: canViewCost ? formData.get("costPrice") || "0" : "0",
    stock: 0,
    reorderLevel: formData.get("reorderLevel"),
    unit: formData.get("unit"),
    categoryId: formData.get("categoryId") || "",
  });
  if (!itemId.success || !parsed.success) return { error: "Check the product details and try again." };

  const price = toMinorUnits(parsed.data.price, user.shop.currencyCode);
  const costPrice = canViewCost ? toMinorUnits(parsed.data.costPrice, user.shop.currencyCode) : null;
  if (price === null || price <= 0 || (canViewCost && costPrice === null)) {
    return { error: `Enter valid prices using ${user.shop.currencyCode} decimal places.` };
  }

  try {
    await prisma.$transaction(async (tx) => {
      const existing = await tx.item.findFirst({ where: { id: itemId.data, shopId: user.shopId, isActive: true }, select: { id: true } });
      if (!existing) throw new Error("ITEM_NOT_FOUND");
      if (parsed.data.categoryId) {
        const category = await tx.category.findFirst({ where: { id: parsed.data.categoryId, shopId: user.shopId }, select: { id: true } });
        if (!category) throw new Error("INVALID_CATEGORY");
      }
      await tx.item.update({
        where: { id: existing.id },
        data: {
          categoryId: parsed.data.categoryId || null,
          name: parsed.data.name,
          sku: parsed.data.sku,
          barcode: parsed.data.barcode || null,
          price,
          ...(canViewCost && costPrice !== null ? { costPrice } : {}),
          reorderLevel: parsed.data.reorderLevel,
          unit: parsed.data.unit,
        },
      });
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      const target = error.meta?.target;
      return { error: Array.isArray(target) && target.includes("barcode") ? "That barcode is already used in this shop." : "That SKU is already used in this shop." };
    }
    if (error instanceof Error && error.message === "INVALID_CATEGORY") return { error: "Choose a category from this shop." };
    if (error instanceof Error && error.message === "ITEM_NOT_FOUND") return { error: "This product is no longer available." };
    throw error;
  }

  revalidatePath("/inventory");
  revalidatePath("/");
  revalidatePath("/orders/new");
  return { success: "Product updated." };
}

export async function adjustStock(
  _previousState: CreateItemState,
  formData: FormData,
): Promise<CreateItemState> {
  const user = await requireUser();
  if (!hasPermission(user, "inventory.edit")) return { error: "You don’t have permission to adjust stock." };
  const input = z.object({
    itemId: z.string().cuid(),
    direction: z.enum(["IN", "OUT"]),
    quantity: z.coerce.number().int().min(1).max(1_000_000),
    reason: z.string().trim().min(2).max(200),
  }).safeParse({
    itemId: formData.get("itemId"),
    direction: formData.get("direction"),
    quantity: formData.get("quantity"),
    reason: formData.get("reason"),
  });
  if (!input.success) return { error: "Enter a quantity and reason for this stock change." };

  const { itemId, direction, quantity, reason } = input.data;
  const signedQuantity = direction === "IN" ? quantity : -quantity;
  const result = await prisma.$transaction(async (tx) => {
    const changed = await tx.item.updateMany({
      where: {
        id: itemId,
        shopId: user.shopId,
        isActive: true,
        ...(direction === "OUT" ? { stock: { gte: quantity } } : {}),
      },
      data: { stock: { increment: signedQuantity } },
    });
    if (changed.count === 0) {
      const item = await tx.item.findFirst({ where: { id: itemId, shopId: user.shopId, isActive: true }, select: { stock: true } });
      return item ? "INSUFFICIENT_STOCK" : "ITEM_NOT_FOUND";
    }
    await tx.stockMovement.create({
      data: {
        shopId: user.shopId,
        itemId,
        type: direction === "IN" ? "ADJUST_IN" : "ADJUST_OUT",
        quantity: signedQuantity,
        reason,
        userId: user.id,
      },
    });
    return "OK";
  });

  if (result === "INSUFFICIENT_STOCK") return { error: "There is not enough stock for that adjustment." };
  if (result === "ITEM_NOT_FOUND") return { error: "This product is no longer available." };
  revalidatePath("/inventory");
  revalidatePath("/");
  return { success: "Stock updated." };
}

export async function archiveItem(
  _previousState: CreateItemState,
  formData: FormData,
): Promise<CreateItemState> {
  const user = await requireUser();
  if (!hasPermission(user, "inventory.delete")) return { error: "You don’t have permission to archive products." };
  const itemId = z.string().cuid().safeParse(formData.get("itemId"));
  if (!itemId.success) return { error: "Invalid product." };

  const archived = await prisma.item.updateMany({
    where: { id: itemId.data, shopId: user.shopId, isActive: true },
    data: { isActive: false },
  });
  if (!archived.count) return { error: "This product is no longer available." };

  revalidatePath("/inventory");
  revalidatePath("/");
  return { success: "Product archived." };
}

export async function renameCategory(
  _previousState: CreateItemState,
  formData: FormData,
): Promise<CreateItemState> {
  const user = await requireUser();
  if (!hasPermission(user, "categories.manage")) return { error: "You don’t have permission to manage categories." };
  const parsed = z.object({ id: z.string().cuid(), name: categoryNameSchema }).safeParse({
    id: formData.get("categoryId"),
    name: formData.get("name"),
  });
  if (!parsed.success) return { error: "Enter a category name between 2 and 60 characters." };
  try {
    const result = await prisma.$transaction(async (tx) => {
      const current = await tx.category.findFirst({
        where: { id: parsed.data.id, shopId: user.shopId },
        select: { id: true },
      });
      if (!current) return "NOT_FOUND" as const;
      const existing = await tx.category.findMany({ where: { shopId: user.shopId }, select: { id: true, name: true } });
      if (existing.some((category) => category.id !== current.id && categoryNameKey(category.name) === categoryNameKey(parsed.data.name))) return "DUPLICATE" as const;
      const updated = await tx.category.updateMany({
        where: { id: current.id, shopId: user.shopId },
        data: { name: parsed.data.name },
      });
      return updated.count ? "UPDATED" as const : "NOT_FOUND" as const;
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
    if (result === "NOT_FOUND") return { error: "This category is no longer available." };
    if (result === "DUPLICATE") return { error: "That category name already exists. Names ignore case and extra spaces." };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && (error.code === "P2002" || error.code === "P2034")) return { error: "That category name already exists. Names ignore case and extra spaces." };
    throw error;
  }
  revalidatePath("/categories");
  revalidatePath("/inventory");
  return { success: "Category renamed." };
}

export async function removeCategory(
  _previousState: CreateItemState,
  formData: FormData,
): Promise<CreateItemState> {
  const user = await requireUser();
  if (!hasPermission(user, "categories.manage")) return { error: "You don’t have permission to manage categories." };
  const categoryId = z.string().cuid().safeParse(formData.get("categoryId"));
  if (!categoryId.success) return { error: "Invalid category." };

  let result: "REMOVED" | "NOT_FOUND" | "HAS_ITEMS";
  try {
    result = await prisma.$transaction(async (tx) => {
      const category = await tx.category.findFirst({
        where: { id: categoryId.data, shopId: user.shopId },
        select: { _count: { select: { items: { where: { isActive: true } } } } },
      });
      if (!category) return "NOT_FOUND";
      if (category._count.items > 0) return "HAS_ITEMS";
      const removed = await tx.category.deleteMany({ where: { id: categoryId.data, shopId: user.shopId } });
      return removed.count ? "REMOVED" : "NOT_FOUND";
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2034") return { error: "Products changed at the same time. Refresh the page and try again." };
    throw error;
  }
  if (result === "NOT_FOUND") return { error: "This category is no longer available." };
  if (result === "HAS_ITEMS") return { error: "Move or archive this category’s products before removing the category." };

  revalidatePath("/categories");
  revalidatePath("/inventory");
  return { success: "Category removed." };
}
