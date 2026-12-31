import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/db/prisma";
import { hasPermission, type EmployeePermission } from "@/lib/auth/permissions";

const COOKIE_NAME = "pos_session";
const SESSION_LIFETIME_MS = 14 * 24 * 60 * 60 * 1000;

function hashToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export async function createSession(userId: string) {
  const token = randomBytes(32).toString("base64url");
  const expiresAt = new Date(Date.now() + SESSION_LIFETIME_MS);

  await prisma.session.create({
    data: { tokenHash: hashToken(token), userId, expiresAt },
  });

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function getCurrentUser() {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(token) },
    include: {
      user: {
        select: {
          id: true,
          shopId: true,
          name: true,
          email: true,
          phone: true,
          address: true,
          role: true,
          isActive: true,
          mustChangePassword: true,
          theme: true,
          permissions: true,
          shop: { select: { id: true, name: true, address: true, phone: true, receiptFooterMessage: true, currencyCode: true, taxEnabled: true, taxRateBps: true, isActive: true } },
        },
      },
    },
  });

  if (
    !session ||
    session.expiresAt <= new Date() ||
    !session.user.isActive ||
    !session.user.shop.isActive
  ) {
    return null;
  }

  return session.user;
}

export async function requireUser(options: { allowPasswordChange?: boolean } = {}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.mustChangePassword && !options.allowPasswordChange) redirect("/change-password");
  return user;
}

export async function requireOwner(redirectTo = "/orders") {
  const user = await requireUser();
  if (user.role !== "OWNER") redirect(redirectTo);
  return user;
}

export async function requirePermission(permission: EmployeePermission, redirectTo = "/orders/new") {
  const user = await requireUser();
  if (!hasPermission(user, permission)) redirect(redirectTo);
  return user;
}

export async function deleteCurrentSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;

  if (token) {
    await prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }

  cookieStore.delete(COOKIE_NAME);
}
