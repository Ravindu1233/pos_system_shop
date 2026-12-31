import { AppShell } from "@/components/business/app-shell";
import { ProfileManager } from "@/features/profile/profile-manager";
import { requireUser } from "@/lib/auth/session";

export const instant = false;

export default async function ProfilePage() {
  const user = await requireUser();
  return <AppShell user={{ name: user.name, role: user.role, shopName: user.shop.name }} year={new Date().getFullYear()}><ProfileManager profile={{ name: user.name, email: user.email, phone: user.phone, address: user.address, role: user.role, shopName: user.shop.name }} /></AppShell>;
}
