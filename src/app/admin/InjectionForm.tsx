"use client";

import { useActionState } from "react";
import { injectGrains } from "./actions";

const input = "w-full border-2 border-ink bg-white p-1.5";

export function InjectionForm({ members }: { members: { id: number; name: string }[] }) {
  const [state, action, pending] = useActionState(injectGrains, {});
  return (
    <form action={action} className="max-w-xl space-y-2">
      {state.error && <p className="border-2 border-scoop bg-white p-2 text-sm font-semibold text-scoop">{state.error}</p>}
      {state.ok && <p className="border-2 border-ink bg-flash p-2 text-sm font-semibold">{state.ok}</p>}
      <div className="flex flex-wrap gap-2">
        <div className="min-w-48 flex-1">
          <label htmlFor="inj-user" className="block text-xs font-semibold">Sócio que recebe</label>
          <select id="inj-user" name="user_id" required defaultValue="" className={input}>
            <option value="" disabled>Escolhe…</option>
            {members.map((m) => (
              <option key={m.id} value={m.id}>{m.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="inj-amount" className="block text-xs font-semibold">Grãos</label>
          <input id="inj-amount" name="amount" type="number" min={1} max={1_000_000} step={1} required className={`${input} w-28`} />
        </div>
      </div>
      <div>
        <label htmlFor="inj-reason" className="block text-xs font-semibold">Motivo (fica no extrato e no livro do Cofre)</label>
        <input id="inj-reason" name="reason" required minLength={3} maxLength={200} className={input} />
      </div>
      <div>
        <label htmlFor="inj-title" className="block text-xs font-semibold">Notificação a todos: título (opcional)</label>
        <input id="inj-title" name="title" maxLength={80} className={input} />
      </div>
      <div>
        <label htmlFor="inj-body" className="block text-xs font-semibold">Notificação a todos: texto</label>
        <textarea id="inj-body" name="body" maxLength={300} rows={2} className={input} />
      </div>
      <button
        disabled={pending}
        onClick={(e) => {
          if (!confirm("Criar estes grãos novos e pô-los em circulação? Não há botão para desfazer.")) e.preventDefault();
        }}
        className="bg-ink px-4 py-2 text-sm font-bold uppercase text-white disabled:opacity-50"
      >
        💸 Injetar grãos
      </button>
    </form>
  );
}
