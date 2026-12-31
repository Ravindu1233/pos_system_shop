"use client";

import { useActionState, useEffect, useState } from "react";
import { createEmployee, resetEmployeePassword, setEmployeeActive, updateEmployee, updateEmployeePermissions } from "./actions";
import { EMPLOYEE_PERMISSION_GROUPS } from "@/lib/auth/permissions";

type Employee = { id: string; name: string; email: string; phone: string | null; address: string | null; isActive: boolean; permissions: string[]; createdAt: Date };

function Initials({ name }: { name: string }) {
  return <span className="employee-avatar">{name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>;
}

function PasswordField({ id, name, label }: { id: string; name: string; label: string }) {
  const [visible, setVisible] = useState(false);
  return <label className="employee-password-field" htmlFor={id}><span>{label}</span><div className="employee-password-control"><input id={id} name={name} type={visible ? "text" : "password"} required minLength={8} maxLength={128} autoComplete="new-password" placeholder="At least 8 characters" /><button type="button" aria-label={visible ? "Hide temporary password" : "Show temporary password"} aria-pressed={visible} onClick={() => setVisible((current) => !current)}>{visible ? "Hide" : "Show"}</button></div></label>;
}

export function EmployeesManager({ employees, owner }: { employees: Employee[]; owner: boolean }) {
  const [state, action, pending] = useActionState(createEmployee, null);
  const [createOpen, setCreateOpen] = useState(false);
  const activeCount = employees.filter((employee) => employee.isActive).length;

  return <>
    <header className="page-header employee-page-header"><div><h1>Employees</h1><p>Manage the people who can use your shop.</p></div>{owner && <button type="button" className="button-primary" aria-expanded={createOpen} aria-controls="employee-create-panel" onClick={() => setCreateOpen((current) => !current)}>{createOpen ? "Close form" : "Add cashier"}</button>}</header>

    <section className="panel employees-list-panel"><div className="panel-heading"><div><h2>Shop team <span className="count-badge">{employees.length}</span></h2><p>{activeCount} active {activeCount === 1 ? "account" : "accounts"}</p></div></div>{employees.length ? <div className="employees-list">{employees.map((employee) => <EmployeeRow key={employee.id} employee={employee} owner={owner} />)}</div> : <div className="inventory-empty"><div className="empty-state"><strong>No employees yet</strong><p>Add a cashier account to let your team complete sales.</p></div></div>}</section>

    {owner && createOpen && <section className="panel employee-create-panel" id="employee-create-panel"><div className="panel-heading"><div><h2>Add a cashier</h2><p>Create an employee sign-in for your team.</p></div></div><form className="employee-create-form" action={action}><div className="employee-form-grid"><label>Name<input name="name" required minLength={2} maxLength={100} autoComplete="name" placeholder="Cashier name" /></label><label>Email<input name="email" type="email" required autoComplete="email" placeholder="cashier@example.com" /></label><label><span>Phone <small>(optional)</small></span><input name="phone" type="tel" maxLength={32} autoComplete="tel" placeholder="Phone number" /></label><label className="employee-address-field"><span>Address <small>(optional)</small></span><textarea name="address" maxLength={250} rows={2} placeholder="Cashier address" /></label><PasswordField id="new-employee-password" name="password" label="Temporary password" /></div>{state?.error && <p className="field-error" role="alert">{state.error}</p>}{state?.success && <p className="field-success" role="status">{state.success}</p>}<button className="button-primary" type="submit" disabled={pending}>{pending ? "Creating…" : "Create cashier"}</button></form></section>}
  </>;
}

type EmployeeDialogMode = "edit" | "reset" | "permissions";

function EmployeeRow({ employee, owner }: { employee: Employee; owner: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const [dialogMode, setDialogMode] = useState<EmployeeDialogMode | null>(null);
  const [state, action, pending] = useActionState(setEmployeeActive, null);

  return <>
    <article className="employee-row">
      <Initials name={employee.name} />
      <div className="employee-copy">
        <strong>{employee.name}</strong>
        <span>{employee.email}</span>
        <small>{employee.phone || "No phone number"} · Joined {employee.createdAt.toLocaleDateString("en-LK", { day: "numeric", month: "short", year: "numeric" })}</small>
        {employee.address && <small>{employee.address}</small>}
        {state?.error && <small className="field-error" role="alert">{state.error}</small>}
        {state?.success && <small className="field-success" role="status">{state.success}</small>}
      </div>
      <span className={`employee-state ${employee.isActive ? "is-active" : "is-inactive"}`}><i />{employee.isActive ? "Active" : "Inactive"}</span>
      {owner && <div className="employee-actions">
        <button className="employee-manage-button" type="button" aria-expanded={dialogMode === "edit"} onClick={() => { setDialogMode("edit"); setConfirming(false); }}>Edit</button>
        <button className="employee-manage-button" type="button" aria-expanded={dialogMode === "reset"} onClick={() => { setDialogMode("reset"); setConfirming(false); }}>Reset password</button>
        <button className="employee-manage-button" type="button" aria-expanded={dialogMode === "permissions"} onClick={() => { setDialogMode("permissions"); setConfirming(false); }}>Permissions</button>
        {confirming ? <form className="employee-confirm-form" action={action}><input type="hidden" name="userId" value={employee.id} /><input type="hidden" name="isActive" value={String(!employee.isActive)} /><span>{employee.isActive ? `Deactivate ${employee.name}? They won't be able to sign in.` : `Reactivate ${employee.name}?`}</span><button className={employee.isActive ? "employee-danger-button" : "button-primary"} type="submit" disabled={pending}>{pending ? "Saving…" : "Confirm"}</button><button className="employee-cancel-button" type="button" onClick={() => setConfirming(false)}>Cancel</button></form> : <button className={`employee-manage-button ${employee.isActive ? "deactivate" : "activate"}`} type="button" onClick={() => { setConfirming(true); setDialogMode(null); }}>{employee.isActive ? "Deactivate" : "Reactivate"}</button>}
      </div>}
    </article>
    {owner && dialogMode && <EmployeeManagementDialog key={`${employee.id}-${dialogMode}`} employee={employee} mode={dialogMode} onClose={() => setDialogMode(null)} />}
  </>;
}

function EmployeeManagementDialog({ employee, mode, onClose }: { employee: Employee; mode: EmployeeDialogMode; onClose: () => void }) {
  const [editState, editAction, editPending] = useActionState(updateEmployee, null);
  const [resetState, resetAction, resetPending] = useActionState(resetEmployeePassword, null);
  const [permissionState, permissionAction, permissionPending] = useActionState(updateEmployeePermissions, null);
  const [selectedPermissions, setSelectedPermissions] = useState(employee.permissions);
  const [dirty, setDirty] = useState(false);
  const permissionsChanged = mode === "permissions" && [...selectedPermissions].sort().join("|") !== [...employee.permissions].sort().join("|");
  const hasUnsavedChanges = dirty || permissionsChanged;

  function requestClose() {
    if (hasUnsavedChanges && !window.confirm("Discard unsaved changes?")) return;
    onClose();
  }

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        requestClose();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  });

  useEffect(() => {
    if (editState?.success || resetState?.success || permissionState?.success) onClose();
  }, [editState?.success, resetState?.success, permissionState?.success, onClose]);

  const title = mode === "edit" ? `Edit ${employee.name}` : mode === "reset" ? `Reset password for ${employee.name}` : `Permissions for ${employee.name}`;
  const closeButton = <button type="button" className="employee-dialog-close" aria-label="Close dialog" onClick={requestClose}>×</button>;
  const footer = (pending: boolean, submitLabel: string, pendingLabel: string) => <footer className="employee-dialog-footer"><button className="button-primary" type="submit" disabled={pending}>{pending ? pendingLabel : submitLabel}</button><button className="button-outline" type="button" onClick={requestClose}>Cancel</button></footer>;

  return <div className="employee-dialog-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) requestClose(); }}>
    <section className="employee-dialog" role="dialog" aria-modal="true" aria-labelledby={`employee-dialog-title-${employee.id}`}>
      <header className="employee-dialog-header"><div><h2 id={`employee-dialog-title-${employee.id}`}>{title}</h2>{mode === "permissions" && <p>Creating sales, viewing inventory, viewing their own sales, and managing their profile are always allowed.</p>}</div>{closeButton}</header>
      {mode === "edit" && <form className="employee-dialog-form" action={editAction} onChange={() => setDirty(true)}><input type="hidden" name="userId" value={employee.id} /><div className="employee-dialog-body"><div className="employee-form-grid"><label>Name<input name="name" required minLength={2} maxLength={100} defaultValue={employee.name} /></label><label>Email<input name="email" type="email" required defaultValue={employee.email} /></label><label><span>Phone <small>(optional)</small></span><input name="phone" type="tel" maxLength={32} defaultValue={employee.phone ?? ""} /></label><label className="employee-address-field"><span>Address <small>(optional)</small></span><textarea name="address" maxLength={250} rows={2} defaultValue={employee.address ?? ""} /></label>{editState?.error && <p className="field-error" role="alert">{editState.error}</p>}</div></div>{footer(editPending, "Save details", "Saving…")}</form>}
      {mode === "reset" && <form className="employee-dialog-form" action={resetAction} onChange={() => setDirty(true)}><input type="hidden" name="userId" value={employee.id} /><div className="employee-dialog-body"><PasswordField id={`reset-password-${employee.id}`} name="password" label="New temporary password" />{resetState?.error && <p className="field-error" role="alert">{resetState.error}</p>}</div>{footer(resetPending, "Set temporary password", "Resetting…")}</form>}
      {mode === "permissions" && <form className="employee-dialog-form" action={permissionAction}><input type="hidden" name="userId" value={employee.id} /><div className="employee-dialog-body"><div className="employee-permission-groups">{EMPLOYEE_PERMISSION_GROUPS.map((group) => <fieldset className="employee-permission-group" key={group.label}><legend>{group.label}</legend>{group.permissions.map((permission) => <label className="employee-permission-toggle" key={permission.key}><span>{permission.label}</span><input type="checkbox" name="permissions" value={permission.key} checked={selectedPermissions.includes(permission.key)} onChange={(event) => setSelectedPermissions((current) => event.target.checked ? [...current, permission.key] : current.filter((value) => value !== permission.key))} /><span className="employee-permission-switch" aria-hidden="true" /></label>)}</fieldset>)}</div>{permissionState?.error && <p className="field-error" role="alert">{permissionState.error}</p>}</div>{footer(permissionPending, "Save permissions", "Saving…")}</form>}
    </section>
  </div>;
}
