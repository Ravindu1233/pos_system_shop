import type { ReactNode } from "react";
import { AppShellClient } from "./app-shell-client";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

type WorkspaceUser = { name: string; role: "OWNER" | "EMPLOYEE"; shopName: string };

export async function AppShell({ children, user, year, orderCreate = false }: { children: ReactNode; user: WorkspaceUser; year: number; orderCreate?: boolean }) {
  const sessionUser = await requireUser();
  const pendingOrders = await prisma.order.count({
    where: {
      shopId: sessionUser.shopId,
      status: "PENDING",
      ...(sessionUser.role === "EMPLOYEE" ? { createdById: sessionUser.id } : {}),
    },
  });

  return <AppShellClient user={user} year={year} orderCreate={orderCreate} pendingOrders={pendingOrders}>{children}</AppShellClient>;
}
