"use client";

import { useMemo, useState } from "react";
import { useActionState } from "react";
import Link from "next/link";
import { ItemForm } from "./item-form";
import { adjustStock, archiveItem, createCategory, updateItem } from "./actions";
import type { EmployeePermission } from "@/lib/auth/permissions";

type InventoryItem = {
  id: string;
  name: string;
  sku: string;
  barcode: string | null;
  price: number;
  costPrice?: number;
  stock: number;
  reorderLevel: number;
  unit: string;
  category: { id: string; name: string } | null;
};
type Category = { id: string; name: string };
const PAGE_SIZE = 25;

function Icon({ name }: { name: string }) {
  const paths: Record<string, string> = {
    boxes: "M12 3 3 8l9 5 9-5-9-5zM3 8v8l9 5 9-5V8M12 13v8M7.5 5.5l9 5",
    folder: "M3 6h7l2 2h9v10H3zM3 9h18",
    search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.4-4.4",
    sort: "M8 4v16M4 8l4-4 4 4M16 20V4m-4 12 4 4 4-4",
    package: "m12 3 9 5-9 5-9-5 9-5zM3 8v9l9 5 9-5V8M12 13v9",
    adjust: "M12 3 4 7.5v9L12 21l8-4.5v-9L12 3zM4 7.5l8 4.5 8-4.5M12 12v9",
    edit: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z",
    delete: "M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6",
    plus: "M12 5v14M5 12h14",
  };
  return <svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name] ?? paths.package} /></svg>;
}

function money(amount: number, currencyCode: string) {
  const digits = new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).resolvedOptions().maximumFractionDigits ?? 2;
  return new Intl.NumberFormat("en-LK", { style: "currency", currency: currencyCode }).format(amount / 10 ** digits);
}

