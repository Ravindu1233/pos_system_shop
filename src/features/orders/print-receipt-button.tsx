"use client";

export function PrintReceiptButton() {
  return <button type="button" className="button-primary receipt-print-button" onClick={() => window.print()}>Print receipt</button>;
}
