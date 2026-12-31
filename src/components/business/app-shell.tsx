import type { ReactNode } from "react";
import { getCurrentUser } from "@/lib/auth/session";
import { AppShellClient } from "./app-shell-client";

type WorkspaceUser = { name: string; role: "OWNER" | "EMPLOYEE"; shopName: string; permissions?: string[] };

export async function AppShell({ children, user, year, orderCreate = false, breadcrumb }: { children: ReactNode; user: WorkspaceUser; year: number; orderCreate?: boolean; breadcrumb?: { parent: string; current: string } }) {
  const permissions = user.permissions ?? (user.role === "EMPLOYEE" ? (await getCurrentUser())?.permissions ?? [] : []);
  return <AppShellClient user={{ ...user, permissions }} year={year} orderCreate={orderCreate} breadcrumb={breadcrumb}>{children}</AppShellClient>;
}
