export const EMPLOYEE_PERMISSION_KEYS = [
  "inventory.add",
  "inventory.edit",
  "inventory.delete",
  "inventory.viewCost",
  "sales.customDiscount",
  "sales.refundCancel",
  "sales.viewAll",
  "categories.manage",
  "reports.view",
] as const;

export type EmployeePermission = (typeof EMPLOYEE_PERMISSION_KEYS)[number];

export const EMPLOYEE_PERMISSION_GROUPS: { label: string; permissions: { key: EmployeePermission; label: string }[] }[] = [
  { label: "Inventory", permissions: [
    { key: "inventory.add", label: "Add items" },
    { key: "inventory.edit", label: "Edit items and adjust stock" },
    { key: "inventory.delete", label: "Archive items" },
    { key: "inventory.viewCost", label: "View cost prices and profit" },
  ] },
  { label: "Sales", permissions: [
    { key: "sales.customDiscount", label: "Apply custom discounts" },
    { key: "sales.refundCancel", label: "Refund or cancel sales" },
    { key: "sales.viewAll", label: "View all employees’ sales" },
  ] },
  { label: "Management", permissions: [
    { key: "categories.manage", label: "Manage categories" },
    { key: "reports.view", label: "View reports" },
  ] },
];

export function hasPermission(user: { role: string; permissions: readonly string[] }, permission: EmployeePermission) {
  return user.role === "OWNER" || user.permissions.includes(permission);
}
