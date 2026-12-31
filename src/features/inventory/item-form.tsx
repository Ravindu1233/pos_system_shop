"use client";

import { useActionState } from "react";
import { createItem } from "./actions";

type CategoryOption = { id: string; name: string };

export function ItemForm({
  categories,
  currencyCode,
  canViewCost,
  open,
  onClose,
}: {
  categories: CategoryOption[];
  currencyCode: string;
  canViewCost: boolean;
  open: boolean;
  onClose: () => void;
}) {
  const [state, action, pending] = useActionState(createItem, null);
  if (!open) return null;

  return (
    <div className="dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="inventory-dialog" role="dialog" aria-modal="true" aria-labelledby="add-item-title">
        <header className="inventory-dialog-header">
          <button type="button" className="dialog-close" onClick={onClose} aria-label="Close">×</button>
          <h2 id="add-item-title">Add item</h2>
          <p>Add a product and its starting stock to your inventory.</p>
        </header>
        <form action={action} className="item-form">
          <div className="inventory-form-grid">
            <label className="inventory-field">Item name<input className="inventory-control" name="name" required minLength={2} maxLength={120} placeholder="A4 Copy Paper" /></label>
            <label className="inventory-field">Category<select className="inventory-control" name="categoryId" defaultValue=""><option value="">Uncategorized</option>{categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
            <label className="inventory-field">SKU<input className="inventory-control" name="sku" required maxLength={40} placeholder="KB-0026" /></label>
            <label className="inventory-field"><span>Barcode <small>(optional)</small></span><input className="inventory-control" name="barcode" maxLength={80} placeholder="Scan or enter barcode" /></label>
            <label className="inventory-field">Selling price ({currencyCode})<input className="inventory-control" name="price" required inputMode="decimal" placeholder="0.00" /></label>
            {canViewCost && <label className="inventory-field">Cost price ({currencyCode})<input className="inventory-control" name="costPrice" inputMode="decimal" defaultValue="0" /></label>}
            <label className="inventory-field">Current stock<input className="inventory-control" name="stock" type="number" min="0" step="1" defaultValue="0" required /></label>
            <label className="inventory-field">Reorder level<input className="inventory-control" name="reorderLevel" type="number" min="0" step="1" defaultValue="5" required /></label>
            <label className="inventory-field">Unit<input className="inventory-control" name="unit" defaultValue="pcs" maxLength={20} required placeholder="pcs, box, kg" /></label>
          </div>
          {state?.error && <p className="field-error form-error" role="alert">{state.error}</p>}
          {state?.success && <p className="field-success" role="status">{state.success}</p>}
          <footer className="inventory-dialog-footer">
            <button type="button" className="button-outline" onClick={onClose}>Cancel</button>
            <button type="submit" className="button-primary" disabled={pending}>{pending ? "Saving…" : "Add item"}</button>
          </footer>
        </form>
      </section>
    </div>
  );
}
