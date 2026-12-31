"use server";

import bcrypt from "bcryptjs";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { z } from "zod";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/prisma";
import { createSession, deleteCurrentSession, requireUser } from "@/lib/auth/session";

const loginSchema = z.object({
  email: z.email().trim().toLowerCase(),
  password: z.string().min(1),
});

export type LoginState = { error?: string } | null;

const FAILED_LOGIN_LIMIT = 5;
const FAILED_LOGIN_WINDOW_MS = 15 * 60 * 1000;
const failedLoginAttempts = new Map<string, { count: number; expiresAt: number }>();

function attemptKey(value: string) {
  return createHash("sha256").update(value).digest("hex");
}

function isRateLimited(keys: string[], now: number) {
  for (const key of keys) {
    const attempt = failedLoginAttempts.get(key);
    if (!attempt || attempt.expiresAt <= now) {
      failedLoginAttempts.delete(key);
      continue;
    }
    if (attempt.count >= FAILED_LOGIN_LIMIT) return true;
  }
  return false;
}

function recordFailedLogin(keys: string[], now: number) {
  for (const key of keys) {
    const previous = failedLoginAttempts.get(key);
    const attempt = previous && previous.expiresAt > now
      ? { ...previous, count: previous.count + 1 }
      : { count: 1, expiresAt: now + FAILED_LOGIN_WINDOW_MS };
    failedLoginAttempts.set(key, attempt);
  }
  if (failedLoginAttempts.size > 10_000) {
    for (const key of failedLoginAttempts.keys()) {
      failedLoginAttempts.delete(key);
      if (failedLoginAttempts.size <= 8_000) break;
    }
  }
}

export async function login(_previousState: LoginState, formData: FormData): Promise<LoginState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
  });

  if (!parsed.success) return { error: "Enter a valid email and password." };

  const requestHeaders = await headers();
  const forwardedFor = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim();
  const clientIp = forwardedFor || requestHeaders.get("x-real-ip")?.trim();
  const keys = [attemptKey(`email:${parsed.data.email}`), ...(clientIp ? [attemptKey(`ip:${clientIp}`)] : [])];
  const now = Date.now();
  if (isRateLimited(keys, now)) return { error: "Too many sign-in attempts. Try again in 15 minutes." };

  const user = await prisma.user.findUnique({
    where: { email: parsed.data.email },
    select: {
      id: true,
      passwordHash: true,
      isActive: true,
      mustChangePassword: true,
      role: true,
      shop: { select: { isActive: true } },
    },
  });

  const passwordMatches = user
    ? await bcrypt.compare(parsed.data.password, user.passwordHash)
    : false;

  if (!user || !passwordMatches || !user.isActive || !user.shop.isActive) {
    recordFailedLogin(keys, now);
    return { error: "Email or password is incorrect." };
  }

  for (const key of keys) failedLoginAttempts.delete(key);
  await createSession(user.id);
  redirect(user.mustChangePassword ? "/change-password" : user.role === "EMPLOYEE" ? "/orders/new" : "/");
}

export type ChangePasswordState = { error?: string } | null;

export async function changeTemporaryPassword(_previousState: ChangePasswordState, formData: FormData): Promise<ChangePasswordState> {
  const user = await requireUser({ allowPasswordChange: true });
  const parsed = z.object({
    password: z.string().min(8).max(128),
    confirmation: z.string().min(8).max(128),
  }).safeParse({
    password: formData.get("password"),
    confirmation: formData.get("confirmation"),
  });
  if (!parsed.success) return { error: "Choose a password with at least 8 characters." };
  if (parsed.data.password !== parsed.data.confirmation) return { error: "The passwords do not match." };

  const current = await prisma.user.findFirst({
    where: { id: user.id, shopId: user.shopId, isActive: true, mustChangePassword: true },
    select: { passwordHash: true },
  });
  if (!current) return { error: "This account no longer needs a password change." };
  if (await bcrypt.compare(parsed.data.password, current.passwordHash)) {
    return { error: "Choose a password different from your temporary password." };
  }

  const updated = await prisma.user.updateMany({
    where: { id: user.id, shopId: user.shopId, isActive: true, mustChangePassword: true },
    data: { passwordHash: await bcrypt.hash(parsed.data.password, 12), mustChangePassword: false },
  });
  if (!updated.count) return { error: "This account no longer needs a password change." };
  redirect(user.role === "EMPLOYEE" ? "/orders/new" : "/");
}

export async function logout() {
  await deleteCurrentSession();
  redirect("/login");
}
