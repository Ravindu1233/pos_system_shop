"use server";

import "server-only";

import bcrypt from "bcryptjs";
import { Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireUser } from "@/lib/auth/session";
import { prisma } from "@/lib/db/prisma";
import { EMPLOYEE_PERMISSION_KEYS } from "@/lib/auth/permissions";

export type EmployeeActionState = { error?: string; success?: string } | null;

const employeeSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.email().trim().toLowerCase(),
  phone: z.string().trim().max(32),
  address: z.string().trim().max(250),
  password: z.string().min(8).max(128),
});

export async function createEmployee(_state: EmployeeActionState, formData: FormData): Promise<EmployeeActionState> {
  const owner = await requireUser();
  if (owner.role !== "OWNER") return { error: "Only the shop owner can add employees." };

  const parsed = employeeSchema.safeParse({
    name: formData.get("name"),
    email: formData.get("email"),
    phone: formData.get("phone") ?? "",
    address: formData.get("address") ?? "",
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: "Check the name, email, phone, address, and password. Passwords need at least 8 characters." };

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  try {
    await prisma.user.create({
      data: {
        shopId: owner.shopId,
        name: parsed.data.name,
        email: parsed.data.email,
        phone: parsed.data.phone || null,
        address: parsed.data.address || null,
        passwordHash,
        role: "EMPLOYEE",
        mustChangePassword: true,
      },
      select: { id: true },
    });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: "That email address is already used by an account." };
    }
    throw error;
  }

  revalidatePath("/employees");
  return { success: "Employee account created." };
}

export async function updateEmployee(_state: EmployeeActionState, formData: FormData): Promise<EmployeeActionState> {
  const owner = await requireUser();
  if (owner.role !== "OWNER") return { error: "Only the shop owner can manage employees." };

  const parsed = z.object({
    userId: z.string().cuid(),
    name: z.string().trim().min(2).max(100),
    email: z.email().trim().toLowerCase(),
    phone: z.string().trim().max(32),
    address: z.string().trim().max(250),
  }).safeParse({
    userId: formData.get("userId"),
    name: formData.get("name"),
    email: formData.get("email"),
    phone: formData.get("phone") ?? "",
    address: formData.get("address") ?? "",
  });
  if (!parsed.success) return { error: "Check the name, email, phone, and address." };

  try {
    const result = await prisma.user.updateMany({
      where: { id: parsed.data.userId, shopId: owner.shopId, role: "EMPLOYEE" },
      data: { name: parsed.data.name, email: parsed.data.email, phone: parsed.data.phone || null, address: parsed.data.address || null },
    });
    if (!result.count) return { error: "This employee is no longer available." };
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return { error: "That email address is already used by an account." };
    }
    throw error;
  }

  revalidatePath("/employees");
  revalidatePath("/profile");
  return { success: "Employee details updated." };
}

export async function resetEmployeePassword(_state: EmployeeActionState, formData: FormData): Promise<EmployeeActionState> {
  const owner = await requireUser();
  if (owner.role !== "OWNER") return { error: "Only the shop owner can manage employees." };

  const parsed = z.object({ userId: z.string().cuid(), password: z.string().min(8).max(128) }).safeParse({
    userId: formData.get("userId"),
    password: formData.get("password"),
  });
  if (!parsed.success) return { error: "Enter a temporary password with at least 8 characters." };

  const passwordHash = await bcrypt.hash(parsed.data.password, 12);
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.user.updateMany({
      where: { id: parsed.data.userId, shopId: owner.shopId, role: "EMPLOYEE" },
      data: { passwordHash, mustChangePassword: true },
    });
    if (!result.count) return false;
    await tx.session.deleteMany({ where: { userId: parsed.data.userId } });
    return true;
  });
  if (!updated) return { error: "This employee is no longer available." };

  revalidatePath("/employees");
  return { success: "Temporary password reset. The cashier must change it after signing in." };
}

export async function setEmployeeActive(_state: EmployeeActionState, formData: FormData): Promise<EmployeeActionState> {
  const owner = await requireUser();
  if (owner.role !== "OWNER") return { error: "Only the shop owner can manage employees." };

  const parsed = z.object({ userId: z.string().cuid(), isActive: z.enum(["true", "false"]) }).safeParse({
    userId: formData.get("userId"),
    isActive: formData.get("isActive"),
  });
  if (!parsed.success) return { error: "Invalid employee." };

  const isActive = parsed.data.isActive === "true";
  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.user.updateMany({
      where: { id: parsed.data.userId, shopId: owner.shopId, role: "EMPLOYEE" },
      data: { isActive },
    });
    if (!updated.count) return false;
    if (!isActive) await tx.session.deleteMany({ where: { userId: parsed.data.userId } });
    return true;
  });

  if (!result) return { error: "This employee is no longer available." };
  revalidatePath("/employees");
  return { success: isActive ? "Employee account activated." : "Employee account deactivated." };
}

export async function updateEmployeePermissions(_state: EmployeeActionState, formData: FormData): Promise<EmployeeActionState> {
  const owner = await requireUser();
  if (owner.role !== "OWNER") return { error: "Only the shop owner can change employee permissions." };

  const employeeId = z.string().cuid().safeParse(formData.get("userId"));
  const permissionValues = formData.getAll("permissions");
  const permissions = z.array(z.enum(EMPLOYEE_PERMISSION_KEYS)).max(EMPLOYEE_PERMISSION_KEYS.length).safeParse(permissionValues);
  if (!employeeId.success || !permissions.success || new Set(permissions.data).size !== permissions.data.length) {
    return { error: "Choose valid employee permissions." };
  }

  const updated = await prisma.user.updateMany({
    where: { id: employeeId.data, shopId: owner.shopId, role: "EMPLOYEE" },
    data: { permissions: permissions.data },
  });
  if (!updated.count) return { error: "This employee is no longer available." };

  revalidatePath("/employees");
  revalidatePath("/", "layout");
  return { success: "Permissions updated." };
}
