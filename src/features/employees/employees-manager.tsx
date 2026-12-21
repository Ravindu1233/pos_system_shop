"use client";

import { useState, useActionState } from "react";
import { createEmployee, setEmployeeActive } from "./actions";

type Employee = { id: string; name: string; email: string; phone: string | null; isActive: boolean; createdAt: Date };

function Initials({ name }: { name: string }) {
  return <span className="employee-avatar">{name.split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase()}</span>;
}

export function EmployeesManager({ employees, owner }: { employees: Employee[]; owner: boolean }) {
  const [state, action, pending] = useActionState(createEmployee, null);

  return <>
    <header className="page-header"><div><h1>Employees</h1><p>Manage the people who can use your shop.</p></div></header>
    {owner && <section className="panel employee-create-panel"><div className="panel-heading"><div><h2>Add a cashier</h2><p>Create an employee sign-in for your team.</p></div></div><form className="employee-create-form" action={action}><div className="employee-form-grid"><label>Name<input name="name" required minLength={2} maxLength={100} autoComplete="name" placeholder="Cashier name" /></label><label>Email<input name="email" type="email" required autoComplete="email" placeholder="cashier@example.com" /></label><label>Phone <small>(optional)</small><input name="phone" type="tel" maxLength={32} autoComplete="tel" placeholder="Phone number" /></label><label>Temporary password<input name="password" type="password" required minLength={8} maxLength={128} autoComplete="new-password" placeholder="At least 8 characters" /></label></div>{state?.error && <p className="field-error" role="alert">{state.error}</p>}{state?.success && <p className="field-success" role="status">{state.success}</p>}<button className="button-primary" type="submit" disabled={pending}>{pending ? "Creating…" : "Create employee"}</button></form></section>}
    <section className="panel employees-list-panel"><div className="panel-heading"><div><h2>Shop team <span className="count-badge">{employees.length}</span></h2><p>{employees.filter((employee) => employee.isActive).length} active accounts</p></div></div>{employees.length ? <div className="employees-list">{employees.map((employee) => <EmployeeRow key={employee.id} employee={employee} owner={owner} />)}</div> : <div className="inventory-empty"><div className="empty-state"><strong>No employees yet</strong><p>Add a cashier account to let your team complete sales.</p></div></div>}</section>
  </>;
}

function EmployeeRow({ employee, owner }: { employee: Employee; owner: boolean }) {
  const [confirming, setConfirming] = useState(false);
  const [state, action, pending] = useActionState(setEmployeeActive, null);
  return <div className="employee-row"><Initials name={employee.name} /><div className="employee-copy"><strong>{employee.name}</strong><span>{employee.email}</span><small>{employee.phone || "No phone number"} · Joined {employee.createdAt.toLocaleDateString("en-LK", { day: "numeric", month: "short", year: "numeric" })}</small>{state?.error && <small className="field-error" role="alert">{state.error}</small>}{state?.success && <small className="field-success" role="status">{state.success}</small>}</div><span className={`employee-state ${employee.isActive ? "is-active" : "is-inactive"}`}><i />{employee.isActive ? "Active" : "Inactive"}</span>{owner && (confirming ? <form className="employee-confirm-form" action={action}><input type="hidden" name="userId" value={employee.id} /><input type="hidden" name="isActive" value={String(!employee.isActive)} /><span>{employee.isActive ? "Deactivate account?" : "Reactivate account?"}</span><button className={employee.isActive ? "employee-danger-button" : "button-primary"} type="submit" disabled={pending}>{pending ? "Saving…" : "Confirm"}</button><button className="employee-cancel-button" type="button" onClick={() => setConfirming(false)}>Cancel</button></form> : <button className={`employee-manage-button ${employee.isActive ? "" : "activate"}`} type="button" onClick={() => setConfirming(true)}>{employee.isActive ? "Deactivate" : "Reactivate"}</button>)}</div>;
}
