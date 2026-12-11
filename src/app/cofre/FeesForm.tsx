"use client";

import { useActionState } from "react";
import { setMemberFees } from "@/app/regras-economia-actions";

export type FeeRow = { id: number; name: string; fee: number | null };

export function FeesForm({ members, base, max }: { members: FeeRow[]; base: number; max: number }) {
  const [state, action, pending] = useActionState(setMemberFees, {});
  return (
    <form action={action} className="space-y-2">
      {state.error && <p className="border-2 border-scoop bg-white p-2 text-sm font-semibold text-scoop">{state.error}</p>}
      {state.ok && <p className="border-2 border-ink bg-flash p-2 text-sm font-semibold">{state.ok}</p>}
      <div className="divide-y divide-rule">
        {members.map((m) => (
          <label key={m.id} className="flex items-center justify-between gap-3 py-1.5 text-sm">
            <span className="min-w-0 flex-1">{m.name}</span>
            <span className="flex shrink-0 items-center gap-1">
              <input
                name={`fee_${m.id}`}
                type="number"
                step={1}
                min={0}
                max={max}
                defaultValue={m.fee ?? ""}
                placeholder={String(base)}
                className="w-20 border-2 border-ink bg-white p-1 text-right font-bold"
              />
              <span className="w-4">☕</span>
            </span>
          </label>
        ))}
      </div>
      <textarea name="reason" maxLength={1000} rows={2} placeholder="Justificação para o despacho (opcional)"
        className="w-full border-2 border-ink bg-white p-1.5 text-sm" />
      <button disabled={pending} className="bg-ink px-4 py-2 text-sm font-bold uppercase text-white disabled:opacity-50">
        Publicar despacho
      </button>
    </form>
  );
}
