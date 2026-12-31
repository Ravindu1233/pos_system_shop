"use client";

import { useMemo, useState, useActionState } from "react";
import { cancelSale, processReturn } from "./return-actions";
import type { ReturnState } from "./return-actions";

type ReturnLine = { id: string; quantity: number; returned: number; name: string };

export function ReturnControls({ orderId, lines, canReturn }: { orderId: string; lines: ReturnLine[]; canReturn: boolean }) {
  const [state, action, pending] = useActionState<ReturnState, FormData>(processReturn, null);
  const [cancelState, cancelAction, cancelPending] = useActionState<ReturnState, FormData>(cancelSale, null);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [restock, setRestock] = useState<Record<string, boolean>>({});
  const [reason, setReason] = useState("");
  const linesJson = useMemo(() => JSON.stringify(lines.flatMap((line) => {
    const quantity = quantities[line.id] ?? 0;
    return quantity > 0 ? [{ orderItemId: line.id, quantity, restockQuantity: restock[line.id] === false ? 0 : quantity }] : [];
  })), [lines, quantities, restock]);
  if (!canReturn) return null;
  const remaining = lines.filter((line) => line.quantity > line.returned);
  const hasPreviousReturn = lines.some((line) => line.returned > 0);
  return <section className="order-detail-section return-controls"><h2>Returns and refunds</h2>
    {remaining.length ? <form action={action} className="return-form"><input type="hidden" name="orderId" value={orderId} /><input type="hidden" name="lines" value={linesJson} />
      {remaining.map((line) => { const available = line.quantity - line.returned; return <div className="return-line" key={line.id}><label>{line.name} - {available} available for return<input type="number" min="0" max={available} step="1" value={quantities[line.id] ?? 0} onChange={(event) => { const next = event.currentTarget.valueAsNumber; setQuantities((current) => ({ ...current, [line.id]: Number.isFinite(next) ? Math.max(0, Math.min(available, Math.floor(next))) : 0 })); }} /></label><label><input type="checkbox" checked={restock[line.id] !== false} onChange={(event) => setRestock((current) => ({ ...current, [line.id]: event.target.checked }))} /> Item is sellable; return it to stock</label></div>; })}
      <label className="inventory-field">Return reason<input className="inventory-control" name="reason" value={reason} onChange={(event) => setReason(event.target.value)} required minLength={2} maxLength={300} /></label>
      {state?.error && <p className="field-error" role="alert">{state.error}</p>}{state?.success && <p className="field-success" role="status">{state.success}</p>}
      <button className="button-primary" type="submit" disabled={pending || linesJson === "[]" || reason.trim().length < 2}>{pending ? "Recording..." : "Record cash refund"}</button>
    </form> : <p>No quantities remain available for return.</p>}
    {!hasPreviousReturn && <form action={cancelAction} className="cancel-sale-form" onSubmit={(event) => { if (!window.confirm("Cancel this sale and record a full cash refund?")) event.preventDefault(); }}><input type="hidden" name="orderId" value={orderId} /><label className="inventory-field">Cancellation reason<input className="inventory-control" name="reason" required minLength={2} maxLength={300} /></label>{cancelState?.error && <p className="field-error" role="alert">{cancelState.error}</p>}{cancelState?.success && <p className="field-success" role="status">{cancelState.success}</p>}<button className="button-outline cancel-sale-button" type="submit" disabled={cancelPending}>{cancelPending ? "Cancelling..." : "Cancel sale and refund in cash"}</button></form>}
  </section>;
}
