"use server";

import "server-only";
import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";

export type ProfileState = { error?: string; success?: string } | null;

export async function updateProfile(_state: ProfileState, formData: FormData): Promise<ProfileState> {
  const user = await requireUser();
  const parsed = z.object({ name: z.string().trim().min(2).max(100), email: z.email().trim().toLowerCase(), phone: z.string().trim().max(32) }).safeParse({
    name: formData.get("name"), email: formData.get("email"), phone: formData.get("phone") ?? "",
  });
  if (!parsed.success) return { error: "Enter a valid name, email address, and phone number." };
  try {
    await prisma.user.update({ where: { id: user.id }, data: { name: parsed.data.name, email: parsed.data.email, phone: parsed.data.phone || null } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { error: "That email address is already used by another account." };
    throw error;
  }
  revalidatePath("/profile"); revalidatePath("/");
  return { success: "Profile updated." };
}

export async function changePassword(_state: ProfileState, formData: FormData): Promise<ProfileState> {
  const user = await requireUser();
  const parsed = z.object({ currentPassword: z.string().min(1).max(128), newPassword: z.string().min(8).max(128), confirmPassword: z.string().min(8).max(128) }).safeParse({
    currentPassword: formData.get("currentPassword"), newPassword: formData.get("newPassword"), confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return { error: "Enter your current password and a new password with at least 8 characters." };
  if (parsed.data.newPassword !== parsed.data.confirmPassword) return { error: "The new passwords do not match." };
  const account = await prisma.user.findUnique({ where: { id: user.id }, select: { passwordHash: true } });
  if (!account || !await bcrypt.compare(parsed.data.currentPassword, account.passwordHash)) return { error: "Your current password is incorrect." };
  const passwordHash = await bcrypt.hash(parsed.data.newPassword, 12);
  await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
  revalidatePath("/profile");
  return { success: "Password changed." };
}
