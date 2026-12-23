import type { ReactNode } from "react";
import { AppShellClient } from "./app-shell-client";

type WorkspaceUser = { name: string; role: "OWNER" | "EMPLOYEE"; shopName: string };

export async function AppShell({ children, user, year, orderCreate = false }: { children: ReactNode; user: WorkspaceUser; year: number; orderCreate?: boolean }) {
  return <AppShellClient user={user} year={year} orderCreate={orderCreate}>{children}</AppShellClient>;
}
