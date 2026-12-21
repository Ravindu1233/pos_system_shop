"use client";

import { useRouter } from "next/navigation";

export function PeriodFilter({ value }: { value: "7" | "30" }) {
  const router = useRouter();
  return <label className="period-select"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M8 2v4m8-4v4M3 10h18M5 4h14a2 2 0 0 1 2 2v14H3V6a2 2 0 0 1 2-2z" /></svg><span className="sr-only">Dashboard date range</span><select value={value} onChange={(event) => router.push(`/?period=${event.target.value}`)}><option value="7">Last 7 days</option><option value="30">Last 30 days</option></select><svg className="period-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m7 10 5 5 5-5" /></svg></label>;
}
