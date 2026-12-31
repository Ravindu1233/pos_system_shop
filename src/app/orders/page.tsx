import { AppShell } from "@/components/business/app-shell";
import { OrdersBrowser } from "@/features/orders/orders-browser";
import { getOrdersForUser } from "@/features/orders/queries";
import { requireUser } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/permissions";

export const instant = false;

export default async function OrdersPage() {
  const user = await requireUser();
  const orders = await getOrdersForUser(user);

  return (
    <AppShell user={{ name: user.name, role: user.role, shopName: user.shop.name }} year={new Date().getFullYear()}>
      <OrdersBrowser orders={orders} currencyCode={user.shop.currencyCode} canViewAllSales={hasPermission(user, "sales.viewAll")} />
    </AppShell>
  );
}
