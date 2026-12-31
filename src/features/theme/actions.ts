"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/db/prisma";
import { requireUser } from "@/lib/auth/session";

const themeSchema = z.enum(["light", "dark"]);

export async function saveThemePreference(value: string): Promise<{ success: true } | { success: false }> {
  const user = await requireUser();
  const parsed = themeSchema.safeParse(value);
  if (!parsed.success) return { success: false };

  try {
    await prisma.user.update({
      where: { id: user.id },
      data: { theme: parsed.data === "dark" ? "DARK" : "LIGHT" },
    });
    revalidatePath("/", "layout");
    return { success: true };
  } catch {
    return { success: false };
  }
}