export function InventoryBrowser({
  items,
  categories,
  initialCategoryId,
  currencyCode,
  owner,
  permissions,
}: {
  items: InventoryItem[];
  categories: Category[];
  initialCategoryId: string;
  currencyCode: string;
  owner: boolean;
  permissions: string[];
}) {
  const allowed = (permission: EmployeePermission) => owner || permissions.includes(permission);
  const canAdd = allowed("inventory.add");
  const canEdit = allowed("inventory.edit");
  const canDelete = allowed("inventory.delete");
  const canViewCost = allowed("inventory.viewCost");
  const canManageCategories = allowed("categories.manage");
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState(initialCategoryId);
  const [lowStockOnly, setLowStockOnly] = useState(false);
  const [sort, setSort] = useState("name");
  const [page, setPage] = useState(1);
  const [formOpen, setFormOpen] = useState(false);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [adjustingItem, setAdjustingItem] = useState<InventoryItem | null>(null);
  const [archivingItem, setArchivingItem] = useState<InventoryItem | null>(null);
  const lowStock = items.filter((item) => item.stock <= item.reorderLevel).length;

  const visibleItems = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return items
      .filter((item) => categoryFilter === "all" || item.category?.id === categoryFilter)
      .filter((item) => !query || item.name.toLocaleLowerCase().includes(query) || item.sku.toLocaleLowerCase().includes(query) || item.barcode?.toLocaleLowerCase().includes(query))
      .filter((item) => !lowStockOnly || item.stock <= item.reorderLevel)
      .sort((a, b) => {
        if (sort === "stock-asc") return a.stock - b.stock || a.name.localeCompare(b.name);
        if (sort === "stock-desc") return b.stock - a.stock || a.name.localeCompare(b.name);
        if (sort === "price-asc") return a.price - b.price || a.name.localeCompare(b.name);
        if (sort === "price-desc") return b.price - a.price || a.name.localeCompare(b.name);
        return a.name.localeCompare(b.name);
      });
  }, [items, search, categoryFilter, lowStockOnly, sort]);
  const pageCount = Math.max(1, Math.ceil(visibleItems.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const pageItems = visibleItems.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  return <>
    <header className="page-header">
      <div><h1>Inventory</h1><p>Products, prices, and stock levels in one place.</p></div>
      <div className="inventory-header-actions">{canManageCategories && <button className="button-outline" onClick={() => setCategoriesOpen(true)}><Icon name="folder" /> Manage categories</button>}{canAdd && <button className="button-primary" onClick={() => setFormOpen(true)}><Icon name="plus" /> Add item</button>}{!canManageCategories && !canAdd && !canEdit && !canDelete && <span className="view-only-label">View only</span>}</div>
    </header>

    <div className="inventory-summary" aria-label="Inventory summary">
      <span><Icon name="boxes" /><strong>{items.length}</strong> total items</span>
      <button type="button" className={`inventory-attention-filter ${lowStockOnly ? "active" : ""}`} aria-pressed={lowStockOnly} disabled={lowStock === 0} onClick={() => { setLowStockOnly((current) => !current); setPage(1); }}><strong>{lowStock}</strong> at/below reorder level</button>
    </div>

    <section className="inventory-panel" aria-label="Item catalogue">
      <div className="inventory-toolbar">
        <label className="inventory-search"><Icon name="search" /><span className="sr-only">Search inventory</span><input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Search name or SKU..." /></label>
        <label className="inventory-sort"><Icon name="sort" /><span className="sr-only">Sort items</span><select value={sort} onChange={(event) => { setSort(event.target.value); setPage(1); }}><option value="name">Name: A–Z</option><option value="stock-asc">Stock: Low to high</option><option value="stock-desc">Stock: High to low</option><option value="price-asc">Price: Low to high</option><option value="price-desc">Price: High to low</option></select></label>
      </div>
      <div className="category-chips" aria-label="Filter by category">
        <button className={categoryFilter === "all" ? "active" : ""} onClick={() => { setCategoryFilter("all"); setPage(1); }}>All items <span>{items.length}</span></button>
        {categories.map((category) => <button key={category.id} className={categoryFilter === category.id ? "active" : ""} onClick={() => { setCategoryFilter(category.id); setPage(1); }}>{category.name} <span>{items.filter((item) => item.category?.id === category.id).length}</span></button>)}
      </div>
      <div className="inventory-results-meta"><span>{visibleItems.length} {visibleItems.length === 1 ? "item" : "items"}{lowStockOnly ? " at/below reorder level" : ""}</span>{(search || categoryFilter !== "all" || lowStockOnly) && <button onClick={() => { setSearch(""); setCategoryFilter("all"); setLowStockOnly(false); setPage(1); }}>Clear filters</button>}</div>
      {visibleItems.length === 0 ? <div className="inventory-empty"><div className="empty-state"><Icon name="package" /><strong>{items.length ? "No items found" : "No items yet"}</strong><p>{items.length ? "Try a different search or category filter." : "Add your first product to get started."}</p></div></div> : <>
        <div className="inventory-cards">{pageItems.map((item) => <article className="inventory-card" key={item.id}><div className="inventory-card-top"><span className="item-image"><Icon name="package" /></span><div className="inventory-card-copy"><Link className="inventory-item-link" href={"/inventory/" + item.id}><h2>{item.name}</h2></Link><p>{item.category?.name ?? "Uncategorized"}</p><small>{item.sku}</small></div><StockBadge item={item} /></div><div className="inventory-card-details"><div><span>Selling price</span><strong>{money(item.price, currencyCode)}</strong></div>{canViewCost && item.costPrice !== undefined && <div><span>Cost price</span><strong>{money(item.costPrice, currencyCode)}</strong></div>}<div><span>Stock</span><strong>{item.stock} {item.unit}</strong></div></div><div className="inventory-card-footer"><span>Reorder at {item.reorderLevel} {item.unit}</span>{(canEdit || canDelete) && <ItemActions item={item} compact canEdit={canEdit} canDelete={canDelete} onAdjust={() => setAdjustingItem(item)} onEdit={() => setEditingItem(item)} onArchive={() => setArchivingItem(item)} />}</div></article>)}</div>
        <div className="inventory-table-scroll"><table className="inventory-table"><thead><tr><th>Item</th><th>Category</th><th>SKU</th><th>Selling price</th>{canViewCost && <th>Cost price</th>}<th>Stock</th><th>Status</th><th><span className="sr-only">Actions</span></th></tr></thead><tbody>{pageItems.map((item) => <tr key={item.id}><td><Link className="table-item" href={"/inventory/" + item.id}><span className="item-image"><Icon name="package" /></span><strong>{item.name}</strong></Link></td><td>{item.category?.name ?? "Uncategorized"}</td><td className="sku-cell">{item.sku}</td><td className="price-cell">{money(item.price, currencyCode)}</td>{canViewCost && item.costPrice !== undefined && <td>{money(item.costPrice, currencyCode)}</td>}<td className="stock-number">{item.stock} {item.unit}</td><td><StockBadge item={item} /></td><td>{(canEdit || canDelete) && <ItemActions item={item} compact canEdit={canEdit} canDelete={canDelete} onAdjust={() => setAdjustingItem(item)} onEdit={() => setEditingItem(item)} onArchive={() => setArchivingItem(item)} />}</td></tr>)}</tbody></table></div>
        {pageCount > 1 && <nav className="inventory-pagination" aria-label="Inventory pagination"><span>Showing {(currentPage - 1) * PAGE_SIZE + 1}–{Math.min(currentPage * PAGE_SIZE, visibleItems.length)} of {visibleItems.length}</span><div><button type="button" className="button-outline" disabled={currentPage === 1} onClick={() => setPage((current) => Math.max(1, current - 1))}>Previous</button><span>Page {currentPage} of {pageCount}</span><button type="button" className="button-outline" disabled={currentPage === pageCount} onClick={() => setPage((current) => Math.min(pageCount, current + 1))}>Next</button></div></nav>}
      </>}
    </section>
    <ItemForm categories={categories} currencyCode={currencyCode} canViewCost={canViewCost} open={formOpen} onClose={() => setFormOpen(false)} />
    {editingItem && <ItemEditor item={editingItem} categories={categories} currencyCode={currencyCode} canViewCost={canViewCost} onClose={() => setEditingItem(null)} />}
    {adjustingItem && <StockDialog item={adjustingItem} onClose={() => setAdjustingItem(null)} />}
    {archivingItem && <ArchiveDialog item={archivingItem} onClose={() => setArchivingItem(null)} />}
    {canManageCategories && categoriesOpen && <CategoryDialog categories={categories} onClose={() => setCategoriesOpen(false)} />}
  </>;
}

function ItemActions({ item, onAdjust, onEdit, onArchive, canEdit, canDelete, compact = false }: { item: InventoryItem; onAdjust: () => void; onEdit: () => void; onArchive: () => void; canEdit: boolean; canDelete: boolean; compact?: boolean }) {
  return <div className={`item-actions ${compact ? "compact" : ""}`}>
    {canEdit && <><button type="button" onClick={onAdjust} aria-label={`Adjust stock for ${item.name}`} title="Adjust stock"><Icon name="adjust" />{!compact && <span>Stock</span>}</button><button type="button" onClick={onEdit} aria-label={`Edit ${item.name}`} title="Edit item"><Icon name="edit" />{!compact && <span>Edit</span>}</button></>}
    {canDelete && <button type="button" className="delete-item-button" onClick={onArchive} aria-label={`Archive ${item.name}`} title="Archive item"><Icon name="delete" />{!compact && <span>Archive</span>}</button>}
  </div>;
}

function ItemEditor({ item, categories, currencyCode, canViewCost, onClose }: { item: InventoryItem; categories: Category[]; currencyCode: string; canViewCost: boolean; onClose: () => void }) {
  const [state, action, pending] = useActionState(updateItem, null);
  const digits = new Intl.NumberFormat("en", { style: "currency", currency: currencyCode }).resolvedOptions().maximumFractionDigits ?? 2;
  const major = (amount: number) => (amount / 10 ** digits).toFixed(digits);
  return <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="inventory-dialog" role="dialog" aria-modal="true" aria-labelledby="edit-item-title"><header className="inventory-dialog-header"><button type="button" className="dialog-close" onClick={onClose} aria-label="Close">×</button><h2 id="edit-item-title">Edit item</h2><p>Update product information. Use Stock to change quantity.</p></header><form action={action} className="item-form"><input type="hidden" name="itemId" value={item.id} /><div className="inventory-form-grid">
    <label className="inventory-field">Item name<input className="inventory-control" name="name" required minLength={2} maxLength={120} defaultValue={item.name} /></label>
    <label className="inventory-field">Category<select className="inventory-control" name="categoryId" defaultValue={item.category?.id ?? ""}><option value="">Uncategorized</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
    <label className="inventory-field">SKU<input className="inventory-control" name="sku" required maxLength={40} defaultValue={item.sku} /></label>
    <label className="inventory-field"><span>Barcode <small>(optional)</small></span><input className="inventory-control" name="barcode" maxLength={80} defaultValue={item.barcode ?? ""} placeholder="Scan or enter barcode" /></label>
    <label className="inventory-field">Selling price ({currencyCode})<input className="inventory-control" name="price" required inputMode="decimal" defaultValue={major(item.price)} /></label>
    {canViewCost && <label className="inventory-field">Cost price ({currencyCode})<input className="inventory-control" name="costPrice" inputMode="decimal" defaultValue={major(item.costPrice ?? 0)} /></label>}
    <label className="inventory-field">Reorder level<input className="inventory-control" name="reorderLevel" type="number" min="0" step="1" defaultValue={item.reorderLevel} required /></label>
    <label className="inventory-field">Unit<input className="inventory-control" name="unit" maxLength={20} defaultValue={item.unit} required /></label>
    </div>{state?.error && <p className="field-error form-error" role="alert">{state.error}</p>}{state?.success && <p className="field-success" role="status">{state.success}</p>}<footer className="inventory-dialog-footer"><button type="button" className="button-outline" onClick={onClose}>Cancel</button><button type="submit" className="button-primary" disabled={pending}>{pending ? "Saving…" : "Save changes"}</button></footer></form></section></div>;
}

function StockDialog({ item, onClose }: { item: InventoryItem; onClose: () => void }) {
  const [state, action, pending] = useActionState(adjustStock, null);
  return <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="inventory-dialog stock-dialog" role="dialog" aria-modal="true" aria-labelledby="stock-dialog-title"><header className="inventory-dialog-header"><button type="button" className="dialog-close" onClick={onClose} aria-label="Close">×</button><h2 id="stock-dialog-title">Adjust stock</h2><p>{item.name} · currently {item.stock} {item.unit}</p></header><form action={action} className="item-form"><input type="hidden" name="itemId" value={item.id} /><label className="inventory-field">Adjustment<select className="inventory-control" name="direction"><option value="IN">Add stock</option><option value="OUT">Remove stock</option></select></label><label className="inventory-field">Quantity<input className="inventory-control" type="number" name="quantity" min="1" step="1" required placeholder="1" /></label><label className="inventory-field">Reason<input className="inventory-control" name="reason" required minLength={2} maxLength={200} placeholder="Restock, damage, correction…" /></label>{state?.error && <p className="field-error form-error" role="alert">{state.error}</p>}{state?.success && <p className="field-success" role="status">{state.success}</p>}<footer className="inventory-dialog-footer"><button type="button" className="button-outline" onClick={onClose}>Cancel</button><button type="submit" className="button-primary" disabled={pending}>{pending ? "Saving…" : "Save adjustment"}</button></footer></form></section></div>;
}

function ArchiveDialog({ item, onClose }: { item: InventoryItem; onClose: () => void }) {
  const [state, action, pending] = useActionState(archiveItem, null);
  return <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="inventory-dialog archive-dialog" role="dialog" aria-modal="true" aria-labelledby="archive-dialog-title"><header className="inventory-dialog-header"><button type="button" className="dialog-close" onClick={onClose} aria-label="Close">×</button><h2 id="archive-dialog-title">Archive {item.name}?</h2><p>The product will leave active inventory, while past sales and stock history stay intact.</p></header><form action={action} className="item-form"><input type="hidden" name="itemId" value={item.id} />{state?.error && <p className="field-error form-error" role="alert">{state.error}</p>}{state?.success && <p className="field-success" role="status">{state.success}</p>}<footer className="inventory-dialog-footer"><button type="button" className="button-outline" onClick={onClose}>Cancel</button><button type="submit" className="button-primary archive-confirm" disabled={pending}>{pending ? "Archiving…" : "Archive item"}</button></footer></form></section></div>;
}

function CategoryDialog({ categories, onClose }: { categories: Category[]; onClose: () => void }) {
  const [state, action, pending] = useActionState(createCategory, null);
  return <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}><section className="inventory-dialog category-dialog" role="dialog" aria-modal="true" aria-labelledby="category-dialog-title"><header className="inventory-dialog-header"><button type="button" className="dialog-close" onClick={onClose} aria-label="Close">×</button><h2 id="category-dialog-title">Manage categories</h2><p>Group products so they are easier to find.</p></header><div className="category-dialog-body"><ul>{categories.map((category) => <li key={category.id}>{category.name}</li>)}</ul><form action={action} className="category-form"><label htmlFor="new-category">New category</label><input id="new-category" name="name" required minLength={2} maxLength={60} placeholder="e.g. Stationery" />{state?.error && <p className="field-error" role="alert">{state.error}</p>}{state?.success && <p className="field-success" role="status">{state.success}</p>}<button className="button-primary" type="submit" disabled={pending}>{pending ? "Saving…" : "Add category"}</button></form></div></section></div>;
}

function StockBadge({ item }: { item: Pick<InventoryItem, "stock" | "reorderLevel"> }) {
  const state = item.stock <= item.reorderLevel ? "low" : "in";
  return <span className={`stock-badge stock-${state}`}><span />{state === "low" ? "Low stock" : "In stock"}</span>;
}
