import "server-only";

import type { User } from "@prisma/client";
import { OrderStatus } from "@prisma/client";
import { prisma } from "@/lib/db/prisma";
import { hasPermission } from "@/lib/auth/permissions";

type Actor = Pick<User, "id" | "shopId" | "role" | "permissions">;

export async function getOrdersForUser(user: Actor) {
  return prisma.order.findMany({
    where: {
      shopId: user.shopId,
      ...(user.role === "EMPLOYEE" && !hasPermission(user, "sales.viewAll") ? { createdById: user.id } : {}),
      status: { in: [OrderStatus.COMPLETED, OrderStatus.CANCELLED, OrderStatus.VOIDED] },
    },
    orderBy: { createdAt: "desc" },
    take: 200,
    select: {
      id: true,
      orderNo: true,
      status: true,
      customerName: true,
      total: true,
      createdAt: true,
      createdBy: { select: { name: true } },
      items: { select: { itemId: true, name: true, quantity: true } },
    },
  });
}

export async function getOrderForUser(user: Actor, orderId: string) {
  return prisma.order.findFirst({
    where: {
      id: orderId,
      shopId: user.shopId,
      ...(user.role === "EMPLOYEE" && !hasPermission(user, "sales.viewAll") ? { createdById: user.id } : {}),
    },
    include: {
      createdBy: { select: { name: true } },
      discount: { select: { name: true } },
      offer: { select: { name: true } },
      items: {
        orderBy: { name: "asc" },
        select: { id: true, itemId: true, name: true, quantity: true, unitPrice: true, lineTotal: true },
      },
      payments: { orderBy: { createdAt: "asc" } },
      returns: { orderBy: { createdAt: "asc" }, include: { user: { select: { name: true } }, items: { include: { orderItem: { select: { name: true } } } } } },
    },
  });
}
