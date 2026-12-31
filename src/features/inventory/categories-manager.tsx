"use client";

import { useState, useActionState } from "react";
import Link from "next/link";
import { createCategory, removeCategory, renameCategory } from "./actions";

type Category = { id: string; name: string; _count: { items: number } };

function Icon({ name }: { name: "tag" | "edit" | "delete" | "plus" | "package" }) {
  const paths = {
    tag: "M20 13 11 22l-9-9V2h11l7 7a3 3 0 0 1 0 4zM7 7h.01",
    edit: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L8 18l-4 1 1-4z",
    delete: "M3 6h18M8 6V4h8v2m3 0-1 14H6L5 6m4 4v6m6-6v6",
    plus: "M12 5v14M5 12h14",
    package: "m12 3 9 5-9 5-9-5 9-5zM3 8v9l9 5 9-5V8M12 13v9",
  };
  return <svg width="20" height="20" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d={paths[name]} /></svg>;
}

export function CategoriesManager({ categories, owner }: { categories: Category[]; owner: boolean }) {
  const [state, action, pending] = useActionState(createCategory, null);

  return <>
    <header className="page-header"><div><h1>Categories</h1><p>Keep your product catalogue organized.</p></div></header>
    {owner && <section className="panel category-create-panel" id="new-category"><div className="panel-heading"><div><h2>Add a category</h2><p>Use categories to group products in your inventory and checkout.</p></div></div><form className="category-create-form" action={action}><label htmlFor="category-name">Category name</label><div><input id="category-name" name="name" required minLength={2} maxLength={60} placeholder="e.g. Stationery" /><button type="submit" className="button-primary" disabled={pending}><Icon name="plus" />{pending ? "Saving…" : "Add category"}</button></div>{state?.error && <p className="field-error" role="alert">{state.error}</p>}{state?.success && <p className="field-success" role="status">{state.success}</p>}</form></section>}
    <section className="panel category-list-panel"><div className="panel-heading"><div><h2>Shop categories <span className="count-badge">{categories.length}</span></h2><p>Move or archive active products before removing a category.</p></div></div>{categories.length ? <div className="category-list">{categories.map((category) => <CategoryRow key={category.id} category={category} owner={owner} />)}</div> : <div className="inventory-empty"><div className="empty-state"><Icon name="tag" /><strong>No categories yet</strong><p>Add your first category above.</p></div></div>}</section>
  </>;
}

function CategoryRow({ category, owner }: { category: Category; owner: boolean }) {
  const [editing, setEditing] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [editState, editAction, editPending] = useActionState(renameCategory, null);
  const [deleteState, deleteAction, deletePending] = useActionState(removeCategory, null);

  return <div className="category-row"><span className="category-icon"><Icon name="tag" /></span><div className="category-copy">{editing ? <form className="category-rename-form" action={editAction}><input type="hidden" name="categoryId" value={category.id} /><label className="sr-only" htmlFor={`category-${category.id}`}>Category name</label><input id={`category-${category.id}`} name="name" defaultValue={category.name} required minLength={2} maxLength={60} autoFocus /><button className="button-primary" type="submit" disabled={editPending}>{editPending ? "Saving…" : "Save"}</button><button className="button-outline" type="button" onClick={() => setEditing(false)}>Cancel</button>{editState?.error && <small className="field-error" role="alert">{editState.error}</small>}{editState?.success && <small className="field-success" role="status">{editState.success}</small>}</form> : <><strong>{category.name}</strong><Link className="category-count-link" href={`/inventory?category=${encodeURIComponent(category.id)}`} aria-label={`View ${category._count.items} ${category._count.items === 1 ? "item" : "items"} in ${category.name} in inventory`}>{category._count.items} {category._count.items === 1 ? "item" : "items"}</Link></>}{deleteState?.error && <small className="field-error" role="alert">{deleteState.error}</small>}{deleteState?.success && <small className="field-success" role="status">{deleteState.success}</small>}</div>{owner && <div className="category-actions">{confirming ? <><span className="category-confirm-copy">Remove category?</span><form action={deleteAction}><input type="hidden" name="categoryId" value={category.id} /><button className="category-remove-confirm" type="submit" disabled={deletePending}>{deletePending ? "Removing…" : "Confirm"}</button></form><button className="button-outline category-cancel" type="button" onClick={() => setConfirming(false)}>Cancel</button></> : <><button type="button" aria-label={`Rename ${category.name}`} title="Rename category" onClick={() => setEditing(true)}><Icon name="edit" /></button><span className="category-delete-tooltip" title={category._count.items > 0 ? "Move or archive products first" : "Delete category"}><button type="button" aria-label={`Remove ${category.name}`} disabled={category._count.items > 0} onClick={() => setConfirming(true)}><Icon name="delete" /></button></span></>}</div>}</div>;
}
